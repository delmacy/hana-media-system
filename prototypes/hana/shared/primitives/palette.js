/* @tokens-js */
const T=k=>tones.find(x=>x[0]===k)||tones[0];
const toneRGB=t=>t[3].slice(1).match(/../g).map(x=>parseInt(x,16)).join(" ");
const style=k=>{const t=T(k);return '--start:'+t[2]+';--end:'+t[3]+';--ink:'+t[4]+';--rgb:'+toneRGB(t)};
function applyTone(el,key){const t=T(key);el.style.setProperty("--start",t[2]);el.style.setProperty("--end",t[3]);el.style.setProperty("--ink",t[4]);el.style.setProperty("--rgb",toneRGB(t))}
