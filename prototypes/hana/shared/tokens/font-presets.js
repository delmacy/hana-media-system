const families={
 montserrat:{name:"Montserrat",weights:[400,500,600,650,700,750,800,900]},
 inter:{name:"Inter",weights:[400,500,600,650,700,750,800,900]},
 bricolage:{name:"Bricolage Grotesque",weights:[400,500,600,650,700,750,800]},
 syne:{name:"Syne",weights:[400,500,600,650,700,750,800]},
 dela:{name:"Dela Gothic One",weights:[400]},
 barlow:{name:"Barlow Condensed",weights:[900]},
 space:{name:"Space Grotesk",weights:[400,500,600,650,700]},
 manrope:{name:"Manrope",weights:[400,500,600,650,700,750,800]}
};
const logos={
 lobster:{name:"Lobster",weight:400},dancing:{name:"Dancing Script",weight:700},sans:{name:"Montserrat",weight:900},leckerli:{name:"Leckerli One",weight:400},berkshire:{name:"Berkshire Swash",weight:400},syne:{name:"Syne",weight:800}
};
const presets=[
 {id:"editorial",name:"01 · Editorial expressiva",logo:"leckerli",display:["bricolage",800],cards:["bricolage",750],menus:["manrope",800],text:["manrope",400]},
 {id:"geometric",name:"02 · Geométrica / futurista",logo:"syne",display:["syne",800],cards:["space",700],menus:["space",700],text:["space",400]},
 {id:"tokyo",name:"03 · Tokyo / impacto",logo:"berkshire",display:["dela",400],cards:["manrope",800],menus:["manrope",800],text:["manrope",400]},
 {id:"cinema",name:"04 · Cinema / condensada",logo:"leckerli",display:["barlow",900],cards:["space",700],menus:["space",700],text:["space",400]},
 {id:"minimal",name:"05 · Minimalista contemporânea",logo:"berkshire",display:["space",700],cards:["space",650],menus:["manrope",800],text:["manrope",400]},
 {id:"reference",name:"06 · Referência anterior",logo:"lobster",display:["montserrat",900],cards:["montserrat",750],menus:["montserrat",800],text:["inter",400]}
];
