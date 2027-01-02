"""Worker lifecycle for G2. No real Telegram adapter is enabled in this module."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Awaitable, Callable, Protocol
from uuid import UUID


@dataclass(frozen=True)
class Job:
    job_id: UUID
    token: UUID
    route: str
    source_chat: str
    source_message: int
    destination_chat: str
    expected_bytes: int
    reservation_bytes: int
    marker: UUID
    attempt_no: int


@dataclass(frozen=True)
class Progress:
    downloaded: int = 0
    uploaded: int = 0
    buffer_peak: int = 0


@dataclass(frozen=True)
class Proof:
    size: int
    sha256: str | None
    reference: str


class TransferError(Exception):
    def __init__(self, code: str, wait_seconds: int = 0):
        super().__init__(code)
        self.code = code
        self.wait_seconds = wait_seconds


class Coordinator(Protocol):
    async def touch(self) -> bool: ...
    async def claim(self) -> Job | None: ...
    async def progress(self, job: Job, progress: Progress) -> bool: ...
    async def begin(self, job: Job) -> bool: ...
    async def authorize(self, job: Job) -> bool: ...
    async def record(self, job: Job, message: int) -> bool: ...
    async def confirm(self, job: Job, proof: Proof) -> bool: ...
    async def fail(self, job: Job, code: str, wait_seconds: int) -> str | None: ...


Report = Callable[[Progress], Awaitable[None]]


class Adapter(Protocol):
    """Only explicitly licensed and platform-permitted media.

    prepare may stage chunks but MUST NOT create a Telegram post. It must honor
    the reservation even including queued chunks. assert_permitted must consult
    the current source/destination platform permissions and fail closed.
    publish submits exactly once, with no hidden retry after an ambiguous result.
    verify independently checks destination identity, size and relay hash.
    release removes only resources owned by this attempt.
    """
    async def assert_permitted(self, job: Job) -> None: ...
    async def prepare(self, job: Job, report: Report) -> None: ...
    async def publish(self, job: Job) -> int: ...
    async def verify(self, job: Job, message: int) -> Proof: ...
    async def release(self, job: Job) -> None: ...


class Worker:
    def __init__(self, coordinator: Coordinator, adapter: Adapter, max_jobs: int = 1,
                 buffer_budget: int = 300 * 1024 * 1024,
                 heartbeat_seconds: float = 15.0, publish_wait_seconds: float = 900.0):
        if not 1 <= max_jobs <= 20 or buffer_budget < 0 or not 0 < heartbeat_seconds <= 30 or publish_wait_seconds <= 0:
            raise ValueError("invalid worker configuration")
        self.coordinator, self.adapter = coordinator, adapter
        self.max_jobs, self.buffer_budget = max_jobs, buffer_budget
        self.heartbeat_seconds = heartbeat_seconds
        self.publish_wait_seconds = publish_wait_seconds
        self.tasks: dict[asyncio.Task, Job] = {}

    async def run_job(self, job: Job) -> None:
        current = Progress()
        lock = asyncio.Lock()

        async def report(p: Progress) -> None:
            nonlocal current
            async with lock:
                if (p.downloaded < current.downloaded or p.uploaded < current.uploaded
                    or p.buffer_peak < current.buffer_peak
                    or p.downloaded > job.expected_bytes or p.uploaded > job.expected_bytes
                    or p.buffer_peak > job.reservation_bytes
                    or (job.route == "relay" and p.uploaded > p.downloaded)):
                    raise TransferError("INVALID_COUNTERS")
                current = p
                if not await self.coordinator.progress(job, current):
                    raise TransferError("LEASE_OR_PERMISSION_LOST")

        async def pulse() -> None:
            while True:
                await asyncio.sleep(self.heartbeat_seconds)
                async with lock:
                    if not await self.coordinator.progress(job, current):
                        raise TransferError("LEASE_OR_PERMISSION_LOST")

        async def execute() -> None:
            await self.adapter.assert_permitted(job)
            await report(Progress())
            await self.adapter.prepare(job, report)
            if job.route == "relay" and (current.downloaded != job.expected_bytes or current.uploaded != job.expected_bytes):
                raise TransferError("INCOMPLETE_STAGING")
            # Wait for destination serialization, while pulse maintains the lease.
            await self.adapter.assert_permitted(job)
            deadline = asyncio.get_running_loop().time() + self.publish_wait_seconds
            while True:
                if asyncio.get_running_loop().time() >= deadline:
                    raise TransferError("PUBLISH_GATE_TIMEOUT")
                # Waiting on another publication only requires a database check.
                # Reinspect Telegram after admission, immediately before sending.
                if await self.coordinator.begin(job):
                    break
                await asyncio.sleep(min(2, self.heartbeat_seconds))
                async with lock:
                    if not await self.coordinator.progress(job, current):
                        raise TransferError("LEASE_OR_PERMISSION_LOST")
            # The coordinator commits the publishing state before any external send.
            # An exception after this point is quarantined by SQL, not re-sent.
            await self.adapter.assert_permitted(job)
            if not await self.coordinator.authorize(job):
                raise TransferError("FINAL_AUTHORIZATION_LOST")
            message = await self.adapter.publish(job)
            if not await self.coordinator.record(job, message):
                raise TransferError("PUBLICATION_ACK_LOST")
            proof = await self.adapter.verify(job, message)
            if proof.size != job.expected_bytes or (job.route == "relay" and not proof.sha256):
                raise TransferError("INTEGRITY_FAILED")
            if not await self.coordinator.confirm(job, proof):
                raise TransferError("VERIFICATION_ACK_LOST")

        main = asyncio.create_task(execute())
        heartbeat = asyncio.create_task(pulse())
        try:
            done, _ = await asyncio.wait({main, heartbeat}, return_when=asyncio.FIRST_COMPLETED)
            if main in done:
                await main
            else:
                await heartbeat
        except asyncio.CancelledError:
            main.cancel()
            await asyncio.gather(main, return_exceptions=True)
            # Durable SQL state/reaper decides whether a failed send is uncertain.
            try:
                await self.coordinator.fail(job, "WORKER_STOPPED", 0)
            except Exception:
                pass
            raise
        except Exception as exc:
            main.cancel()
            await asyncio.gather(main, return_exceptions=True)
            code = exc.code if isinstance(exc, TransferError) else "ADAPTER_OR_COORDINATOR_ERROR"
            wait = exc.wait_seconds if isinstance(exc, TransferError) else 0
            try:
                await self.coordinator.fail(job, code, wait)
            except Exception:
                # Coordinator outage: let the persistent lease expire. Never resend here.
                pass
        finally:
            heartbeat.cancel()
            main.cancel()
            await asyncio.gather(main, heartbeat, return_exceptions=True)
            await self.adapter.release(job)

    async def tick(self) -> int:
        """Admit work respecting both database and local process limits."""
        finished = [task for task in self.tasks if task.done()]
        for task in finished:
            self.tasks.pop(task)
            task.result()
        if not await self.coordinator.touch():
            return 0
        admitted = 0
        while len(self.tasks) < self.max_jobs:
            job = await self.coordinator.claim()
            if job is None:
                break
            reserved = sum(j.reservation_bytes for j in self.tasks.values())
            if reserved + job.reservation_bytes > self.buffer_budget:
                await self.coordinator.fail(job, "LOCAL_BUFFER_LIMIT", 0)
                break
            self.tasks[asyncio.create_task(self.run_job(job))] = job
            admitted += 1
        return admitted

    async def stop(self) -> None:
        tasks = list(self.tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self.tasks.clear()


class PostgresCoordinator:
    """Trusted server process only. Requires psycopg 3; never distribute DSN to clients/PCs.

    Each RPC runs in an independent committed transaction. The G3 remote
    API authenticates a worker and binds its identity server-side.
    """
    def __init__(self, dsn: str, worker_id: UUID):
        self.dsn, self.worker_id = dsn, worker_id

    async def _call(self, sql: str, parameters: tuple):
        def query():
            import psycopg
            with psycopg.connect(self.dsn, connect_timeout=5) as conn:
                with conn.cursor() as cur:
                    cur.execute("set local statement_timeout = '15s'")
                    cur.execute(sql, parameters)
                    return cur.fetchone()
        return await asyncio.to_thread(query)

    async def touch(self) -> bool:
        return bool((await self._call("select hana_gateway.touch_transfer_worker(%s)", (self.worker_id,)))[0])

    async def claim(self) -> Job | None:
        row = await self._call("select * from hana_gateway.claim_transfer(%s)", (self.worker_id,))
        return Job(*row) if row else None

    def _key(self, job: Job) -> tuple:
        return job.job_id, self.worker_id, job.token

    async def progress(self, job: Job, progress: Progress) -> bool:
        return bool((await self._call("select hana_gateway.transfer_progress(%s,%s,%s,%s,%s,%s)",
                    self._key(job) + (progress.downloaded, progress.uploaded, progress.buffer_peak)))[0])

    async def begin(self, job: Job) -> bool:
        return bool((await self._call("select hana_gateway.begin_transfer_publish(%s,%s,%s)", self._key(job)))[0])

    async def authorize(self, job: Job) -> bool:
        return bool((await self._call("select hana_gateway.authorize_transfer_send(%s,%s,%s)", self._key(job)))[0])

    async def record(self, job: Job, message: int) -> bool:
        return bool((await self._call("select hana_gateway.record_transfer_publication(%s,%s,%s,%s)",
                    self._key(job) + (message,)))[0])

    async def confirm(self, job: Job, proof: Proof) -> bool:
        return bool((await self._call("select hana_gateway.confirm_transfer(%s,%s,%s,%s,%s,%s)",
                    self._key(job) + (proof.size, proof.sha256, proof.reference)))[0])

    async def fail(self, job: Job, code: str, wait_seconds: int) -> str | None:
        return (await self._call("select hana_gateway.fail_transfer(%s,%s,%s,%s,%s)",
                self._key(job) + (code, wait_seconds)))[0]
