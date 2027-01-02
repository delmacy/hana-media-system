"""Private G3 control plane. No media, session, arbitrary SQL or operator endpoint."""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import re
import ssl
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Callable
from uuid import UUID

from aiohttp import web
from orchestrator import PostgresCoordinator, Progress, Proof

LOG = logging.getLogger("hana.worker_api")
TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{43}$")
HEX = re.compile(r"^[a-f0-9]{64}$")
CODE = re.compile(r"^[A-Z][A-Z0-9_]{1,79}$")
MAX_INT = 2**63 - 1


@dataclass(frozen=True)
class Lease:
    job_id: UUID
    token: UUID


def strict_object(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ValueError("duplicate field")
        result[k] = v
    return result


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


class CredentialFile:
    """Read on each request: atomically replace file to revoke/rotate credentials.
    File contains only SHA-256 of randomly generated 256-bit bearer tokens.
    """
    def __init__(self, path: Path):
        self.path = path

    def authenticate(self, header: str) -> UUID | None:
        if not header.startswith("Bearer ") or not TOKEN_RE.fullmatch(header[7:]):
            return None
        digest = token_digest(header[7:])
        try:
            with self.path.open("rb") as stream:
                data = stream.read(262145)
            if len(data) > 262144:
                return None
            records = json.loads(data, object_pairs_hook=strict_object)
            if not isinstance(records, dict):
                return None
            entry = records.get(digest)
            if not isinstance(entry, dict) or set(entry) != {"worker_id", "expires_at"}:
                return None
            expiry = entry["expires_at"]
            if type(expiry) is not int or expiry <= time.time():
                return None
            return UUID(entry["worker_id"])
        except (OSError, TypeError, KeyError, ValueError):
            return None


def integer(value, lower=0, upper=MAX_INT):
    if type(value) is not int or not lower <= value <= upper:
        raise ValueError("integer out of range")
    return value


def uuid(value):
    if not isinstance(value, str) or str(UUID(value)) != value:
        raise ValueError("invalid UUID")
    return UUID(value)


def object_fields(data, fields):
    if not isinstance(data, dict) or set(data) != set(fields):
        raise ValueError("unexpected fields")


def evidence(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 1000 or any(ord(c)<32 for c in value):
        raise ValueError("invalid evidence")
    return value


def response(data, status=200):
    return web.json_response(data, status=status, headers={"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"})


def job_wire(job):
    if job is None:
        return None
    return {k: str(v) if isinstance(v, UUID) else v for k, v in asdict(job).items()}


OPERATIONS = {
    "touch": (), "claim": (),
    "progress": ("job_id", "lease_token", "downloaded", "uploaded", "buffer_peak"),
    "begin": ("job_id", "lease_token"),
    "authorize": ("job_id", "lease_token"),
    "record": ("job_id", "lease_token", "message_id"),
    "confirm": ("job_id", "lease_token", "size", "sha256", "reference"),
    "fail": ("job_id", "lease_token", "code", "wait_seconds"),
}


def create_app(credentials: CredentialFile, coordinator_for: Callable, reaper=None):
    app = web.Application(client_max_size=8192)
    slots = asyncio.Semaphore(32)
    rate: dict[UUID, tuple[float, float]] = {}

    async def worker_rpc(request: web.Request):
        if request.content_type != "application/json":
            return response({"error":"json_required"}, 415)
        headers = request.headers.getall("Authorization", [])
        worker_id = credentials.authenticate(headers[0]) if len(headers)==1 else None
        if worker_id is None:
            return response({"error":"unauthorized"}, 401)
        op = request.match_info["operation"]
        if op not in OPERATIONS:
            return response({"error":"not_found"}, 404)
        # Bounded per-worker budget, burst 60, sustained 12 req/s; no untrusted identity keys.
        now = time.monotonic()
        last, tokens = rate.get(worker_id, (now, 60.0))
        tokens = min(60.0, tokens + (now-last)*12)
        rate[worker_id] = (now, max(0.0, tokens-1))
        if tokens < 1 or slots.locked():
            return response({"error":"busy"}, 429)
        try:
            async with asyncio.timeout(5):
                data = await request.json(loads=lambda raw: json.loads(raw, object_pairs_hook=strict_object))
            object_fields(data, OPERATIONS[op])
            lease = None if op in ("touch", "claim") else Lease(uuid(data["job_id"]), uuid(data["lease_token"]))
            args = []
            if op == "progress":
                args = [Progress(integer(data["downloaded"]), integer(data["uploaded"]), integer(data["buffer_peak"]))]
            elif op == "record":
                args = [integer(data["message_id"], 1)]
            elif op == "confirm":
                sha = data["sha256"]
                if sha is not None and (not isinstance(sha, str) or not HEX.fullmatch(sha)):
                    raise ValueError("invalid SHA")
                args = [Proof(integer(data["size"], 1), sha, evidence(data["reference"]))]
            elif op == "fail":
                code, wait = data["code"], integer(data["wait_seconds"], upper=2**31-1)
                if not isinstance(code, str) or not CODE.fullmatch(code) or (code=="FLOOD_WAIT" and wait<1):
                    raise ValueError("invalid failure")
                args = [code, wait]
        except web.HTTPRequestEntityTooLarge:
            return response({"error":"body_too_large"}, 413)
        except (ValueError, TypeError, KeyError, TimeoutError, UnicodeError):
            return response({"error":"invalid_request"}, 400)
        try:
            async with slots:
                coordinator = coordinator_for(worker_id)
                result = await getattr(coordinator, op)(*([lease]+args if lease else []))
            if op == "claim":
                return response({"result":job_wire(result)})
            # False/null means expired lease, wrong worker, failed gate or no state transition.
            return response({"result":result})
        except Exception as exc:
            # Do not leak SQL, credentials, job data or stack traces to client/logs.
            LOG.warning("worker RPC failed: %s %s", op, type(exc).__name__)
            return response({"error":"coordinator_unavailable"}, 503)

    app.router.add_post("/v1/worker/{operation}", worker_rpc)
    if reaper:
        async def lifecycle(_app):
            async def sweep():
                while True:
                    try:
                        await reaper()
                    except Exception as e:
                        LOG.warning("reaper failed: %s", type(e).__name__)
                    await asyncio.sleep(15)
            task = asyncio.create_task(sweep())
            yield
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        app.cleanup_ctx.append(lifecycle)
    return app


def main():
    from psycopg.conninfo import conninfo_to_dict
    dsn = os.environ["HANA_GATEWAY_DSN"]
    conn = conninfo_to_dict(dsn)
    # Only an explicit isolated loopback test may omit verified DB TLS.
    loopback = conn.get("host") in ("127.0.0.1", "localhost", "::1")
    if conn.get("sslmode") != "verify-full" and not (loopback and os.environ.get("HANA_GATEWAY_LOCAL_TEST")=="1"):
        raise SystemExit("Configure SSL verify-full for database connection")
    # Refuse an accidentally privileged connection (e.g. postgres/service_role).
    import psycopg
    with psycopg.connect(dsn,connect_timeout=5) as check:
        role=check.execute("select current_user").fetchone()[0]
        if role!="hana_gateway_worker_api":
            raise SystemExit("Use the scoped hana_gateway_worker_api database role")
    creds = CredentialFile(Path(os.environ["HANA_WORKER_CREDENTIALS_FILE"]))
    host = os.environ.get("HANA_GATEWAY_BIND","127.0.0.1")
    cert, key = os.environ.get("HANA_GATEWAY_TLS_CERT"), os.environ.get("HANA_GATEWAY_TLS_KEY")
    tls = None
    if cert and key:
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.minimum_version = ssl.TLSVersion.TLSv1_2
        tls.load_cert_chain(cert, key)
    elif host not in ("127.0.0.1","::1"):
        raise SystemExit("Non-loopback bind requires TLS certificate and key")
    # Loopback HTTP is for an HTTPS reverse proxy or explicit local homologation.
    async def reap():
        coordinator = PostgresCoordinator(dsn, UUID(int=0))
        await coordinator._call("select hana_gateway.reap_transfers()", ())
    web.run_app(create_app(creds, lambda wid: PostgresCoordinator(dsn, wid), reap),
                host=host, port=int(os.environ.get("HANA_GATEWAY_PORT","17846")),
                ssl_context=tls, access_log=None, print=None)


if __name__ == "__main__":
    main()
