import asyncio
import json
import secrets
import tempfile
import time
import unittest
from pathlib import Path
from uuid import uuid4
import aiohttp
from aiohttp import web
from worker_api import create_app, CredentialFile, token_digest
from remote_coordinator import RemoteCoordinator
from orchestrator import Worker, Progress
from test_bridge_adapter import SyntheticTransport, make_job, SOURCE, DEST, PART
from bridge_adapter import BridgeAdapter


class State:
    def __init__(self,job,worker):
        self.job,self.worker=job,worker
        self.claimed=False
        self.events=[]
    def coordinator(self,wid):
        state=self
        class C:
            async def touch(self): return True
            async def claim(self):
                if wid!=state.worker or state.claimed: return None
                state.claimed=True
                return state.job
            def authorized(self,j):
                return wid==state.worker and j.job_id==state.job.job_id and j.token==state.job.token
            async def progress(self,j,p):
                if not self.authorized(j): return False
                state.events.append("progress"); return True
            async def begin(self,j):
                if not self.authorized(j): return False
                state.events.append("begin"); return True
            async def authorize(self,j):
                return self.authorized(j)
            async def record(self,j,m):
                if not self.authorized(j): return False
                state.events.append("record"); return True
            async def confirm(self,j,p):
                if not self.authorized(j): return False
                state.events.append("confirm"); return True
            async def fail(self,j,code,wait):
                return "retry_wait" if self.authorized(j) else None
        return C()


class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.path=Path(self.temp.name)/"credentials.json"
        self.worker,self.other=uuid4(),uuid4()
        self.token,self.token2=secrets.token_urlsafe(32),secrets.token_urlsafe(32)
        self.records={token_digest(self.token):{"worker_id":str(self.worker),"expires_at":int(time.time())+60},
                      token_digest(self.token2):{"worker_id":str(self.other),"expires_at":int(time.time())+60}}
        self.path.write_text(json.dumps(self.records))
        self.state=State(make_job(),self.worker)
        self.runner=web.AppRunner(create_app(CredentialFile(self.path),self.state.coordinator),access_log=None)
        await self.runner.setup()
        self.site=web.TCPSite(self.runner,"127.0.0.1",0)
        await self.site.start()
        self.base="http://127.0.0.1:"+str(self.runner.addresses[0][1])
        self.session=aiohttp.ClientSession()
        self.co=RemoteCoordinator(self.base,self.token,self.session,local_test=True)
    async def asyncTearDown(self):
        await self.session.close()
        await self.runner.cleanup()
        self.temp.cleanup()
    async def post(self,op,body,token=None):
        async with self.session.post(self.base+"/v1/worker/"+op,json=body,
               headers={"Authorization":"Bearer "+(token or self.token)}) as res:
            return res.status,await res.json()
    async def test_http_bridge_e2e(self):
        j=await self.co.claim()
        t=SyntheticTransport()
        await Worker(self.co,BridgeAdapter(t,{SOURCE},{DEST},part_size=PART)).run_job(j)
        self.assertEqual(self.state.events[-3:],["begin","record","confirm"])
        self.assertEqual(t.sends,1)
    async def test_wrong_worker_cannot_progress_or_publish_with_stolen_lease(self):
        j=await self.co.claim()
        outsider=RemoteCoordinator(self.base,self.token2,self.session,local_test=True)
        self.assertFalse(await outsider.progress(j,Progress()))
        self.assertFalse(await outsider.begin(j))
        self.assertIsNone(await outsider.claim())
        self.assertEqual(self.state.events,[])
    async def test_token_invalid_expired_or_revoked(self):
        self.assertEqual((await self.post("touch",{},secrets.token_urlsafe(32)))[0],401)
        self.records[token_digest(self.token)]["expires_at"]=int(time.time())-1
        self.path.write_text(json.dumps(self.records))
        self.assertEqual((await self.post("touch",{}))[0],401)
        self.path.write_text("{}")
        self.assertEqual((await self.post("touch",{},self.token2))[0],401)
    async def test_spoof_and_operator_calls_rejected(self):
        self.assertEqual((await self.post("claim",{"worker_id":str(self.worker)}))[0],400)
        self.assertEqual((await self.post("reconcile",{}))[0],404)
        self.assertEqual((await self.post("progress",{"job_id":str(uuid4()),"lease_token":str(uuid4()),
                          "downloaded":True,"uploaded":0,"buffer_peak":0}))[0],400)
        self.assertEqual((await self.post("touch",{"extra":"x"*9000}))[0],413)
    async def test_tls_is_default_and_query_credentials_rejected(self):
        with self.assertRaises(ValueError): RemoteCoordinator(self.base,self.token,self.session)
        with self.assertRaises(ValueError): RemoteCoordinator("https://example.invalid?x=1",self.token,self.session)
