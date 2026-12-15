/* @media-index */
function syntheticScene(w,i,wide=false){const x=wide?220:100,y=wide?124:150;const id="sc"+(scene.serial=(scene.serial||0)+1);return '<svg class="poster-scene" viewBox="0 0 '+x+' '+y+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="'+id+'" x2=".75" y2="1"><stop stop-color="'+w[3]+'"/><stop offset="1" stop-color="'+w[4]+'"/></linearGradient></defs><rect width="'+x+'" height="'+y+'" fill="url(#'+id+')"/><circle cx="'+(x*.68)+'" cy="'+(y*.28)+'" r="'+(y*.17)+'" fill="#f1d2bc" opacity=".62"/><path d="M0 '+(y*.69)+' L'+(x*.28)+' '+(y*.34)+' L'+(x*.58)+' '+(y*.76)+' L'+(x*.78)+' '+(y*.53)+' L'+x+' '+(y*.73)+' V'+y+' H0Z" fill="#251d35" opacity=".78"/><path d="M0 '+(y*.85)+' Q'+(x*.45)+' '+(y*.59)+' '+x+' '+(y*.84)+' V'+y+' H0Z" fill="#15121f" opacity=".9"/><path d="M'+(x*.36)+' '+(y*.61)+' q-6 -9 0 -15 q6 -5 9 3 q4 10 -2 13 l5 29 h-18z" fill="#c1adbc" opacity=".7"/></svg>'}
function scene(w,i,wide=false,kind=wide?"episode":"work"){
 const all=HANA_MEDIA[kind]||[],country=all.filter(a=>a.country===w[1]),pool=country.length?country:all;
 const asset=pool.length?pool[((Number.isFinite(i)?Math.floor(i):0)%pool.length+pool.length)%pool.length]:null;
 const fallback=syntheticScene(w,i,wide);
 if(!asset)return fallback;
 return fallback+'<img class="poster-scene hana-media-photo" data-media-kind="'+kind+'" src="'+asset.path+'" width="'+asset.width+'" height="'+asset.height+'" alt="" decoding="async" loading="'+(kind==="stage"?"eager":"lazy")+'" draggable="false" onerror="this.hidden=true">';
}
