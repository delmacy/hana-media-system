import asyncio
import sys
import unittest
from dataclasses import dataclass
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import UUID

from bridge_adapter import TelethonTransport
from orchestrator import TransferError


class FloodWaitError(Exception):
    def __init__(self, seconds):
        self.seconds = seconds


class FloodPremiumWaitError(Exception):
    def __init__(self, seconds):
        self.seconds = seconds


class SlowModeWaitError(Exception):
    def __init__(self, seconds):
        self.seconds = seconds


@dataclass
class UpdateMessageID:
    id: int
    random_id: int


@dataclass
class UpdateShort:
    update: object


class TelethonTransportTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.iterator = SimpleNamespace(
            __anext__=AsyncMock(),
            close=AsyncMock(side_effect=AttributeError("sender was never initialized")),
        )
        telethon = SimpleNamespace(
            types=SimpleNamespace(UpdateMessageID=UpdateMessageID, UpdateShort=UpdateShort),
            functions=None,
            utils=None,
            errors=SimpleNamespace(
                FloodWaitError=FloodWaitError,
                FloodPremiumWaitError=FloodPremiumWaitError,
                SlowModeWaitError=SlowModeWaitError,
            ),
        )
        with patch.dict(sys.modules, {"telethon": telethon}):
            client = SimpleNamespace(iter_download=lambda *args, **kwargs: self.iterator)
            self.transport = TelethonTransport(client)

    async def test_failed_download_close_preserves_flood_and_premium_flood(self):
        for error_type in (FloodWaitError, FloodPremiumWaitError):
            with self.subTest(error_type=error_type.__name__):
                self.transport.flood_until = 0
                self.iterator.__anext__.side_effect = error_type(11)
                with patch("bridge_adapter.time", SimpleNamespace(monotonic=lambda: 100)):
                    with self.assertRaises(TransferError) as raised:
                        await anext(self.transport.chunks(object()))
                    self.assertEqual((raised.exception.code, raised.exception.wait_seconds), ("FLOOD_WAIT", 11))
                    with self.assertRaises(TransferError) as cooldown:
                        self.transport._guard_flood()
                    self.assertEqual(cooldown.exception.wait_seconds, 11)
        self.assertEqual(self.iterator.close.await_count, 2)

    async def test_failed_download_close_preserves_cancellation(self):
        reading = asyncio.Event()

        async def wait_for_download():
            reading.set()
            await asyncio.Future()

        self.iterator.__anext__.side_effect = wait_for_download
        task = asyncio.create_task(anext(self.transport.chunks(object())))
        try:
            await asyncio.wait_for(reading.wait(), 2)
        finally:
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task
        self.iterator.close.assert_awaited_once()

    async def test_slow_mode_fails_the_call_without_starting_global_cooldown(self):
        async def send():
            raise SlowModeWaitError(11)

        with self.assertRaises(TransferError) as raised:
            await self.transport._call(send)
        self.assertEqual(raised.exception.code, "TELEGRAM_OPERATION_FAILED")
        self.transport._guard_flood()

    def test_message_id_accepts_matching_short_and_full_updates(self):
        job = SimpleNamespace(marker=UUID(int=123))
        for response in (
            UpdateShort(UpdateMessageID(456, 123)),
            SimpleNamespace(updates=[UpdateMessageID(789, 321), UpdateMessageID(456, 123)]),
        ):
            with self.subTest(response=response):
                self.assertEqual(self.transport._message_id(response, job), 456)

    def test_message_id_rejects_missing_or_ambiguous_correlations(self):
        job = SimpleNamespace(marker=UUID(int=123))
        for response in (
            UpdateShort(UpdateMessageID(456, 321)),
            SimpleNamespace(updates=[UpdateMessageID(456, 123), UpdateMessageID(789, 123)]),
            SimpleNamespace(id=456),
        ):
            with self.subTest(response=response):
                with self.assertRaises(TransferError) as raised:
                    self.transport._message_id(response, job)
                self.assertEqual(raised.exception.code, "PUBLICATION_ACK_LOST")
