function adminWorkForm(i){
 const create=i===undefined,r=adminData[i]||{},w=works[i]||[];
 const fields=adminField("Título","admin-title",w[0],"required maxlength=140")+
  selectField("País","work-country",["Coreia","China","Japão"],w[1])+
  selectField("Gênero","work-genre",["Romance","Drama","Fantasia","Histórico"],w[2])+
  adminField("Código de registro autoral (opcional)","admin-code",r.authorCode,"maxlength=100")+
  '<label>Sinopse<textarea id="admin-synopsis" maxlength="3000">'+adminEsc(r.synopsis)+'</textarea></label>'+
  (create?'<p class="muted">A ficha começa oculta. Você poderá adicionar mídias a seguir.</p>':'');
 const d=adminDialog(create?"Nova obra":"Editar ficha da obra",fields,create?"Criar obra":"Salvar ficha");
 d.querySelector("form").onsubmit=e=>{
  e.preventDefault();
  const value=id=>d.querySelector("#"+id).value.trim();
  const title=value("admin-title"),code=value("admin-code");
  const error=d.querySelector(".admin-error");
  if(!title){error.textContent="Informe o título.";return}
  if(code&&works.some((_,j)=>j!==i&&adminData[j].authorCode?.toUpperCase()===code.toUpperCase())){
   error.textContent="Este registro autoral já está associado a outra obra.";return;
  }
  const j=create?works.length:i;
  if(create)seasonFixtures[j]=[];
  const before=adminData[j];
  adminData[j]={...adminRecord(j),customTitle:title,country:value("work-country"),genre:value("work-genre"),
   synopsis:value("admin-synopsis"),authorCode:code,...(create?{visible:false,created:true}:{})};
  if(!adminSave()){adminData[j]=before;error.textContent="Falha ao salvar. Confira o espaço disponível.";return}
  works[j]=[title,adminData[j].country,adminData[j].genre,w[3]||"#5a3f6d",w[4]||"#241b36"];
  d.close();
  if(create)Object.assign(S,{country:"Todos",genre:"Todos",catalogQuery:"",pce:null});
  openWork(j);
  toast(create?"Obra criada · Oculta no catálogo":"Ficha salva");
 };
 d.showModal();
}
function adminWorkPicker(i,kind){
 const input=document.createElement("input");
 input.type="file";input.accept="image/*";
 input.onchange=async()=>{
  const f=input.files[0];if(!f)return;
  try {
   const img=await createImageBitmap(f);
   const canvas=document.createElement("canvas");
   const scale=Math.min(1,(kind==="wallpaper"?1280:480)/Math.max(img.width,img.height));
   canvas.width=Math.max(1,img.width*scale);canvas.height=Math.max(1,img.height*scale);
   canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);img.close();
   const r=adminRecord(i);
   const asset={id:crypto.randomUUID(),workId:r.workId,type:kind,title:(kind==="wallpaper"?"Fundo de ":"Miniatura de ")+works[i][0],file:f.name,status:"Rascunho"};
   adminData[i]={...r,[kind]:f.name,[kind+"Url"]:canvas.toDataURL("image/webp",.82),assets:[...r.assets,asset]};
   if(!adminSave()){adminData[i]=r;return}
   render();toast("Imagem salva");
  } catch {toast("Escolha uma imagem válida.")}
 };
 input.click();
}
