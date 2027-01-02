import asyncio
import unittest
from uuid import uuid4
from orchestrator import Job, Progress, Proof, TransferError, Worker


def job(reserve=60, route="relay"):
    return Job(uuid4(), uuid4(), route, "synthetic-source", 1, "synthetic-destination",
               100, reserve, uuid4(), 1)


class FakeCoordinator:
    def __init__(self, jobs=()):
        self.queue, self.events = list(jobs), []
        self.permission = True
    async def touch(self): return True
    async def claim(self): return self.queue.pop(0) if self.queue else None
    async def progress(self, j, p):
        self.events.append(("progress", j.job_id, p))
        return self.permission
    async def begin(self, j):
        self.events.append(("begin", j.job_id))
        return True
    async def authorize(self, j):
        return self.permission
    async def record(self, j, message):
        self.events.append(("record", j.job_id))
        return True
    async def confirm(self, j, proof):
        self.events.append(("confirm", j.job_id))
        return True
    async def fail(self, j, code, wait):
        self.events.append(("fail", j.job_id, code, wait))
        return "reconcile_required" if ("begin", j.job_id) in self.events else "retry_wait"


class FakeAdapter:
    def __init__(self, co, error=None, gate=None):
        self.co, self.error, self.gate = co, error, gate
        self.releases = []
    async def assert_permitted(self, j):
        if self.error == "blocked":
            raise TransferError("PLATFORM_BLOCKED")
    async def prepare(self, j, report):
        if self.gate: await self.gate.wait()
        if self.error == "flood":
            raise TransferError("FLOOD_WAIT", 120)
        if j.route == "relay": await report(Progress(100, 100, j.reservation_bytes))
    async def publish(self, j):
        assert ("begin", j.job_id) in self.co.events
        self.co.events.append(("send", j.job_id))
        if self.error == "send": raise TimeoutError()
        return 42
    async def verify(self, j, message): return Proof(100, "a" * 64, "synthetic verification")
    async def release(self, j): self.releases.append(j.job_id)


class OrchestrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_order(self):
        j = job()
        co = FakeCoordinator()
        a = FakeAdapter(co)
        await Worker(co, a).run_job(j)
        events = [e[0] for e in co.events]
        self.assertEqual(events, ["progress", "progress", "begin", "send", "record", "confirm"])
        self.assertEqual(a.releases, [j.job_id])

    async def test_busy_destination_does_not_repeat_telegram_inspection(self):
        from unittest.mock import AsyncMock
        co = FakeCoordinator()
        adapter = FakeAdapter(co)
        co.begin = AsyncMock(side_effect=[False, False, True])
        adapter.assert_permitted = AsyncMock(side_effect=[
            None, None, TransferError("PLATFORM_BLOCKED")
        ])
        await Worker(co, adapter, heartbeat_seconds=0.01).run_job(job())
        self.assertEqual(co.begin.await_count, 3)
        self.assertEqual(adapter.assert_permitted.await_count, 3)
        self.assertFalse(any(e[0] == "send" for e in co.events))
        self.assertEqual(co.events[-1][2], "PLATFORM_BLOCKED")

    async def test_ambiguous_send_not_repeated(self):
        j = job()
        co = FakeCoordinator()
        await Worker(co, FakeAdapter(co, "send")).run_job(j)
        self.assertEqual(sum(e[0] == "send" for e in co.events), 1)
        self.assertEqual(co.events[-1][0], "fail")

    async def test_flood_wait(self):
        j = job()
        co = FakeCoordinator()
        await Worker(co, FakeAdapter(co, "flood")).run_job(j)
        self.assertIn(("fail", j.job_id, "FLOOD_WAIT", 120), co.events)
        self.assertNotIn(("begin", j.job_id), co.events)

    async def test_protected_source_never_staged_or_published(self):
        j = job()
        co = FakeCoordinator()
        await Worker(co, FakeAdapter(co, "blocked")).run_job(j)
        self.assertEqual(co.events, [("fail", j.job_id, "PLATFORM_BLOCKED", 0)])

    async def test_local_shared_buffer_guard(self):
        first, second = job(), job()
        co = FakeCoordinator([first, second])
        a = FakeAdapter(co, gate=asyncio.Event())
        worker = Worker(co, a, max_jobs=10, buffer_budget=100)
        self.assertEqual(await worker.tick(), 1)
        self.assertIn(("fail", second.job_id, "LOCAL_BUFFER_LIMIT", 0), co.events)
        a.gate.set()
        await asyncio.gather(*worker.tasks)
        await worker.stop()

    async def test_lease_loss_stops_before_publish(self):
        j = job()
        co = FakeCoordinator()
        co.permission = False
        await Worker(co, FakeAdapter(co)).run_job(j)
        self.assertNotIn(("begin", j.job_id), co.events)
        self.assertIn(("fail", j.job_id, "LEASE_OR_PERMISSION_LOST", 0), co.events)


if __name__ == "__main__":
    unittest.main()
