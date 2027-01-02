import asyncio
import hashlib
import unittest
from dataclasses import replace
from unittest.mock import AsyncMock

from bridge_adapter import BridgeAdapter
from orchestrator import Proof, TransferError, Worker
from test_bridge_adapter import DATA, DEST, PART, SOURCE, SyntheticTransport, make_job
from test_orchestrator import FakeCoordinator


class PublicationRecoveryTests(unittest.IsolatedAsyncioTestCase):
    async def start(self, job, transport, coordinator):
        adapter = BridgeAdapter(transport, {SOURCE}, {DEST}, part_size=PART)
        worker = Worker(coordinator, adapter)
        self.addAsyncCleanup(worker.stop)
        self.assertEqual(await worker.tick(), 1)
        return worker, adapter

    async def test_stop_during_staging_cancels_pending_uploads_without_sending(self):
        job = make_job()
        transport = SyntheticTransport()
        coordinator = FakeCoordinator([job])
        staged = asyncio.Event()
        pending_part = asyncio.Event()
        staged_tasks = []
        save_part = transport.save_part

        async def save_before_stop(file_id, index, total, big, data):
            await save_part(file_id, index, total, big, data)
            staged_tasks.append(asyncio.current_task())
            staged.set()
            await pending_part.wait()

        transport.save_part = save_before_stop
        worker, adapter = await self.start(job, transport, coordinator)
        await asyncio.wait_for(staged.wait(), timeout=2)
        await worker.stop()

        self.assertTrue(transport.parts)
        self.assertTrue(staged_tasks)
        self.assertTrue(all(task.cancelled() for task in staged_tasks))
        self.assertEqual(transport.sends, 0)
        self.assertFalse(adapter.attempts)
        self.assertEqual(coordinator.events[-1], ("fail", job.job_id, "WORKER_STOPPED", 0))
        self.assertNotIn(("begin", job.job_id), coordinator.events)

    async def test_stop_after_external_post_reports_interruption_without_confirmation(self):
        for ack_boundary in ("transport", "coordinator"):
            with self.subTest(ack_boundary=ack_boundary):
                job = make_job("direct")
                transport = SyntheticTransport()
                coordinator = FakeCoordinator([job])
                posted = asyncio.Event()
                pending_ack = asyncio.Event()
                forward = transport.forward
                record = coordinator.record

                async def forward_without_ack(job, media):
                    await forward(job, media)
                    posted.set()
                    await pending_ack.wait()

                async def record_without_ack(job, message):
                    await record(job, message)
                    posted.set()
                    await pending_ack.wait()

                if ack_boundary == "transport":
                    transport.forward = forward_without_ack
                else:
                    coordinator.record = record_without_ack
                worker, adapter = await self.start(job, transport, coordinator)
                await asyncio.wait_for(posted.wait(), timeout=2)
                await worker.stop()

                self.assertEqual(transport.sends, 1)
                self.assertEqual(transport.posted, {1: (111, DATA)})
                self.assertFalse(adapter.attempts)
                self.assertIn(("begin", job.job_id), coordinator.events)
                self.assertEqual(
                    ("record", job.job_id) in coordinator.events, ack_boundary == "coordinator"
                )
                self.assertNotIn(("confirm", job.job_id), coordinator.events)
                self.assertEqual(coordinator.events[-1], ("fail", job.job_id, "WORKER_STOPPED", 0))

    async def test_attempt_rejects_second_send_after_lost_transport_ack(self):
        job = make_job("direct")
        transport = SyntheticTransport()
        transport.ambiguous = True
        adapter = BridgeAdapter(transport, {SOURCE}, {DEST}, part_size=PART)
        self.addAsyncCleanup(adapter.release, job)
        await adapter.assert_permitted(job)
        with self.assertRaises(TimeoutError):
            await adapter.publish(job)

        with self.assertRaises(TransferError) as error:
            await adapter.publish(job)

        self.assertEqual(error.exception.code, "DUPLICATE_LOCAL_SEND")
        self.assertEqual(transport.sends, 1)

    async def test_confirmation_pairs_acknowledged_message_with_verified_document(self):
        for route, proof in (
            ("direct", Proof(len(DATA), None, "telegram-verified:message:2:document:111")),
            ("relay", Proof(len(DATA), hashlib.sha256(DATA).hexdigest(),
                            "telegram-sha256-verified:message:2:document:222")),
        ):
            with self.subTest(route=route):
                job = make_job(route)
                transport = SyntheticTransport()
                coordinator = FakeCoordinator()
                transport.sends = 1
                transport.posted[1] = (999, DATA)
                coordinator.record = AsyncMock(wraps=coordinator.record)
                coordinator.confirm = AsyncMock(wraps=coordinator.confirm)
                adapter = BridgeAdapter(transport, {SOURCE}, {DEST}, part_size=PART)

                await Worker(coordinator, adapter).run_job(job)

                coordinator.record.assert_awaited_once_with(job, 2)
                coordinator.confirm.assert_awaited_once_with(job, proof)

    async def test_same_size_different_direct_document_never_confirms(self):
        job = make_job("direct")
        transport = SyntheticTransport()
        coordinator = FakeCoordinator()
        read_destination = transport.read_destination

        async def wrong_document(job, media, message_id):
            observed = await read_destination(job, media, message_id)
            return replace(observed, document_id=999)

        transport.read_destination = wrong_document
        adapter = BridgeAdapter(transport, {SOURCE}, {DEST}, part_size=PART)
        await Worker(coordinator, adapter).run_job(job)

        self.assertEqual(transport.sends, 1)
        self.assertNotIn(("confirm", job.job_id), coordinator.events)
        self.assertEqual(coordinator.events[-1], ("fail", job.job_id, "INTEGRITY_FAILED", 0))

    async def test_protection_enabled_after_durable_publish_gate_blocks_send(self):
        job = make_job("direct")
        transport = SyntheticTransport()
        coordinator = FakeCoordinator()
        begin = coordinator.begin

        async def enable_protection(job):
            authorized = await begin(job)
            transport.protected = True
            return authorized

        coordinator.begin = enable_protection
        adapter = BridgeAdapter(transport, {SOURCE}, {DEST}, part_size=PART)
        await Worker(coordinator, adapter).run_job(job)

        self.assertIn(("begin", job.job_id), coordinator.events)
        self.assertEqual(transport.sends, 0)
        self.assertNotIn(("record", job.job_id), coordinator.events)
        self.assertEqual(coordinator.events[-1], ("fail", job.job_id, "PLATFORM_BLOCKED", 0))
