import asyncio
import hashlib
import unittest
from uuid import uuid4
from orchestrator import Job, TransferError, Worker
from bridge_adapter import BridgeAdapter, Media
from test_orchestrator import FakeCoordinator

SOURCE="-100900000000001"
DEST="-100900000000002"
PART=16
DATA=bytes(range(100))


def make_job(route="relay",size=len(DATA),source=SOURCE,dest=DEST):
    return Job(uuid4(),uuid4(),route,source,1,dest,size,0 if route=="direct" else PART*5,uuid4(),1)


class SyntheticTransport:
    def __init__(self, data=DATA):
        self.data=data; self.parts={}; self.posted={}; self.max_inflight=0; self.inflight=0
        self.sends=0; self.downloads=0; self.protected=False; self.corrupt=False; self.flood=False
        self.ambiguous=False
    async def inspect(self,j):
        if self.protected:
            raise TransferError("PLATFORM_BLOCKED")
        return Media(111,len(self.data),"source","dest",self.data)
    async def chunks(self,message):
        self.downloads+=1
        for n in range(0,len(message),PART):
            yield message[n:n+PART]
    async def save_part(self,fid,index,total,big,data):
        self.inflight+=1
        self.max_inflight=max(self.max_inflight,self.inflight)
        try:
            await asyncio.sleep(0.001)
            if self.flood: raise TransferError("FLOOD_WAIT",41)
            self.parts[fid,index]=data
        finally:
            self.inflight-=1
    async def forward(self,j,m):
        self.sends+=1
        self.posted[self.sends]=(m.document_id,m.message)
        if self.ambiguous: raise TimeoutError()
        return self.sends
    async def send_uploaded(self,j,m,u):
        self.sends+=1
        data=b"".join(self.parts[u.file_id,i] for i in range(u.parts))
        assert hashlib.sha256(data).hexdigest()==u.sha256
        self.posted[self.sends]=(222,data)
        if self.ambiguous: raise TimeoutError()
        return self.sends
    async def read_destination(self,j,m,message_id):
        doc,data=self.posted[message_id]
        if self.corrupt: data=bytes([data[0]^1])+data[1:]
        return Media(doc,len(data),"dest","dest",data)


class BridgeTests(unittest.IsolatedAsyncioTestCase):
    async def execute(self,t,j):
        a=BridgeAdapter(t,{SOURCE},{DEST},part_size=PART)
        co=FakeCoordinator()
        await Worker(co,a).run_job(j)
        self.assertFalse(a.attempts)
        return co.events

    async def test_relay_stages_bounded_parts_and_verifies_destination_hash(self):
        t=SyntheticTransport(); j=make_job()
        e=await self.execute(t,j)
        self.assertEqual(e[-1][0],"confirm")
        self.assertEqual(t.sends,1)
        self.assertEqual(t.downloads,2)
        self.assertLessEqual(t.max_inflight,3)
        p=[x[2] for x in e if x[0]=="progress"]
        self.assertEqual(p[-1].downloaded,len(DATA))
        self.assertEqual(p[-1].uploaded,len(DATA))
        self.assertLessEqual(max(x.buffer_peak for x in p),j.reservation_bytes)

    async def test_direct_no_download(self):
        t=SyntheticTransport()
        e=await self.execute(t,make_job("direct"))
        self.assertEqual(e[-1][0],"confirm")
        self.assertEqual(t.downloads,0); self.assertEqual(t.sends,1)

    async def test_protected_no_fallback(self):
        t=SyntheticTransport(); t.protected=True
        e=await self.execute(t,make_job())
        self.assertEqual(e[-1][2],"PLATFORM_BLOCKED")
        self.assertEqual(t.downloads,0); self.assertEqual(t.sends,0)

    async def test_not_allowlisted(self):
        t=SyntheticTransport()
        e=await self.execute(t,make_job(source="-100900000000003"))
        self.assertEqual(e[-1][2],"PERMISSION_DENIED")
        self.assertEqual(t.downloads,0); self.assertEqual(t.sends,0)

    async def test_corrupted_destination_is_not_confirmed(self):
        t=SyntheticTransport(); t.corrupt=True
        e=await self.execute(t,make_job())
        self.assertEqual(e[-1][2],"INTEGRITY_FAILED")
        self.assertNotIn("confirm",[x[0] for x in e])

    async def test_flood_wait_no_publish(self):
        t=SyntheticTransport(); t.flood=True
        e=await self.execute(t,make_job())
        self.assertEqual(e[-1][2:4],("FLOOD_WAIT",41))
        self.assertEqual(t.sends,0); self.assertEqual(t.inflight,0)

    async def test_ambiguous_publication_never_repeats(self):
        t=SyntheticTransport(); t.ambiguous=True
        e=await self.execute(t,make_job())
        self.assertEqual(t.sends,1)
        self.assertNotIn("confirm",[x[0] for x in e])
        self.assertEqual(e[-1][0],"fail")

    async def test_concurrency_2_5_10_independent_attempts_under_shared_budget(self):
        for n in (2,5,10):
            with self.subTest(concurrency=n):
                jobs=[make_job() for _ in range(n)]
                t=SyntheticTransport()
                co=FakeCoordinator(jobs)
                a=BridgeAdapter(t,{SOURCE},{DEST},part_size=PART)
                budget=PART*5*n
                w=Worker(co,a,max_jobs=n,buffer_budget=budget)
                self.assertEqual(await w.tick(),n)
                self.assertEqual(sum(j.reservation_bytes for j in w.tasks.values()),budget)
                await asyncio.gather(*w.tasks)
                self.assertEqual(t.sends,n)
                self.assertEqual(sum(x[0]=="confirm" for x in co.events),n)
                self.assertFalse(a.attempts)
                self.assertLessEqual(t.max_inflight,3*n)
                await w.stop()
