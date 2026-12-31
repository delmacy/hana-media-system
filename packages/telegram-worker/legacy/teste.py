from ponte import *
import psutil, tempfile
async def test(n,fail=False):
    p={}
    hashes=[]
    got={}
    async def source():
        for i in range(0,n,PART):
            await asyncio.sleep(.008)
            b=bytes([(i//PART)%256])*min(PART,n-i)
            hashes.append(hashlib.sha256(b).digest())
            yield b
    async def sink(req):
        await asyncio.sleep(.065)
        if fail and req.file_part==2:return False
        assert isinstance(req,F.upload.SaveBigFilePartRequest if n>10485760 else F.upload.SaveFilePartRequest)
        got[req.file_part]=hashlib.sha256(req.bytes).digest()
        return True
    try: f=await stream(sink,source(),n,'amostra.mp4',p)
    except Stop:
        if fail:return
        raise
    assert not fail and p['peak']<=6*PART and hashes==[got[k] for k in sorted(got)] and p['first_ack']<n
    attr=T.DocumentAttributeVideo(58,720,1280,supports_streaming=True)
    media=T.InputMediaUploadedDocument(f,'video/mp4',[attr,T.DocumentAttributeFilename('amostra.mp4')])
    assert bytes(utils.get_input_media(media))
    print(n,p,round(n/1048576/(time.monotonic()-p['start']),2),'MiB/s mock')
async def main():
    proc=psutil.Process()
    initial=proc.memory_info().rss
    peak=[initial]
    async def monitor():
        while True:
            peak[0]=max(peak[0],proc.memory_info().rss)
            await asyncio.sleep(.005)
    task=asyncio.create_task(monitor())
    await test(9600000)
    await test(19000001)
    await test(22000000,True)
    task.cancel()
    print('RSS initial/peak MiB',initial/2**20,peak[0]/2**20)
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'test.db'
        db=db_open(path)
        sql='INSERT INTO jobs(peer,mid,slug,ep,title,caption) VALUES(?,?,?,?,?,?)'
        db.execute(sql,parse('https://t.me/c/1234567890/42 | Obra A | 1'))
        for l in ['42 | Obra B','43 | Obra A']:
            try:db.execute(sql,parse('https://t.me/c/1234567890/'+l))
            except sqlite3.IntegrityError:continue
            raise AssertionError
        db.execute("UPDATE jobs SET status='publicando'")
        db.close()
        db=db_open(path)
        assert db.execute('SELECT status FROM jobs').fetchone()[0]=='revisar'
        db.close()
    print('OK SQLite, interrupted jobs, failed part, hashes. Offline mock only.')
asyncio.run(main())
