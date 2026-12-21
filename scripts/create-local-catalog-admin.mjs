import { randomBytes,randomUUID,createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
if(process.env.NODE_ENV==='production'||process.env.HANA_LOCAL_ADMIN_BOOTSTRAP!=='1')throw Error('Use HANA_LOCAL_ADMIN_BOOTSTRAP=1 only with local development databases.');
if(!process.env.DATABASE_URL)throw Error('Load the local database environment before provisioning.');
if(!['127.0.0.1','localhost','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname))throw Error('The local bootstrap requires a loopback database host.');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
try{
  await mkdir('.local',{recursive:true});
  let account;try{account=(await readFile('.local/catalog-admin-account','utf8')).trim();}catch{account=randomUUID();}
  if(!/^[a-f0-9-]{36}$/.test(account))throw Error('Invalid local account reference');
  const token=randomBytes(32).toString('base64url');
  await pool.query('INSERT INTO identity.accounts(id,status) VALUES($1,\'active\') ON CONFLICT(id) DO NOTHING',[account]);
  await pool.query('INSERT INTO identity.catalog_editor(account_id) VALUES($1) ON CONFLICT DO NOTHING',[account]);
  await pool.query("INSERT INTO identity.sessions(account_id,token_digest,expires_at,session_kind) VALUES($1,$2,now()+interval '8 hours','admin')",[account,createHash('sha256').update(token).digest()]);
  await writeFile('.local/catalog-admin-account',account,{mode:0o600});
  await writeFile('.local/catalog-admin-access.txt',token+'\n',{mode:0o600});
  console.log('Código de sessão administrativa salvo em .local/catalog-admin-access.txt; validade de 8 horas.');
}finally{await pool.end();}
