import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { listBunnyCollectionVideos } from "./bunny-catalog";

test("consults the linked Bunny collection with the server-side key", async()=>{
  const work="11111111-1111-4111-8111-111111111111";
  const collection="22222222-2222-4222-8222-222222222222";
  const requests:{path:string;key:string|undefined}[]=[];
  const server=createServer((req,res)=>{
    requests.push({path:req.url||"",key:typeof req.headers.accesskey==="string"?req.headers.accesskey:undefined});
    res.setHeader("content-type","application/json");
    res.end(JSON.stringify({items:[{guid:"video-guid",title:"Trailer de teste",collectionId:collection,status:4,encodeProgress:100,length:91.4,thumbnailFileName:"thumb.jpg",dateUploaded:"2026-01-01T00:00:00Z",storageSize:123,views:7}],totalItems:1,currentPage:1,itemsPerPage:100}));
  });
  await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",()=>resolve()));
  const address=server.address();assert(address&&typeof address!=="string");
  const previousKey=process.env.HANA_BUNNY_API_KEY_PRODUCTION,previousBase=process.env.HANA_BUNNY_API_BASE_URL;
  process.env.HANA_BUNNY_API_KEY_PRODUCTION="synthetic-key";process.env.HANA_BUNNY_API_BASE_URL=`http://127.0.0.1:${address.port}`;
  try{
    const pool={query:async()=>({rows:[{collection_id:collection,library_id:"12345"}]})} as never;
    const result=await listBunnyCollectionVideos(pool,work,"production");
    assert.equal(result.videos[0].title,"Trailer de teste");assert.equal(result.videos[0].durationSeconds,91.4);assert.equal(requests[0].path,`/library/12345/videos?collection=${collection}&page=1&itemsPerPage=100`);assert.equal(requests[0].key,"synthetic-key");
  }finally{
    if(previousKey===undefined)delete process.env.HANA_BUNNY_API_KEY_PRODUCTION;else process.env.HANA_BUNNY_API_KEY_PRODUCTION=previousKey;
    if(previousBase===undefined)delete process.env.HANA_BUNNY_API_BASE_URL;else process.env.HANA_BUNNY_API_BASE_URL=previousBase;
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
});

test("fails clearly when the Bunny key is absent", async()=>{
  const previous=process.env.HANA_BUNNY_API_KEY_TEST;delete process.env.HANA_BUNNY_API_KEY_TEST;
  try{const pool={query:async()=>({rows:[{collection_id:"22222222-2222-4222-8222-222222222222",library_id:"12345"}]})} as never;await assert.rejects(()=>listBunnyCollectionVideos(pool,"11111111-1111-4111-8111-111111111111","test"),{status:503});}
  finally{if(previous!==undefined)process.env.HANA_BUNNY_API_KEY_TEST=previous;}
});
