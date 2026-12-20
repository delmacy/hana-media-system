// Reusable viewer controls. Labels and values are escaped here, content slots accept rendered markup.
const btn=(k,icon,label,inner="",attrs="")=>`<button type="button" data-v="${k}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon?ico(icon):""}${inner}</button>`;
function modeSelect(label,choices,current,attrs=""){
 const options=choices.map(([key,name])=>'<option value="'+esc(key)+'"'+(key===current?' selected':'')+'>'+esc(name)+'</option>');
 return '<select aria-label="'+esc(label)+'" '+attrs+'>'+options.join("")+'</select>';
}
function previewOption(name,value){
 const url=new URL(location.href);
 url.searchParams.set(name,value);
 history.replaceState(history.state,"",url);
}
function searchBox(placeholder,value="",attrs=""){
 return '<input type="search" '+attrs+' placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'" value="'+esc(value)+'">';
}
function disclosure(label,content){
 return '<details><summary>'+esc(label)+'</summary>'+content+'</details>';
}
function mountDiscoveryPage(content,attributes){
 root.className="app";
 document.querySelector("#hana-bottom-nav")?.remove();
 root.innerHTML='<div id="v2" '+attributes+'>'+content+'<dialog aria-labelledby="vtitle"></dialog></div>';
}
