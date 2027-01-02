"""Real disposable PostgreSQL -> HTTP -> worker -> synthetic bridge E2E.
Run only after G1/G2/G3 on CI's disposable hana_gateway_test database.
"""
import asyncio
import json
import os
import secrets
import tempfile
import time
from pathlib import Path
from uuid import UUID
import aiohttp
from aiohttp import web
import psycopg
from psycopg.conninfo import make_conninfo
from worker_api import create_app, CredentialFile, token_digest
from remote_coordinator import RemoteCoordinator
from orchestrator import PostgresCoordinator, Worker, Progress
from bridge_adapter import BridgeAdapter
from test_bridge_adapter import SyntheticTransport, SOURCE, DEST, PART, DATA

DB=os.environ.get("PGDATABASE")
if DB!="hana_gateway_test":
    raise SystemExit("Refusing non-disposable database")
DSN=make_conninfo(dbname=DB,host=os.environ["PGHOST"],port=os.environ["PGPORT"],
                  user=os.environ["PGUSER"],password=os.environ["PGPASSWORD"])
SERVICE=make_conninfo(DSN,options="-c role=hana_gateway_worker_api")


def seed():
    with psycopg.connect(DSN) as conn:
        c=conn.cursor()
        assert c.execute("select current_database()").fetchone()[0]==DB
        c.execute("insert into hana_gateway.universes(code,name) values('zz-g3','Synthetic G3')")
        provider=c.execute("insert into hana_gateway.providers(code,name,state) values('zz-g3-p','Synthetic','active') returning id").fetchone()[0]
        src=c.execute("""insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,provider_id)
            values('zz-g3-s','Synthetic','source','active',%s,%s) returning id""",(SOURCE,provider)).fetchone()[0]
        dst=c.execute("""insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,volume_no,accepts_ingest,publisher_verified_at)
            values('zz-g3-d','Synthetic','distribution','active',%s,'zz-g3','br','pt-BR',1,true,now()) returning id""",(DEST,)).fetchone()[0]
        c.execute("""insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code,state,evidence_reference,valid_from,valid_until)
         values(%s,%s,'zz-g3','BR','approved','synthetic',now()-interval '1 day',now()+interval '1 day')""",(src,provider))
        ids=[]
        for message,route,priority in [(1,"relay",3),(2,"direct",2),(3,"direct",1),(4,"direct",0)]:
            item=c.execute("""insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
                values(%s,%s,gen_random_uuid(),%s,'permitted') returning id""",(src,message,len(DATA))).fetchone()[0]
            c.execute("""insert into hana_gateway.item_rights(item_id,universe_code,territory_code,state,evidence_reference,valid_from,valid_until)
             values(%s,'zz-g3','BR','approved','synthetic',now()-interval '1 day',now()+interval '1 day')""",(item,))
            ids.append(c.execute("select hana_gateway.enqueue_transfer(%s,'zz-g3','br','pt-BR',%s,%s,%s)",
                                 (item,route,PART*5 if route=="relay" else 0,priority)).fetchone()[0])
        wids=[]
        for code in ("zz-g3-worker1","zz-g3-worker2"):
            wids.append(c.execute("""insert into hana_gateway.transfer_workers(code,state,allow_relay,max_jobs,buffer_budget_bytes)
                 values(%s,'active',true,2,1000) returning id""",(code,)).fetchone()[0])
        c.execute("""insert into hana_gateway.worker_channel_grants(worker_id,channel_id,channel_kind,enabled)
         values(%s,%s,'source',true),(%s,%s,'distribution',true),(%s,%s,'source',true)""",
                  (wids[0],src,wids[0],dst,wids[1],src))
    return wids,ids,dst


def enabled(worker,dst,value):
    with psycopg.connect(DSN) as conn:
        conn.execute("update hana_gateway.worker_channel_grants set enabled=%s where worker_id=%s and channel_id=%s",(value,worker,dst))


def check(j,state,sha=None):
    with psycopg.connect(DSN) as c:
        row=c.execute("select state,verified_sha256 from hana_gateway.transfer_jobs where id=%s",(j,)).fetchone()
        assert row[0]==state,(j,row)
        if sha:
            assert row[1]==sha,row


async def main():
    with psycopg.connect(SERVICE) as conn:
        assert conn.execute("select current_user").fetchone()[0]=="hana_gateway_worker_api"
        assert not conn.execute("select rolbypassrls from pg_roles where rolname=current_user").fetchone()[0]
        assert not conn.execute("select has_table_privilege(current_user,'hana_gateway.worker_channel_grants','UPDATE')").fetchone()[0]
        assert not conn.execute("select has_function_privilege(current_user,'hana_gateway.reconcile_transfer(uuid,text,text,bigint,bigint,text)','EXECUTE')").fetchone()[0]
    wids,ids,dst=seed()
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"credentials.json"
        tokens=[secrets.token_urlsafe(32) for _ in wids]
        path.write_text(json.dumps({token_digest(t):{"worker_id":str(w),"expires_at":int(time.time())+3600}
                                  for w,t in zip(wids,tokens)}))
        runner=web.AppRunner(create_app(CredentialFile(path),lambda w:PostgresCoordinator(SERVICE,w)),access_log=None)
        await runner.setup()
        await web.TCPSite(runner,"127.0.0.1",0).start()
        try:
            async with aiohttp.ClientSession() as session:
                base="http://127.0.0.1:"+str(runner.addresses[0][1])
                co,other=[RemoteCoordinator(base,t,session,local_test=True) for t in tokens]
                assert await co.touch() and await other.touch()
                assert await other.claim() is None, "worker missing destination grant claimed"
                t=SyntheticTransport(); adapter=BridgeAdapter(t,{SOURCE},{DEST},part_size=PART)
                worker=Worker(co,adapter)
                import hashlib
                for job_id,route in zip(ids[:2],["relay","direct"]):
                    job=await co.claim()
                    assert job.job_id==job_id and job.route==route
                    assert not await other.progress(job,Progress()), "cross-worker lease accepted"
                    await worker.run_job(job)
                    check(job_id,"published",hashlib.sha256(DATA).hexdigest() if route=="relay" else None)
                assert t.sends==2 and t.downloads==2
                # Revocation after durable publish transition: final send gate must refuse.
                job=await co.claim()
                assert job.job_id==ids[2]
                assert await co.progress(job,Progress())
                assert await co.begin(job)
                enabled(wids[0],dst,False)
                assert not await co.authorize(job)
                assert await co.fail(job,"FINAL_AUTHORIZATION_LOST",0)=="reconcile_required"
                check(ids[2],"reconcile_required")
                enabled(wids[0],dst,True)
                assert await co.claim() is None, "quarantined destination still admits new work"
                check(ids[3],"queued")

                # G4: resolve the revoked job, then simulate loss of the worker
                # before sending and again after sending but before recording.
                with psycopg.connect(DSN) as db:
                    assert db.execute("select hana_gateway.reconcile_transfer(%s,'cancelled','synthetic grant revoked')",
                                      (ids[2],)).fetchone()[0] == "cancelled"
                stale = await co.claim()
                assert stale.job_id == ids[3] and await co.progress(stale, Progress())

                def expire():
                    with psycopg.connect(DSN) as db:
                        db.execute("update hana_gateway.transfer_jobs set lease_until=now()-interval '1 second' where id=%s",
                                   (ids[3],))
                        assert db.execute("select hana_gateway.reap_transfers()").fetchone()[0] == 1

                expire()
                check(ids[3], "retry_wait")
                with psycopg.connect(DSN) as db:
                    db.execute("update hana_gateway.transfer_jobs set available_at=now() where id=%s", (ids[3],))
                restarted = RemoteCoordinator(base, tokens[0], session, local_test=True)
                assert await restarted.touch()
                retry = await restarted.claim()
                assert retry.job_id == stale.job_id and retry.token != stale.token
                assert not await co.progress(stale, Progress())
                assert await restarted.progress(retry, Progress())
                await adapter.assert_permitted(retry)
                assert await restarted.begin(retry) and await restarted.authorize(retry)
                message = await adapter.publish(retry)
                await adapter.release(retry)
                expire()
                check(ids[3], "reconcile_required")
                assert not await restarted.record(retry, message)
                assert await co.claim() is None
                document, observed = t.posted[message]
                assert document == 111 and observed == DATA
                with psycopg.connect(DSN) as db:
                    result = db.execute("select hana_gateway.reconcile_transfer(%s,'confirmed','synthetic destination checked',%s,%s)",
                                        (ids[3], message, len(observed))).fetchone()[0]
                    assert result == "published"
                check(ids[3], "published")
                assert await restarted.claim() is None and t.sends == 3
                print("G4 recovery passed: fresh lease, stale worker rejected, lost ACK quarantined, one send reconciled.")
        finally:
            await runner.cleanup()
    print("G3 E2E passed: real scoped PostgreSQL, HTTP worker scopes, direct + relay, verified hash, grant revocation, quarantine; zero Telegram calls.")


if __name__=="__main__":
    asyncio.run(main())
