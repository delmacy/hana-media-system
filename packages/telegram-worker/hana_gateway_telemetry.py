"""HANA Gateway benchmark telemetry; no Telegram calls or credentials.

Register the same mutable progress dict passed to ponte.stream().
The shared-pool controller supplies a snapshot of its real reserved bytes.
"""
import asyncio
import json
import os
import time
from pathlib import Path

MIB = 1024 ** 2
TERMINAL = {"validado", "erro", "cancelado"}
STATES = {"fila", "transferindo", "publicando", "verificando", "validado", "erro", "cancelado"}


class Monitor:
    def __init__(self, directory, run_id, pool_snapshot, interval=5.0, clock=time.monotonic):
        if interval <= 0:
            raise ValueError("interval > 0")
        self.path = Path(directory)
        self.path.mkdir(parents=True, exist_ok=True)
        self.run_id = str(run_id)
        self.pool_snapshot = pool_snapshot
        self.interval = interval
        self.clock = clock
        self.phase = 0
        self.jobs = {}
        self.previous = {}
        self.last_tick = clock()
        self.begin = self.last_tick
        self.pool_peak = 0
        self.stopped = asyncio.Event()
        self.last_error = None
        try:
            import psutil
            self.rss = lambda: psutil.Process().memory_info().rss
        except ImportError:
            self.rss = lambda: None

    def start_phase(self, phase):
        if any(j["state"] not in TERMINAL for j in self.jobs.values()):
            raise RuntimeError("previous phase still active")
        self.phase = int(phase)
        self.jobs.clear()
        self.previous.clear()
        self.pool_peak = 0
        self.begin = self.last_tick = self.clock()
        self.emit("phase_start")

    def register(self, job_id, size, progress):
        key = str(job_id)
        if key in self.jobs or size <= 0:
            raise ValueError("duplicate job or invalid file size")
        self.jobs[key] = {"size": int(size), "progress": progress, "state": "fila"}

    def state(self, job_id, state):
        if state not in STATES:
            raise ValueError("invalid state")
        self.jobs[str(job_id)]["state"] = state
        self.emit("state_change")

    def snapshot(self, sample=True):
        now = self.clock()
        elapsed = now - self.begin
        dt = now - self.last_tick
        rows = []
        down_rate = up_rate = 0.0
        for key, job in self.jobs.items():
            p = job["progress"]
            size = job["size"]
            down, up = int(p.get("down", 0)), int(p.get("up", 0))
            last_down, last_up = self.previous.get(key, (0, 0))
            dr = max(0, down - last_down) / dt if dt > 0 else 0.0
            ur = max(0, up - last_up) / dt if dt > 0 else 0.0
            down_rate += dr
            up_rate += ur
            rows.append({
                "id": key, "estado": job["state"], "total_bytes": size,
                "download_bytes": down, "upload_ack_bytes": up,
                "download_pct": round(100 * min(down, size) / size, 2),
                "upload_pct": round(100 * min(up, size) / size, 2),
                "download_Bps": round(dr, 1), "upload_Bps": round(ur, 1),
                "inflight_payload_bytes": max(0, down - up),
                "first_ack_at_download_bytes": p.get("first_ack"),
            })
            if sample:
                self.previous[key] = (down, up)
        if sample:
            self.last_tick = now
        pool = self.pool_snapshot()
        used = int(pool["used_bytes"])
        limit = int(pool["limit_bytes"])
        # For exact peak, pass the controller's own peak counter.
        self.pool_peak = max(self.pool_peak, used, int(pool.get("peak_bytes", used)))
        total = sum(r["total_bytes"] for r in rows)
        down = sum(r["download_bytes"] for r in rows)
        up = sum(r["upload_ack_bytes"] for r in rows)
        remaining = sum(max(0, r["total_bytes"] - r["upload_ack_bytes"])
                        for r in rows if r["estado"] not in TERMINAL)
        return {
            "schema": 1, "run_id": self.run_id, "phase": self.phase,
            "timestamp_utc_epoch": time.time(), "phase_elapsed_s": round(elapsed, 2),
            "registradas": len(rows),
            "ativas": sum(r["estado"] not in TERMINAL | {"fila"} for r in rows),
            "validadas": sum(r["estado"] == "validado" for r in rows),
            "erros": sum(r["estado"] == "erro" for r in rows),
            "total_bytes": total, "download_bytes": down, "upload_ack_bytes": up,
            "download_pct": round(100 * min(down, total) / total, 2) if total else 0,
            "upload_pct": round(100 * min(up, total) / total, 2) if total else 0,
            "download_Bps": round(down_rate, 1), "upload_Bps": round(up_rate, 1),
            "eta_upload_s": round(remaining / up_rate, 1) if up_rate > 0 and remaining else None,
            "pool": {"used_bytes": used, "limit_bytes": limit, "peak_bytes": self.pool_peak,
                     "occupancy_pct": round(100 * used / limit, 2) if limit else None,
                     "network_ops": pool.get("network_ops"),
                     "network_limit": pool.get("network_limit")},
            "process_rss_bytes": self.rss(),
            "jobs": rows,
        }

    def emit(self, event="heartbeat"):
        # One writer; atomic latest snapshot for readers, plus history.
        # Failure to write monitoring data does not retry or disrupt transfers.
        data = self.snapshot(sample=event != "state_change")
        data["event"] = event
        try:
            encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
            with (self.path / "history.jsonl").open("a", encoding="utf-8") as f:
                f.write(encoded + "\n")
            tmp = self.path / "latest.json.tmp"
            tmp.write_text(encoded + "\n", encoding="utf-8")
            os.replace(tmp, self.path / "latest.json")
            self.last_error = None
        except OSError as error:
            self.last_error = type(error).__name__
        return data

    async def run(self):
        self.emit("monitor_start")
        while not self.stopped.is_set():
            try:
                await asyncio.wait_for(self.stopped.wait(), self.interval)
            except asyncio.TimeoutError:
                self.emit()
        self.emit("monitor_stop")

    def stop(self):
        self.stopped.set()


if __name__ == "__main__":
    import sys
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python hana_gateway_telemetry.py <run-directory>")
    print(json.dumps(json.loads((Path(sys.argv[1]) / "latest.json").read_text(encoding="utf-8")),
                     indent=2, ensure_ascii=False))
