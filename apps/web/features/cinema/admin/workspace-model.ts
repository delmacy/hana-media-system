import type { RecordItem } from "./desk";
export type Profile={id:string;name:string;kind:"Pessoa"|"Organização";description:string};
export type Credit={id:string;workId:string;profileId:string;role:string;character:string};
export type Attachment={id:string;workId:string;kind:"Filme"|"Trailer"|"Thumbnail"|"Foto"|"Bastidores"|"Spin-off";title:string;file:string;episodeId?:string;preview?:string};
export type ExternalIdentifier={id:string;workId:string;source:string;value:string};
export type WorkspaceData={identifiers?:ExternalIdentifier[];universes:{id:string;name:string}[];memberships:Record<string,string[]>;profiles:Profile[];credits:Credit[];attachments:Attachment[]};
export function workspaceSeed(items:RecordItem[]):WorkspaceData {
  const profiles:Profile[]=[];const credits:Credit[]=[];
  for(const item of items) for(const name of item.work.cast||[]) {
    let person=profiles.find(p=>p.name===name);
    if(!person){person={id:"fixture-person-"+(profiles.length+1),name,kind:"Pessoa",description:""};profiles.push(person);}
    credits.push({id:"fixture-credit-"+(credits.length+1),workId:item.work.id,profileId:person.id,role:"Atuação",character:""});
  }
  return {universes:[{id:"doramas",name:"Doramas"}],memberships:Object.fromEntries(items.map(r=>[r.work.id,["doramas"]])),profiles,credits,attachments:[]};
}
