"""PostgreSQL multi-connection test; run ONLY against hana_gateway_test disposable DB."""
import concurrent.futures
import subprocess
import os


def query(sql):
    result = subprocess.run(["psql", "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", sql],
                            check=True, text=True, capture_output=True)
    return result.stdout.strip()


if os.environ.get("PGDATABASE") != "hana_gateway_test" or query("select current_database()") != "hana_gateway_test":
    raise SystemExit("Refusing non-disposable database")
query("""
insert into hana_gateway.providers(code,name,state) values('zz-claim-p','Synthetic','active');
insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,provider_id)
select 'zz-claim-s','Synthetic','source','active','-100990000000011',id from hana_gateway.providers where code='zz-claim-p';
insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,volume_no,accepts_ingest,publisher_verified_at)
values('zz-claim-d','Synthetic','distribution','active','-100990000000012','webnovelas','br','pt-BR',1,true,now());
insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code,state,evidence_reference,valid_from,valid_until)
select id,provider_id,'webnovelas','BR','approved','synthetic',now()-interval '1 day',now()+interval '1 day'
from hana_gateway.channels where code='zz-claim-s';
insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
select id,g,gen_random_uuid(),100,'permitted' from hana_gateway.channels cross join generate_series(1,12) g where code='zz-claim-s';
insert into hana_gateway.item_rights(item_id,universe_code,territory_code,state,evidence_reference,valid_from,valid_until)
select id,'webnovelas','BR','approved','synthetic',now()-interval '1 day',now()+interval '1 day'
from hana_gateway.source_items;
select hana_gateway.enqueue_transfer(id,'webnovelas','br','pt-BR','relay',50) from hana_gateway.source_items;
insert into hana_gateway.transfer_workers(code,state,allow_relay,max_jobs,buffer_budget_bytes,heartbeat_at)
select 'zz-claim-w-'||g,'active',true,10,100,now() from generate_series(1,5) g;
""")
workers = query("select id from hana_gateway.transfer_workers where code like 'zz-claim-w-%' order by code").splitlines()


def claim(worker):
    return query(f"select job_id from hana_gateway.claim_transfer('{worker}'::uuid)")


# 20 calls across five workers: 2 simultaneous reservations per worker at most.
with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
    claimed = [x for x in pool.map(claim, workers * 4) if x]
assert len(claimed) == 10, claimed
assert len(set(claimed)) == 10, claimed
assert query("""select count(*) from (
 select worker_id from hana_gateway.transfer_jobs where state='leased'
 group by worker_id having sum(reservation_bytes)>100 or count(*)>2
 ) x""") == "0"
assert query("select count(*) from hana_gateway.transfer_jobs where state='queued'") == "2"
print("Concurrent claims: 10 unique jobs, 5 workers, 2 effective slots per worker, no buffer oversubscription.")
