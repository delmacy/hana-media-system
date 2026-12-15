#!/usr/bin/env python3
"""Acquire a bounded, attributed photographic fixture library from Wikimedia Commons.
No real entertainment posters/stills or artist likenesses are intentionally collected.
Source metadata is checked for a recognized free license before download.
"""
import hashlib, html, io, json, re, time, sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "media"
API = "https://commons.wikimedia.org/w/api.php"
UA = "HANA-DesignFixture/1.0 (https://github.com/delmacy/hana-media-system; bounded photo fixture acquisition)"
COUNTRIES = {
 "Coreia": [
  "incategory:\"Night in Seoul\"", "incategory:\"Cityscapes of Seoul\"",
  "Seoul street alley", "Busan coastal city", "Korean hanok village",
  "Jeju island landscape", "Seoul cafe interior", "Korea autumn landscape",
  "Korea cherry blossoms", "Seoul skyline sunset", "Korean palace architecture"
 ],
 "China": [
  "incategory:\"Streets in Shanghai at night\"", "Shanghai street rain",
  "Shanghai skyline night", "Hangzhou west lake landscape", "China ancient town street",
  "Suzhou garden architecture", "Chongqing city night", "China mountain river landscape",
  "Beijing hutong alley", "China tea garden landscape", "Shanghai cafe interior"
 ],
 "Japão": [
  "incategory:\"Streets in Tokyo at night\"", "incategory:\"Night cityscapes in Tokyo\"",
  "Tokyo alley street", "Kyoto street traditional", "Japan cherry blossom scenery",
  "Japan autumn garden", "Japan coastal town", "Tokyo skyline sunset",
  "Japan train station landscape", "Japan bamboo forest", "Kyoto garden architecture"
 ]
}
QUOTAS = {"work":10,"episode":16,"stage":4}
BOX = {"work":(800,1200),"episode":(1280,900),"stage":(1600,1100)}
LIC = re.compile(r"^(CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0)|CC0(?: 1\.0)?|Public domain)$",re.I)
EXCLUDE = re.compile(r"\b(?:map|diagram|logo|flag|screenshot|poster|cover art|movie still|film poster|portrait|selfie|concert|celebrity|celebration|crowd|demonstration|protest|wedding|cosplay|painting|illustration|scan|chart|icon|advertisement)\b",re.I)

class Text(HTMLParser):
 def __init__(self): super().__init__(convert_charrefs=True); self.parts=[]
 def handle_data(self, s): self.parts.append(s)
def clean(s):
 p=Text(); p.feed(str(s)); return " ".join(" ".join(p.parts).split())[:2000]
def meta(m,k): return clean(m.get(k,{}).get("value",""))
def read(url, limit, attempts=3):
 host=urlparse(url).hostname
 if host not in ("commons.wikimedia.org","upload.wikimedia.org"): raise ValueError("unexpected host")
 for attempt in range(attempts):
  time.sleep(0.8)
  try:
   with urlopen(Request(url,headers={"User-Agent":UA,"Accept":"*/*"}),timeout=35) as r:
    data=r.read(limit+1)
    if len(data)>limit: raise ValueError("download too large")
    return data
  except HTTPError as e:
   if e.code in (429,503):
    delay=e.headers.get("Retry-After","")
    try: wait=max(10,int(delay))
    except ValueError: wait=60
    if wait>120 or attempt==attempts-1: raise RuntimeError("Wikimedia throttled requests; stop without bypassing limit") from e
    print("Rate limited; respecting Retry-After:",wait,flush=True);time.sleep(wait)
   elif e.code in (500,502,504) and attempt+1<attempts: time.sleep(3*(attempt+1))
   else: raise
  except URLError:
   if attempt+1==attempts: raise
   time.sleep(3*(attempt+1))
def query(q):
 params={"action":"query","format":"json","formatversion":"2","generator":"search","gsrnamespace":6,"gsrlimit":50,"gsrsearch":q+" filetype:bitmap","prop":"imageinfo","iiprop":"url|size|mime|sha1|extmetadata","iiurlwidth":1280,"iiextmetadatalanguage":"en","iiextmetadatafilter":"Artist|Attribution|Credit|LicenseShortName|LicenseUrl|Restrictions|Copyrighted","maxlag":5}
 result=json.loads(read(API+"?"+urlencode(params),8_000_000))
 if "error" in result: raise RuntimeError("Commons API: "+str(result["error"])[:300])
 return result.get("query",{}).get("pages",[])
def candidate(page,country,q):
 title=page.get("title","")
 ii=(page.get("imageinfo") or [{}])[0]; m=ii.get("extmetadata",{})
 lic=meta(m,"LicenseShortName"); author=meta(m,"Attribution") or meta(m,"Artist")
 url=meta(m,"LicenseUrl"); url=url.replace("http://","https://",1) if url.startswith("http://") else url
 if url.startswith("//"): url="https:"+url
 if not LIC.fullmatch(lic) or not author or meta(m,"Restrictions"): return
 if lic.lower()!="public domain" and not url.startswith("https://creativecommons.org/"): return
 if lic.lower()=="public domain" and not url: url="https://commons.wikimedia.org/wiki/Commons:Public_domain"
 if urlparse(url).hostname not in ("creativecommons.org","commons.wikimedia.org"): return
 if ii.get("mime")!="image/jpeg" or EXCLUDE.search(title): return
 w,h=ii.get("width",0),ii.get("height",0)
 if not w or not h or min(w,h)<650 or max(w,h)<1000 or w*h>80_000_000: return
 if not ii.get("sha1") or not ii.get("url") or not ii.get("descriptionurl"): return
 return dict(title=title.removeprefix("File:"),country=country,theme=q,author=author,credit=meta(m,"Credit"),license=lic,license_url=url,source=ii["descriptionurl"],original=ii["url"],thumb=ii.get("thumburl"),source_sha1=ii["sha1"],original_bytes=ii.get("size",0),width=w,height=h)
def fits(c,role):
 r=c["width"]/c["height"]
 return (0.48<=r<=0.94 if role=="work" else 1.32<=r<=2.65 if role=="episode" else 1.56<=r<=3.1)
def score(c,role):
 r=c["width"]/c["height"]; target=2/3 if role=="work" else 16/9
 return abs(r-target)*2 + (0 if min(c["width"],c["height"])>=1000 else .3)
def acquire(c,role,n):
 url=c["thumb"] or c["original"]
 try: data=read(url,20_000_000)
 except (HTTPError,ValueError) as e:
  if isinstance(e,HTTPError) and e.code not in (400,404): raise
  if c["original_bytes"]<=0 or c["original_bytes"]>12_000_000 or url==c["original"]: raise
  data=read(c["original"],12_000_000)
 with Image.open(io.BytesIO(data)) as src:
  im=ImageOps.exif_transpose(src).convert("RGB")
  im.thumbnail(BOX[role],Image.Resampling.LANCZOS)
  w,h=im.size
  if min(w,h)<400: raise ValueError("decoded image too small")
  buf=io.BytesIO(); im.save(buf,"WEBP",quality=82,method=4); raw=buf.getvalue()
 if len(raw)>1_000_000: raise ValueError("fixture too large")
 name=f"{role}-{n:03d}.webp"; (OUT/name).write_bytes(raw)
 entry={k:v for k,v in c.items() if k not in ("thumb","original_bytes","width","height")}
 entry.update(id=name[:-5],kind=role,path="assets/media/"+name,width=w,height=h,bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),changes="Resized and converted to WebP; display may crop via CSS. No original work/actor association.")
 return entry
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 manifest=OUT/"manifest.json"
 if manifest.exists():
  existing=json.loads(manifest.read_text())
  if len(existing.get("assets",[]))==90 and all((ROOT/a["path"]).is_file() for a in existing["assets"]):
   print("Existing 90-image fixture library retained.");return
 assets=[]; used=set(); counts={r:0 for r in QUOTAS}
 for country,queries in COUNTRIES.items():
  pool={}
  for q in queries:
   pages=query(q)
   for p in pages:
    c=candidate(p,country,q)
    if c and c["source_sha1"] not in used:pool.setdefault(c["source_sha1"],c)
   print(country,q,"candidates",len(pool),flush=True)
  # Reserve the widest stage photographs first, then portrait covers, then episodes.
  for role in ("stage","work","episode"):
   chosen=0; candidates=sorted((c for c in pool.values() if fits(c,role)),key=lambda c:(score(c,role),c["title"]))
   # Round-robin by search theme to avoid 90 nearly identical skyline photographs.
   buckets={}
   for c in candidates: buckets.setdefault(c["theme"],[]).append(c)
   ordered=[]
   while any(buckets.values()):
    for q in queries:
     if buckets.get(q): ordered.append(buckets[q].pop(0))
   for c in ordered:
    if chosen>=QUOTAS[role]:break
    if c["source_sha1"] in used:continue
    try: entry=acquire(c,role,counts[role]+1)
    except (HTTPError,URLError,ValueError,OSError) as e:
     print("Rejected download:",c["title"],str(e)[:180],flush=True);continue
    used.add(c["source_sha1"]);counts[role]+=1;chosen+=1;assets.append(entry)
    print("Acquired",len(assets),entry["id"],country,entry["title"],flush=True)
   print("Role result:",country,role,chosen,"/",QUOTAS[role],flush=True)
 # 50–200 is the user contract; 90 target, 60 minimum with all three roles covered.
 if len(assets)<60 or counts["work"]<18 or counts["episode"]<30 or counts["stage"]<9:
  raise RuntimeError("Insufficient licensed files; not publishing incomplete library: "+str(counts))
 result={"schema":1,"source":"Wikimedia Commons","target":90,"counts":counts,"assets":assets}
 manifest.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
 print("Verified acquired files:",len(assets),counts,"bytes",sum(a["bytes"] for a in assets),flush=True)
if __name__=="__main__": main()
