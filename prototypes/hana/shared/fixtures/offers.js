// PROD-002. Price in cents, number of universes and launch eligibility.
const offers=[
 {name:"Single Pass",cents:990,slots:1,enabled:true},
 {name:"Duo",cents:1790,slots:2,enabled:false},
 {name:"Triple",cents:2190,slots:3,enabled:false},
 {name:"Full Pass",cents:2499,slots:4,enabled:false}
];
const priceLabel=cents=>(cents/100).toFixed(2).replace(".",",");
const offerKey="hana.pages.single.versions.v1";
function activeOffer(){
 let versions=[];
 try{versions=JSON.parse(localStorage.getItem(offerKey)||"[]")}catch{}
 const active=Array.isArray(versions)&&versions.filter(v=>v&&Number.isSafeInteger(v.cents)&&v.cents>0&&v.start<=Date.now()).sort((a,b)=>b.start-a.start)[0];
 return active||{cents:offers[0].cents,start:0};
}
