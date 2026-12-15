function navigate(id){if(!spectatorRoutes.some(r=>r[0]===id))return;if(S.route==="PG-004"&&id!=="PG-004"){const v=document.getElementById("local-video");if(v&&!v.paused)v.pause();S.playing=false;S.settings=false;S.locked=false;S.controls=true}S.scrolls[S.route]=window.scrollY;S.route=id;S.dock=0;S.tableQuery="";if(id!=="PG-001"&&id!=="PG-002")S.pce=null;const url=new URL(location.href);
if(["PG-003","PG-004"].includes(id))url.searchParams.set("obra",workSlug(works[S.work][0]));
else url.searchParams.delete("obra");
url.hash=id;
history.replaceState(null,"",url);render();requestAnimationFrame(()=>window.scrollTo(0,S.scrolls[id]||0))}
