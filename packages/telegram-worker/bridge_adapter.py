"""G3 adapter: authorized private channels only; reuses the legacy block pipeline.

The transport owns Telegram-specific calls; unit tests use synthetic byte streams.
No fallback for restricted media. No file or media upload to the control plane.
"""
from __future__ import annotations

import asyncio
import hashlib
import math
import secrets
import time
from dataclasses import dataclass
from typing import Any, AsyncIterator, Callable, Protocol

from orchestrator import Job, Progress, Proof, Report, TransferError

PART = 512 * 1024
MAX_FILE = 2000 * 1024**2  # legacy validated range; larger files fail closed
MIN_RELAY_RESERVATION = 3 * PART


@dataclass(frozen=True)
class Media:
    document_id: int
    size: int
    source: Any
    destination: Any
    message: Any


@dataclass(frozen=True)
class Upload:
    file_id: int
    parts: int
    size: int
    md5: str | None
    sha256: str


@dataclass
class TransferMetrics:
    downloaded: int = 0
    acknowledged: int = 0
    payload_peak: int = 0
    first_ack_seconds: float | None = None
    first_ack_downloaded: int | None = None
    staging_seconds: float = 0.0
    verification_bytes: int = 0
    verification_seconds: float = 0.0
    integrity_verified: bool = False


@dataclass
class Attempt:
    media: Media
    upload: Upload | None = None
    sent: bool = False
    metrics: TransferMetrics | None = None


class Transport(Protocol):
    async def inspect(self, job: Job) -> Media: ...
    def chunks(self, message: Any) -> AsyncIterator[bytes]: ...
    async def save_part(self, file_id: int, index: int, total: int, big: bool, data: bytes) -> None: ...
    async def forward(self, job: Job, media: Media) -> int: ...
    async def send_uploaded(self, job: Job, media: Media, upload: Upload) -> int: ...
    async def read_destination(self, job: Job, media: Media, message_id: int) -> Media: ...


async def close_iterator(iterator):
    closer = getattr(iterator,"aclose",None) or getattr(iterator,"close",None)
    if closer:
        await closer()


class BridgeAdapter:
    def __init__(self, transport: Transport, sources: set[str], destinations: set[str], *, part_size=PART,
                 telemetry: Callable[[str, TransferMetrics], None] | None = None):
        if not sources or not destinations or sources & destinations or part_size <= 0:
            raise ValueError("separate source/destination allowlists required")
        self.transport, self.sources, self.destinations = transport, frozenset(sources), frozenset(destinations)
        self.part_size = part_size
        self.telemetry = telemetry
        self.attempts: dict[tuple, Attempt] = {}

    def _key(self, job):
        return job.job_id, job.token

    async def assert_permitted(self, job):
        if job.source_chat not in self.sources or job.destination_chat not in self.destinations:
            raise TransferError("PERMISSION_DENIED")
        if job.route not in ("direct","relay") or not 0<job.expected_bytes<=MAX_FILE:
            raise TransferError("UNSUPPORTED_MEDIA")
        if job.route=="relay" and job.reservation_bytes < 3*self.part_size:
            raise TransferError("INVALID_BUFFER_RESERVATION")
        media=await self.transport.inspect(job)
        if media.size!=job.expected_bytes:
            raise TransferError("SOURCE_CHANGED")
        key=self._key(job)
        old=self.attempts.get(key)
        if old and old.media.document_id != media.document_id:
            raise TransferError("SOURCE_CHANGED")
        if old:
            old.media=media
        else:
            metrics = TransferMetrics() if self.telemetry is not None else None
            self.attempts[key]=Attempt(media, metrics=metrics)

    async def prepare(self, job, report: Report):
        state=self.attempts[self._key(job)]
        if job.route=="direct":
            return
        total=math.ceil(job.expected_bytes/self.part_size)
        # Two chunk reserves for iterator/verification overhead. 6 in-flight parts max,
        # like the legacy bridge. This is bounded payload, not process-wide RSS.
        slots=min(6, job.reservation_bytes//self.part_size-2)
        if slots<1:
            raise TransferError("INVALID_BUFFER_RESERVATION")
        big=job.expected_bytes>10*1024**2
        fid=secrets.randbits(63) or 1
        md5=hashlib.md5(usedforsecurity=False) if not big else None
        sha=hashlib.sha256()
        down=up=peak=index=0
        metrics=state.metrics
        started=time.monotonic()
        pending: set[asyncio.Task]=set()
        iterator=self.transport.chunks(state.media.message)
        last=0.0

        async def persist(force=False):
            nonlocal last
            now=time.monotonic()
            if force or now-last>=2:
                await report(Progress(down,up,peak))
                last=now

        async def save(i, data):
            await self.transport.save_part(fid,i,total,big,data)
            if metrics is not None:
                metrics.acknowledged += len(data)
                if metrics.first_ack_seconds is None:
                    metrics.first_ack_seconds = time.monotonic()-started
                    metrics.first_ack_downloaded = down
            return len(data)

        async def drain():
            nonlocal up, pending
            done,pending=await asyncio.wait(pending,return_when=asyncio.FIRST_COMPLETED)
            # Retrieve every completed result even on errors, then cancel pending in finally.
            results=await asyncio.gather(*done,return_exceptions=True)
            errors=[r for r in results if isinstance(r,BaseException)]
            if errors:
                flood=next((e for e in errors if isinstance(e,TransferError) and e.code=="FLOOD_WAIT"),None)
                raise flood or errors[0]
            first=up==0
            up+=sum(results)
            await persist(first)

        try:
            async for data in iterator:
                if index>=total or len(data)!=min(self.part_size,job.expected_bytes-down):
                    raise TransferError("INCOMPLETE_STAGING")
                down+=len(data)
                peak=max(peak,down-up)
                if peak>job.reservation_bytes:
                    raise TransferError("LOCAL_BUFFER_LIMIT")
                sha.update(data)
                if md5: md5.update(data)
                pending.add(asyncio.create_task(save(index,data)))
                index+=1
                if len(pending)>=slots:
                    await drain()
            while pending:
                await drain()
            if down!=job.expected_bytes or up!=down or index!=total:
                raise TransferError("INCOMPLETE_STAGING")
            await persist(True)
            state.upload=Upload(fid,total,down,md5.hexdigest() if md5 else None,sha.hexdigest())
        finally:
            for task in pending: task.cancel()
            await asyncio.gather(*pending,return_exceptions=True)
            if metrics is not None:
                metrics.downloaded = down
                metrics.payload_peak = peak
                metrics.staging_seconds = time.monotonic()-started
            await close_iterator(iterator)

    async def publish(self, job):
        state=self.attempts[self._key(job)]
        if state.sent:
            raise TransferError("DUPLICATE_LOCAL_SEND")
        # Only one attempt at an external publish. The G2 database committed publishing first.
        state.sent=True
        if job.route=="direct":
            return await self.transport.forward(job,state.media)
        if not state.upload:
            raise TransferError("INCOMPLETE_STAGING")
        return await self.transport.send_uploaded(job,state.media,state.upload)

    async def verify(self, job, message):
        state=self.attempts[self._key(job)]
        metrics=state.metrics
        started=time.monotonic()
        try:
            proof=await self._verify(job,state,message)
            if metrics is not None:
                metrics.integrity_verified = True
            return proof
        finally:
            if metrics is not None:
                metrics.verification_seconds = time.monotonic()-started

    async def _verify(self, job, state, message):
        dest=await self.transport.read_destination(job,state.media,message)
        if dest.size!=job.expected_bytes:
            raise TransferError("INTEGRITY_FAILED")
        if job.route=="direct":
            if dest.document_id!=state.media.document_id:
                raise TransferError("INTEGRITY_FAILED")
            return Proof(dest.size,None,f"telegram-verified:message:{message}:document:{dest.document_id}")
        sha=hashlib.sha256(); size=0
        iterator=self.transport.chunks(dest.message)
        try:
            async for data in iterator:
                if not data or len(data)>self.part_size:
                    raise TransferError("INTEGRITY_FAILED")
                size+=len(data)
                if state.metrics is not None:
                    state.metrics.verification_bytes = size
                if size>job.expected_bytes:
                    raise TransferError("INTEGRITY_FAILED")
                sha.update(data)
        finally:
            await close_iterator(iterator)
        digest=sha.hexdigest()
        if not state.upload or size!=job.expected_bytes or digest!=state.upload.sha256:
            raise TransferError("INTEGRITY_FAILED")
        return Proof(size,digest,f"telegram-sha256-verified:message:{message}:document:{dest.document_id}")

    async def release(self, job):
        state=self.attempts.pop(self._key(job),None)
        if state is not None and state.metrics is not None and self.telemetry is not None:
            self.telemetry(job.route,state.metrics)


class TelethonTransport:
    """Official MTProto operations. Only own private unprotected channels for G3.
    No scraping, no protected-download fallback and no removal of attribution.
    """
    def __init__(self, client):
        from telethon import types, functions, utils, errors
        self.client=client
        self.T,self.F,self.utils,self.errors=types,functions,utils,errors
        self.flood_until=0.0

    def _guard_flood(self):
        remaining=math.ceil(self.flood_until-time.monotonic())
        if remaining>0:
            raise TransferError("FLOOD_WAIT",remaining)

    def _translate(self, exc):
        if isinstance(exc, (self.errors.FloodWaitError, self.errors.FloodPremiumWaitError)):
            wait=max(1,int(exc.seconds))
            self.flood_until=max(self.flood_until,time.monotonic()+wait)
            return TransferError("FLOOD_WAIT",wait)
        if type(exc).__name__ in {"ChatForwardsRestrictedError", "ChatWriteForbiddenError",
                                 "ChannelPrivateError", "ChatAdminRequiredError", "UserBannedInChannelError"}:
            return TransferError("PLATFORM_BLOCKED")
        if isinstance(exc, TransferError):
            return exc
        return TransferError("TELEGRAM_OPERATION_FAILED")

    async def _call(self, operation, timeout=45):
        self._guard_flood()
        try:
            return await asyncio.wait_for(operation(),timeout)
        except Exception as exc:
            raise self._translate(exc) from None

    async def _channel(self, chat):
        peer=int(chat)
        try:
            entity=await self._call(lambda:self.client.get_entity(peer))
        except TransferError as exc:
            # Don't use a different account or alternate download route; only resolve
            # the ID already in this authorized account's dialogs.
            if exc.code!="TELEGRAM_OPERATION_FAILED":
                raise
            async def lookup():
                async for dialog in self.client.iter_dialogs():
                    if dialog.id==peer:
                        return dialog.entity
                raise TransferError("PERMISSION_DENIED")
            entity=await self._call(lookup)
            # Fresh entity read after cache fill, not cached protection state.
            entity=await self._call(lambda:self.client.get_entity(entity))
        if (not isinstance(entity,self.T.Channel) or not entity.creator or not entity.broadcast
            or not hasattr(entity,"noforwards") or entity.noforwards or getattr(entity,"username",None)
            or any(getattr(u,"active",False) for u in (getattr(entity,"usernames",None) or []))
            or self.utils.get_peer_id(entity)!=peer):
            raise TransferError("PLATFORM_BLOCKED")
        return entity

    def _media(self, msg, source, dest, expected_chat, expected_message):
        if (not msg or getattr(msg,"id",None)!=expected_message or not getattr(msg,"peer_id",None)
            or self.utils.get_peer_id(msg.peer_id)!=int(expected_chat)
            or not hasattr(msg,"noforwards") or msg.noforwards or getattr(msg,"grouped_id",None)
            or not getattr(msg,"video",None) or msg.video.mime_type!="video/mp4"
            or getattr(msg.media,"ttl_seconds",None)):
            raise TransferError("PLATFORM_BLOCKED")
        return Media(int(msg.video.id),int(msg.video.size),source,dest,msg)

    async def inspect(self, job):
        if job.source_chat==job.destination_chat:
            raise TransferError("PERMISSION_DENIED")
        src=await self._channel(job.source_chat)
        dst=await self._channel(job.destination_chat)
        msg=await self._call(lambda:self.client.get_messages(src,ids=job.source_message))
        return self._media(msg,src,dst,job.source_chat,job.source_message)

    async def chunks(self, message):
        self._guard_flood()
        iterator=self.client.iter_download(message,request_size=PART,chunk_size=PART)
        try:
            while True:
                self._guard_flood()
                try:
                    data=await asyncio.wait_for(iterator.__anext__(),45)
                except StopAsyncIteration:
                    break
                except Exception as exc:
                    raise self._translate(exc) from None
                yield data
        except BaseException:
            # Telethon can fail before its iterator has a sender to close.
            try:
                await close_iterator(iterator)
            except Exception:
                pass
            raise
        else:
            await close_iterator(iterator)

    async def save_part(self, file_id,index,total,big,data):
        request=(self.F.upload.SaveBigFilePartRequest(file_id,index,total,data) if big
                 else self.F.upload.SaveFilePartRequest(file_id,index,data))
        if not await self._call(lambda:self.client(request)):
            raise TransferError("STAGING_REJECTED")

    @staticmethod
    def _random_id(job):
        return (job.marker.int & ((1<<63)-1)) or 1

    def _message_id(self, updates, job):
        random_id=self._random_id(job)
        if isinstance(updates, self.T.UpdateShort):
            entries = (updates.update,)
        else:
            entries = getattr(updates, "updates", ())
        mappings = {entry.id for entry in entries
                    if isinstance(entry, self.T.UpdateMessageID) and entry.random_id == random_id}
        # Updates may not include the mapping; fail closed rather than guessing a message.
        if len(mappings) != 1:
            raise TransferError("PUBLICATION_ACK_LOST")
        return int(mappings.pop())

    async def forward(self, job, media):
        src=await self._call(lambda:self.client.get_input_entity(media.source))
        dst=await self._call(lambda:self.client.get_input_entity(media.destination))
        request=self.F.messages.ForwardMessagesRequest(from_peer=src,id=[job.source_message],
            random_id=[self._random_id(job)],to_peer=dst,silent=True)
        result=await self._call(lambda:self.client(request),90)
        return self._message_id(result,job)

    async def send_uploaded(self, job, media, upload):
        dst=await self._call(lambda:self.client.get_input_entity(media.destination))
        name="hana-"+str(job.marker)+".mp4"
        f=(self.T.InputFileBig(upload.file_id,upload.parts,name) if upload.md5 is None
           else self.T.InputFile(upload.file_id,upload.parts,name,upload.md5))
        attr=[x for x in media.message.video.attributes if isinstance(x,self.T.DocumentAttributeVideo)]
        if not attr:
            raise TransferError("UNSUPPORTED_MEDIA")
        payload=self.T.InputMediaUploadedDocument(file=f,mime_type="video/mp4",
            attributes=attr+[self.T.DocumentAttributeFilename(name)])
        request=self.F.messages.SendMediaRequest(peer=dst,media=payload,
            message=media.message.message or "",entities=media.message.entities,
            random_id=self._random_id(job),silent=True)
        result=await self._call(lambda:self.client(request),90)
        return self._message_id(result,job)

    async def read_destination(self,job,media,message_id):
        dst=await self._channel(job.destination_chat)
        msg=await self._call(lambda:self.client.get_messages(dst,ids=message_id))
        return self._media(msg,dst,dst,job.destination_chat,message_id)
