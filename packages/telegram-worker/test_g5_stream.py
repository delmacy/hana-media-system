"""Offline relay tests with production-sized parts and bounded synthetic storage."""
import asyncio
import hashlib
import unittest
import zlib
from dataclasses import dataclass, field
from uuid import uuid4

from bridge_adapter import PART, BridgeAdapter, Media
from orchestrator import Job, Proof, Worker
from test_orchestrator import FakeCoordinator

MIB = 1024**2
SOURCE = "synthetic-source"
DESTINATION = "synthetic-destination"
BLOCK_BODY = (bytes(range(256)) * (PART // 256))[:-8]


@dataclass
class StagedFile:
    total: int
    big: bool
    size: int = 0
    parts: dict[int, bytes] = field(default_factory=dict)


class StreamingTransport:
    """Generate one source block at a time and independently read uploaded parts.

    The sink stores losslessly compressed parts so the test needs only a few
    MiB of storage even at the largest size. Only one block is decompressed at
    a time per destination stream.
    """

    def __init__(self, concurrency, *, corrupt=False):
        self.concurrency = concurrency
        self.corrupt = corrupt
        self.staged = {}
        self.published = {}
        self.source_digests = {}
        self.upload_bytes = 0
        self.upload_peak = 0
        self.active_uploads = {}
        self.concurrent_peak = 0
        self.ready = asyncio.Event()
        self.compressed_bytes = 0

    async def inspect(self, job):
        return Media(job.source_message, job.expected_bytes, SOURCE, DESTINATION, job)

    async def chunks(self, message):
        if isinstance(message, Job):
            sha256 = hashlib.sha256()
            md5 = hashlib.md5(usedforsecurity=False) if message.expected_bytes <= 10 * MIB else None
            for index, offset in enumerate(range(0, message.expected_bytes, PART)):
                size = min(PART, message.expected_bytes - offset)
                header = message.source_message.to_bytes(4, "little") + index.to_bytes(4, "little")
                data = header + BLOCK_BODY
                if size < PART:
                    data = data[:size]
                sha256.update(data)
                if md5 is not None:
                    md5.update(data)
                yield data
            self.source_digests[message.job_id] = (
                sha256.hexdigest(),
                md5.hexdigest() if md5 is not None else None,
            )
            return

        staged = self.published[message]
        for index in range(staged.total):
            data = zlib.decompress(staged.parts[index])
            if self.corrupt and index == staged.total - 1:
                data = bytes([data[0] ^ 1]) + data[1:]
            await asyncio.sleep(0)
            yield data

    async def save_part(self, file_id, index, total, big, data):
        staged = self.staged.get(file_id)
        if staged is None:
            staged = self.staged[file_id] = StagedFile(total, big)
        assert (staged.total, staged.big) == (total, big)

        self.active_uploads[file_id] = self.active_uploads.get(file_id, 0) + 1
        self.concurrent_peak = max(self.concurrent_peak, len(self.active_uploads))
        self.upload_bytes += len(data)
        self.upload_peak = max(self.upload_peak, self.upload_bytes)
        if self.concurrent_peak == self.concurrency:
            self.ready.set()
        try:
            await self.ready.wait()
            await asyncio.sleep(0)
            assert index not in staged.parts
            assert 0 <= index < total
            assert 0 < len(data) <= PART
            if index < total - 1:
                assert len(data) == PART
            packed = zlib.compress(data, level=1)
            self.compressed_bytes += len(packed)
            staged.parts[index] = packed
            staged.size += len(data)
        finally:
            self.upload_bytes -= len(data)
            self.active_uploads[file_id] -= 1
            if self.active_uploads[file_id] == 0:
                del self.active_uploads[file_id]

    async def forward(self, job, media):
        raise AssertionError("relay unexpectedly attempted a direct forward")

    async def send_uploaded(self, job, media, upload):
        staged = self.staged.pop(upload.file_id)
        assert staged.big == (job.expected_bytes > 10 * MIB)
        assert upload.parts == staged.total == len(staged.parts)
        assert upload.parts == (job.expected_bytes + PART - 1) // PART
        assert upload.size == staged.size == job.expected_bytes
        assert (upload.sha256, upload.md5) == self.source_digests[job.job_id]
        self.published[job.source_message] = staged
        return job.source_message

    async def read_destination(self, job, media, message_id):
        staged = self.published[message_id]
        return Media(message_id + 100, staged.size, DESTINATION, DESTINATION, message_id)


class ProofCoordinator(FakeCoordinator):
    def __init__(self, jobs):
        super().__init__(jobs)
        self.proofs = {}

    async def confirm(self, job, proof):
        self.proofs[job.job_id] = proof
        return await super().confirm(job, proof)


class StreamingTests(unittest.IsolatedAsyncioTestCase):
    async def run_batch(self, sizes, reservation_parts, *, corrupt=False):
        self.assertEqual(PART, 512 * 1024)
        jobs = [
            Job(uuid4(), uuid4(), "relay", SOURCE, index, DESTINATION, size,
                reservation_parts * PART, uuid4(), 1)
            for index, size in enumerate(sizes, start=1)
        ]
        transport = StreamingTransport(len(jobs), corrupt=corrupt)
        coordinator = ProofCoordinator(jobs)
        telemetry = []
        adapter = BridgeAdapter(transport, {SOURCE}, {DESTINATION},
                                telemetry=lambda route, metrics: telemetry.append(metrics))
        budget = len(jobs) * reservation_parts * PART
        worker = Worker(coordinator, adapter, max_jobs=len(jobs), buffer_budget=budget)
        self.addAsyncCleanup(worker.stop)
        self.assertEqual(await worker.tick(), len(jobs))
        self.assertEqual(sum(job.reservation_bytes for job in worker.tasks.values()), budget)
        await asyncio.wait_for(asyncio.gather(*worker.tasks), timeout=60)

        slots = min(6, reservation_parts - 2)
        self.assertEqual(transport.concurrent_peak, len(jobs))
        self.assertLessEqual(transport.upload_peak, len(jobs) * slots * PART)
        self.assertGreaterEqual(transport.upload_peak, len(jobs) * PART)
        self.assertEqual(transport.upload_bytes, 0)
        self.assertFalse(transport.active_uploads)
        self.assertFalse(transport.staged)
        self.assertFalse(adapter.attempts)
        self.assertEqual(len(transport.published), len(jobs))
        self.assertLess(transport.compressed_bytes, 8 * MIB)

        if corrupt:
            self.assertFalse(coordinator.proofs)
            for job in jobs:
                self.assertIn(("fail", job.job_id, "INTEGRITY_FAILED", 0), coordinator.events)
        else:
            self.assertFalse([event for event in coordinator.events if event[0] == "fail"])
            for job in jobs:
                sha256, _ = transport.source_digests[job.job_id]
                message = job.source_message
                self.assertEqual(coordinator.proofs[job.job_id], Proof(
                    job.expected_bytes, sha256,
                    f"telegram-sha256-verified:message:{message}:document:{message + 100}",
                ))

        self.assertEqual(len(telemetry), len(jobs))
        self.assertCountEqual([metrics.downloaded for metrics in telemetry], sizes)
        for metrics in telemetry:
            self.assertEqual(metrics.acknowledged, metrics.downloaded)
            self.assertEqual(metrics.verification_bytes, metrics.downloaded)
            self.assertEqual(metrics.integrity_verified, not corrupt)
            self.assertEqual(metrics.payload_peak, slots * PART)
            self.assertEqual(metrics.first_ack_downloaded, slots * PART)
            self.assertLess(metrics.first_ack_downloaded, metrics.downloaded)

    async def test_100_and_500_mib_streams_overlap_with_six_parts_each(self):
        await self.run_batch([100 * MIB, 500 * MIB], reservation_parts=10)

    async def test_five_streams_at_the_10_mib_upload_boundary(self):
        await self.run_batch([10 * MIB + offset for offset in (-1, 0, 1, 0, 0)],
                             reservation_parts=3)

    async def test_same_size_destination_corruption_fails_verification(self):
        await self.run_batch([2 * PART + 13], reservation_parts=3, corrupt=True)
