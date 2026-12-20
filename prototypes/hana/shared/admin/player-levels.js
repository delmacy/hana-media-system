// Move existing controls across orientations so values and handlers stay attached.
function playerLevels({find,bottom,tool,tray,listButton,observe,getPane,showPane}){
 // Keep one instance of each slider as the device rotates.
 const wide=matchMedia("(orientation:landscape), (min-width:950px)");
 const quick=document.createElement("section");
 quick.dataset.pane="levels";
 const volLabel=find("#volume").closest("label"),lightLabel=find("#pl-light").closest("label");
 const sound=bottom.querySelector('[data-action="mute"]');
 const lightIcon='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>';
 const quickButtons=["volume","pl-light"].map((id,n)=>{
  const b=document.createElement("button");b.type="button";b.className="iconbtn pl-level";
  b.dataset.level=id;b.setAttribute("aria-label",n?"Brilho":"Volume");b.setAttribute("aria-controls","pl-levels");
  b.innerHTML=n?lightIcon:ico("volume");return b;
 });
 quick.id="pl-levels";
 const settingsButton=bottom.querySelector('[data-action="player-settings"]');
 function alignLevels(){
  if(wide.matches){
   bottom.insertBefore(listButton,settingsButton);
   listButton.before(...quickButtons);
   quick.append(volLabel,lightLabel,sound);tray.append(quick);
  }else{
   quickButtons.forEach(b=>b.remove());
   settingsButton.before(sound);settingsButton.after(listButton);
   tool.querySelector(".field:last-of-type")?.after(volLabel,lightLabel);
   if(quick.contains(volLabel))tool.append(volLabel,lightLabel);
   quick.remove();
   if(getPane()==="levels")showPane("");
  }
  quick.hidden=getPane()!=="levels";
 }
 alignLevels();observe(wide,"change",alignLevels);
 return {
  setExpanded(open){for(const b of quickButtons)b.setAttribute("aria-expanded",String(open))},
  focus(id){
   if(getPane()==="levels"&&quick.dataset.focus===id){showPane("");return}
   quick.dataset.focus=id;showPane("levels");
   find("#"+id).focus({preventScroll:true});
  }
 };
}
