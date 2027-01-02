import json
import unittest
from unittest.mock import patch

from bridge_adapter import BridgeAdapter
from orchestrator import Worker
from run_bridge_worker import log_transfer_metrics
from test_bridge_adapter import DATA, DEST, PART, SOURCE, SyntheticTransport, make_job
from test_orchestrator import FakeCoordinator


class TransferTelemetryTests(unittest.IsolatedAsyncioTestCase):
    async def run_transfer(self, *, corrupt=False):
        transport = SyntheticTransport()
        transport.corrupt = corrupt
        coordinator = FakeCoordinator()
        job = make_job()
        adapter = BridgeAdapter(transport, {SOURCE}, {DEST}, part_size=PART,
                                telemetry=log_transfer_metrics)
        with patch("run_bridge_worker.process_peak_rss_bytes", return_value=4096):
            with self.assertLogs("hana.bridge", "INFO") as logs:
                await Worker(coordinator, adapter).run_job(job)
        self.assertFalse(adapter.attempts)
        self.assertEqual(len(logs.records), 1)
        message = logs.records[0].getMessage()
        for identifier in (str(job.job_id), str(job.token), str(job.marker), SOURCE, DEST):
            self.assertNotIn(identifier, message)
        return json.loads(message.removeprefix("transfer_metrics ")), coordinator.events

    async def test_relay_reports_first_ack_before_end_and_verification_bandwidth(self):
        data, events = await self.run_transfer()
        self.assertEqual(events[-1][0], "confirm")
        self.assertEqual(data["downloaded"], len(DATA))
        self.assertEqual(data["acknowledged"], len(DATA))
        self.assertLess(data["first_ack_downloaded"], len(DATA))
        self.assertLessEqual(data["first_ack_seconds"], data["staging_seconds"])
        self.assertLessEqual(data["payload_peak"], 3 * PART)
        self.assertEqual(data["verification_bytes"], len(DATA))
        self.assertGreater(data["verification_Bps"], 0)
        self.assertEqual(data["process_peak_rss_bytes"], 4096)
        self.assertTrue(data["integrity_verified"])

    async def test_integrity_failure_reports_verification_traffic(self):
        data, events = await self.run_transfer(corrupt=True)
        self.assertEqual(events[-1][2], "INTEGRITY_FAILED")
        self.assertEqual(data["verification_bytes"], len(DATA))
        self.assertFalse(data["integrity_verified"])
