import asyncio, secrets, hashlib, time, re, sys, sqlite3, unicodedata, getpass, os, webbrowser
from pathlib import Path
from contextlib import asynccontextmanager
import aiohttp, win32crypt
from aiohttp import web
from telethon import TelegramClient, types as T, functions as F, utils, errors
from telethon.sessions import StringSession

ROOT=Path(__file__).resolve().parent
SESSION=ROOT/'conta.dpapi'
DEST=int(os.environ.get('HANA_DEST_CHAT_ID','0'))
BASE='http://127.0.0.1:17845'
CAT=os.environ.get('HANA_CATALOG_ENDPOINT','')
PART=524288
TOKEN=secrets.token_urlsafe()
live={}
class Stop(Exception): pass

def require_legacy_test():
    if os.environ.get('HANA_LEGACY_TEST_ONLY')!='1' or DEST>=-1000000000000 or not CAT.startswith('https://'):
        raise Stop('Configure HANA_LEGACY_TEST_ONLY=1, HANA_DEST_CHAT_ID e HANA_CATALOG_ENDPOINT para testes privados autorizados.')

async def login():
    require_legacy_test()
    api=int(input('API ID (my.telegram.org) > '))
    key=getpass.getpass('API hash (oculto) > ').strip()
    c=TelegramClient(StringSession(),api,key)
    await c.start(phone=lambda:input('Telefone com DDI > '),code_callback=lambda:getpass.getpass('Codigo do Telegram > '))
    try:
        dest=await channel(c,DEST)
        check_dest(dest)
        print('Destino confirmado:',dest.title,DEST)
        buf=f'{api}\n{key}\n{c.session.save()}'.encode()
        tmp=SESSION.with_suffix('.tmp')
        tmp.write_bytes(win32crypt.CryptProtectData(buf,'HANA',None,None,None,1))
        tmp.replace(SESSION)
    finally: await c.disconnect()

async def channel(c,peer):
    if isinstance(peer,str): return await c.get_entity(peer)
    async for d in c.iter_dialogs():
        if d.id==peer:return d.entity
    raise Stop('Canal não encontrado nos diálogos da conta.')
def check_dest(d):
    if not isinstance(d,T.Channel) or not d.creator or getattr(d,'username',None) or getattr(d,'noforwards',False):
        raise Stop('Ponte legada limitada a canais privados próprios, sem proteção, para homologação.')

def parse(line,desc=''):
    fields=[s.strip() for s in line.split('|')]
    if len(fields) not in (2,3):raise Stop('Use link | título | episódio por linha.')
    url,title=fields[:2]
    m=re.fullmatch(r'https://t\.me/(c/[1-9]\d{3,12}|[a-zA-Z][\w]{3,31})/([1-9]\d{0,9})(?:\?single)?',url,re.ASCII)
    if not m or not re.fullmatch('[1-9][0-9]{0,3}',fields[2] if len(fields)==3 else '1'):raise Stop('Confira o link de mensagem e o episódio (1 a 9999).')
    ep=int(fields[2]) if len(fields)==3 else 1
    slug=re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFKD',title).encode('ascii','ignore').decode().lower())[:48].strip('-')
    if not slug or len(title)>120:raise Stop('Título inválido ou maior que 120 caracteres.')
    caption=f'#hana {slug} {ep}\n{title}\n{desc.strip()}'.strip()
    if len(caption.encode('utf-16-le'))>2048:raise Stop('Legenda longa demais para o Telegram.')
    return (m[1].lower(),int(m[2]),slug,ep,title,caption)

async def catalog():
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=18)) as s:
        async with s.get(CAT,allow_redirects=False) as r:
            if r.status!=200:raise Stop('Catálogo indisponível.')
            return {(x['slug'],int(x['number'])) for x in await r.json()}

async def stream(c,source,size,name,p):
    if not 0<size<=2000*1024**2:raise Stop('Faixa suportada até 2000 MiB.')
    total=(size+PART-1)//PART
    big=size>10*1024**2
    fid=secrets.randbits(63)
    md5=None if big else hashlib.md5(usedforsecurity=False)
    p.update(size=size,down=0,up=0,peak=0,start=time.monotonic())
    async def save(i,b):
        req=F.upload.SaveBigFilePartRequest(fid,i,total,b) if big else F.upload.SaveFilePartRequest(fid,i,b)
        if not await asyncio.wait_for(c(req),90):raise Stop('Bloco recusado.')
        p['up']+=len(b)
        p.setdefault('first_ack',p['down'])
    tasks=set()
    i=0
    try:
        async for b in source:
            if i>=total or len(b)!=min(PART,size-i*PART):raise Stop('Bloco incompleto ou excedente.')
            p['down']+=len(b)
            p['peak']=max(p['peak'],p['down']-p['up'])
            if md5:md5.update(b)
            tasks.add(asyncio.create_task(save(i,b)))
            i+=1
            if len(tasks)>=6:
                done,_=await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
                for t in done:t.result()
                tasks-=done
        await asyncio.gather(*tasks)
        if i!=total or p['up']!=size:raise Stop('Transferência incompleta.')
        return T.InputFileBig(fid,total,name) if big else T.InputFile(fid,total,name,md5.hexdigest())
    finally:
        for t in tasks:t.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)
        if hasattr(source,'close'): await source.close()

def db_open(path):
    db=sqlite3.connect(path,isolation_level=None)
    db.row_factory=sqlite3.Row
    db.executescript("""CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,peer TEXT,mid INTEGER,slug TEXT,ep INTEGER,title TEXT,caption TEXT,status TEXT DEFAULT 'fila',note TEXT DEFAULT '',link TEXT DEFAULT '',doc TEXT UNIQUE,UNIQUE(peer,mid),UNIQUE(slug,ep));
    UPDATE jobs SET status='revisar',note='Confira o canal antes de repetir.' WHERE status='publicando';
    UPDATE jobs SET status='erro',note='Interrompido antes de publicar.' WHERE status='enviando';""")
    return db

def mark(i,status,note='',link=''):
    db.execute('UPDATE jobs SET status=?,note=?,link=? WHERE id=?',(status,note,link,i))

async def process(j):
    require_legacy_test()
    i=j['id']
    if (j['slug'],j['ep']) in await catalog():raise Stop('Obra e episódio já presentes no HANA.')
    a,h,s=win32crypt.CryptUnprotectData(SESSION.read_bytes(),None,None,None,1)[1].decode().splitlines()
    c=TelegramClient(StringSession(s),int(a),h,receive_updates=False,flood_sleep_threshold=0)
    try:
        await c.connect()
        if not await c.is_user_authorized():raise Stop('Reconecte a conta.')
        dest=await channel(c,DEST)
        check_dest(dest)
        peer=j['peer']
        src=await channel(c,-1000000000000-int(peer[2:]) if peer.startswith('c/') else peer)
        if not isinstance(src,T.Channel) or not src.creator or getattr(src,'username',None) or utils.get_peer_id(src)==DEST or getattr(src,'noforwards',False):raise Stop('Origem protegida ou inválida.')
        msg=await c.get_messages(src,ids=j['mid'])
        if not msg or msg.noforwards or not msg.video or msg.video.mime_type!='video/mp4' or getattr(msg.media,'ttl_seconds',None):raise Stop('Mensagem protegida, indisponível ou sem MP4.')
        doc=msg.video
        db.execute('UPDATE jobs SET doc=? WHERE id=?',(str(doc.id),i))
        attr=next(x for x in doc.attributes if isinstance(x,T.DocumentAttributeVideo))
        name=f"{j['slug']}-{j['ep']}.mp4"
        f=await stream(c,c.iter_download(msg,request_size=PART,chunk_size=PART),doc.size,name,live)
        cover=getattr(msg.media,'video_cover',None)
        thumb=None
        if doc.thumbs:
            b=await c.download_media(msg,file=bytes,thumb=-1)
            if b and len(b)<200000 and b.startswith(b'\xff\xd8'):
                from PIL import Image
                import io
                im=Image.open(io.BytesIO(b))
                im.thumbnail((320,320))
                out=io.BytesIO()
                im.convert('RGB').save(out,'JPEG',quality=85)
                thumb=await c.upload_file(out.getvalue(),file_name='thumb.jpg')
        media=T.InputMediaUploadedDocument(f,'video/mp4',[attr,T.DocumentAttributeFilename(name)],thumb=thumb,video_cover=utils.get_input_photo(cover) if isinstance(cover,T.Photo) else None)
        if (j['slug'],j['ep']) in await catalog():raise Stop('Já apareceu no catálogo durante a transferência.')
        mark(i,'publicando')
        sent=await c.send_file(dest,media,caption=j['caption'],parse_mode=None,silent=True)
        mark(i,'publicado','',f'https://t.me/c/{-DEST-1000000000000}/{sent.id}')
    finally:await c.disconnect()

async def worker(app):
    while True:
        await asyncio.sleep(1)
        if not app['state']['run'] or not SESSION.exists():continue
        j=db.execute("SELECT * FROM jobs WHERE status='fila' ORDER BY id LIMIT 1").fetchone()
        if not j:
            app['state']['run']=False
            continue
        i=j['id']
        mark(i,'enviando')
        live.update(id=i)
        try:
            async with asyncio.timeout(4*3600):await process(j)
        except Exception as e:
            st=db.execute('SELECT status FROM jobs WHERE id=?',(i,)).fetchone()[0]
            app['state']['run']=False
            reason=str(e) if isinstance(e,Stop) else type(e).__name__
            if isinstance(e,sqlite3.IntegrityError):reason='Vídeo já cadastrado.'
            if isinstance(e,errors.FloodWaitError):reason=f'Aguarde {e.seconds} segundos.'
            if st!='publicado':mark(i,'revisar' if st=='publicando' else 'erro',reason)
        finally:live.clear()

async def api(r):
    if r.host!=BASE[7:]:raise web.HTTPForbidden()
    if r.path=='/':
        return web.Response(text=(ROOT/'index.html').read_text('utf-8').replace('TOKEN_HERE',TOKEN),content_type='text/html',headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+TOKEN+"'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy':'no-referrer'})
    if r.headers.get('X-Hana')!=TOKEN:raise web.HTTPForbidden()
    state=r.app['state']
    if r.method=='POST':
        if r.headers.get('Origin')!=BASE:raise web.HTTPForbidden()
        data=await r.json()
        op=data.get('op')
        try:
            if op=='add':
                lines=[x for x in data['lines'].splitlines() if x.strip()]
                if not 1<=len(lines)<=100:raise Stop('Adicione entre 1 e 100 linhas.')
                if len(lines)>1 and data['desc'].strip():raise Stop('Descrição individual disponível para uma linha por vez.')
                rows=[parse(l,data['desc']) for l in lines]
                db.execute('BEGIN')
                try:
                    db.executemany('INSERT INTO jobs(peer,mid,slug,ep,title,caption) VALUES(?,?,?,?,?,?)',rows)
                    db.commit()
                except Exception:
                    db.rollback()
                    raise
            elif op=='start':
                if not SESSION.exists():raise Stop('Abra Conectar Telegram.cmd primeiro.')
                if db.execute("SELECT 1 FROM jobs WHERE status='revisar'").fetchone():raise Stop('Confira as publicações incertas antes de continuar.')
                state['run']=True
            elif op=='pause':state['run']=False
            elif op=='retry':db.execute("UPDATE jobs SET status='fila',note='' WHERE id=? AND status='erro'",(data['id'],))
            elif op=='remove':db.execute("DELETE FROM jobs WHERE id=? AND status IN ('fila','erro','revisar')",(data['id'],))
            else:raise Stop('Comando inválido.')
        except (Stop,sqlite3.IntegrityError) as e:
            return web.json_response({'error':str(e) if isinstance(e,Stop) else 'Lote recusado. Link ou obra/episódio repetido.'},status=400)
    rows=[dict(x) for x in db.execute("SELECT id,peer,mid,title,ep,status,note,link FROM jobs ORDER BY (status='publicado'),id")]
    return web.json_response(dict(jobs=rows,ready=SESSION.exists(),running=state['run'],live=dict(live,elapsed=time.monotonic()-live.get('start',time.monotonic()))),headers={'Cache-Control':'no-store'})

async def lifecycle(app):
    t=asyncio.create_task(worker(app))
    yield
    t.cancel()
    await asyncio.gather(t,return_exceptions=True)
    db.close()

if __name__=='__main__':
    if '--login' in sys.argv:
        asyncio.run(login())
    else:
        import socket
        lock=socket.socket()
        lock.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        lock.bind(('127.0.0.1',17845))
        db=db_open(ROOT/'fila.sqlite')
        app=web.Application(client_max_size=64000)
        app['state']={'run':False}
        app.cleanup_ctx.append(lifecycle)
        app.router.add_get('/',api)
        app.router.add_get('/fila',api)
        app.router.add_post('/fila',api)
        web.run_app(app,sock=lock,access_log=None)
