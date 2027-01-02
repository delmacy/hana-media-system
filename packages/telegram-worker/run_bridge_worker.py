"""Explicit opt-in PC/VPS worker; no Supabase/DB secrets on this machine."""
from __future__ import annotations
import asyncio
import json
import logging
import os
import re
import sys
from contextlib import contextmanager
from dataclasses import asdict
from pathlib import Path

import aiohttp
from bridge_adapter import BridgeAdapter, TelethonTransport
from orchestrator import Worker
from remote_coordinator import RemoteCoordinator

CHAT=re.compile(r"^-100[1-9][0-9]{0,18}$")
LOG=logging.getLogger("hana.bridge")


def process_peak_rss_bytes():
    if sys.platform == "win32":
        import win32api
        import win32process
        return win32process.GetProcessMemoryInfo(win32api.GetCurrentProcess())["PeakWorkingSetSize"]
    import resource
    unit = 1 if sys.platform == "darwin" else 1024
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * unit


def log_transfer_metrics(route, metrics):
    data = asdict(metrics)
    for name, length, elapsed in (
        ("download_Bps", metrics.downloaded, metrics.staging_seconds),
        ("upload_ack_Bps", metrics.acknowledged, metrics.staging_seconds),
        ("verification_Bps", metrics.verification_bytes, metrics.verification_seconds),
    ):
        data[name] = round(length / elapsed, 1) if elapsed > 0 else None
    try:
        data["process_peak_rss_bytes"] = process_peak_rss_bytes()
    except Exception:
        data["process_peak_rss_bytes"] = None
    data["route"] = route
    LOG.info("transfer_metrics %s", json.dumps(data, separators=(",", ":")))


def allowlist(name):
    values={x.strip() for x in os.environ[name].split(",") if x.strip()}
    if not values or any(not CHAT.fullmatch(x) for x in values):
        raise ValueError("invalid channel allowlist")
    return values


@contextmanager
def session_lock(path):
    # Local process protection. Legacy program must also be stopped before activation.
    lock=path.with_name(path.name+".hana-worker.lock")
    with lock.open("a+b") as file:
        file.seek(0,2)
        if file.tell()==0:
            file.write(b"0"); file.flush()
        file.seek(0)
        if sys.platform=="win32":
            import msvcrt
            msvcrt.locking(file.fileno(),msvcrt.LK_NBLCK,1)
        else:
            import fcntl
            fcntl.flock(file.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        try:
            yield
        finally:
            file.seek(0)
            if sys.platform=="win32":
                msvcrt.locking(file.fileno(),msvcrt.LK_UNLCK,1)
            else:
                fcntl.flock(file.fileno(),fcntl.LOCK_UN)


def build_telegram():
    from telethon import TelegramClient
    from telethon.sessions import StringSession
    dpapi=os.environ.get("HANA_TELEGRAM_DPAPI_FILE")
    if dpapi:
        if sys.platform!="win32":
            raise ValueError("DPAPI session only on original Windows account")
        import win32crypt
        path=Path(dpapi)
        api,secret,session=win32crypt.CryptUnprotectData(path.read_bytes(),None,None,None,1)[1].decode().splitlines()
        session=StringSession(session)
    else:
        path=Path(os.environ["HANA_TELEGRAM_SESSION_FILE"])
        if path.suffix!=".session" or not path.is_file():
            raise ValueError("provide existing authorized session; no interactive login")
        api=os.environ["HANA_TELEGRAM_API_ID"]
        secret=Path(os.environ["HANA_TELEGRAM_API_HASH_FILE"]).read_text().strip()
        session=str(path)
    client=TelegramClient(session,int(api),secret,receive_updates=False,
                         request_retries=0,connection_retries=1,auto_reconnect=False,
                         flood_sleep_threshold=0,raise_last_call_error=True)
    return client


async def run():
    if os.environ.get("HANA_BRIDGE_ENABLED")!="1":
        raise SystemExit("Worker disabled. Explicit homologation opt-in required.")
    sources,destinations=allowlist("HANA_SOURCE_CHAT_IDS"),allowlist("HANA_DEST_CHAT_IDS")
    if sources & destinations:
        raise ValueError("source/destination allowlists must be disjoint")
    token=Path(os.environ["HANA_WORKER_TOKEN_FILE"]).read_text().strip()
    path=Path(os.environ.get("HANA_TELEGRAM_DPAPI_FILE") or os.environ["HANA_TELEGRAM_SESSION_FILE"])
    if not path.is_file():
        raise ValueError("existing Telegram session required")
    max_jobs=int(os.environ.get("HANA_MAX_JOBS","2"))
    budget=int(os.environ.get("HANA_BUFFER_MIB","300"))*1024**2
    with session_lock(path):
        client=build_telegram()
        async with aiohttp.ClientSession(trust_env=False) as session:
            co=RemoteCoordinator(os.environ["HANA_GATEWAY_URL"],token,session,
                                 local_test=os.environ.get("HANA_GATEWAY_LOCAL_TEST")=="1")
            worker=Worker(co, BridgeAdapter(TelethonTransport(client),sources,destinations,
                                            telemetry=log_transfer_metrics),
                          max_jobs=max_jobs,buffer_budget=budget)
            try:
                if not await co.touch():
                    raise RuntimeError("worker not active")
                await client.connect()
                if not await client.is_user_authorized():
                    raise RuntimeError("Telegram session is not authorized")
                LOG.info("worker ready; slots=%s; buffer budget MiB=%s",max_jobs,budget//1024**2)
                while True:
                    try:
                        await worker.tick()
                        await asyncio.sleep(1)
                    except Exception as exc:
                        LOG.warning("worker tick failed: %s",type(exc).__name__)
                        await asyncio.sleep(5)
            finally:
                await worker.stop()
                await client.disconnect()


if __name__=="__main__":
    logging.basicConfig(level=logging.INFO,format="%(asctime)s %(levelname)s %(message)s")
    # Never enable Telethon debug logs: they may include identifiers/session details.
    logging.getLogger("telethon").setLevel(logging.CRITICAL)
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        pass
    except Exception as exc:
        LOG.error("worker initialization failed: %s",type(exc).__name__)
        raise SystemExit(1) from None
