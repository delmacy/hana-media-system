"""Remote worker client. Only its own short-lived token; never DB credentials."""
from __future__ import annotations
from urllib.parse import urlsplit
from uuid import UUID
import aiohttp
from orchestrator import Job, Progress, Proof


class RemoteCoordinator:
    def __init__(self, base_url: str, token: str, session: aiohttp.ClientSession, *, local_test=False):
        u = urlsplit(base_url)
        if (u.username or u.password or u.query or u.fragment or u.path not in ("","/")
            or not u.hostname or (u.scheme!="https" and not
            (local_test and u.scheme=="http" and u.hostname in ("127.0.0.1","::1")))):
            raise ValueError("HTTPS endpoint required (explicit loopback test exception)")
        if len(token)!=43 or not token.isascii() or any(c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-" for c in token):
            raise ValueError("invalid worker token")
        self.base, self.token, self.session = base_url.rstrip("/"), token, session

    async def _rpc(self, op, data):
        async with self.session.post(self.base+"/v1/worker/"+op, json=data,
                    headers={"Authorization":"Bearer "+self.token}, allow_redirects=False,
                    timeout=aiohttp.ClientTimeout(total=25)) as res:
            if res.status!=200:
                raise RuntimeError("worker API status "+str(res.status))
            body=await res.json()
            if not isinstance(body,dict) or set(body)!={"result"}:
                raise RuntimeError("invalid worker API response")
            return body["result"]

    async def touch(self):
        return (await self._rpc("touch",{})) is True

    async def claim(self):
        obj=await self._rpc("claim",{})
        if obj is None:
            return None
        for k in ("job_id","token","marker"):
            obj[k]=UUID(obj[k])
        return Job(**obj)

    def _key(self, job):
        return {"job_id":str(job.job_id), "lease_token":str(job.token)}

    async def progress(self, job, progress: Progress):
        return (await self._rpc("progress",{**self._key(job),"downloaded":progress.downloaded,
                    "uploaded":progress.uploaded,"buffer_peak":progress.buffer_peak})) is True

    async def begin(self, job):
        return (await self._rpc("begin",self._key(job))) is True

    async def authorize(self, job):
        return (await self._rpc("authorize",self._key(job))) is True

    async def record(self, job, message):
        return (await self._rpc("record",{**self._key(job),"message_id":message})) is True

    async def confirm(self, job, proof: Proof):
        return (await self._rpc("confirm",{**self._key(job),"size":proof.size,
                  "sha256":proof.sha256,"reference":proof.reference})) is True

    async def fail(self, job, code, wait_seconds):
        return await self._rpc("fail",{**self._key(job),"code":code,"wait_seconds":wait_seconds})
