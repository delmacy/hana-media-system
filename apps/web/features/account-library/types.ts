export type Preferences={muted?:boolean;revision:number;captions:boolean;autoplay:boolean;speed:number};
export type Marker={episodeId:string;positionMs:number;durationMs:number;completed:boolean;updatedAt:string};
export type WorkState={saved:boolean;revision:number;progress:Marker[]};
export type Row={workId:string;revision:number;saved:boolean;progress:Marker|null;title:string|null;slug:string|null;episodeLabel:string|null};
export type Mode="saved"|"history"|"continue"|"finished";
export type LibraryPage={items:Row[];next:string|null};
export type Resume={revision:number;positionMs:number;durationMs:number;expiresAt:string;source:string;captionsPtBr?:string};
export const speeds=[0.5,0.75,1,1.25,1.5,2];
export const keys={
  library:["mode","cursor"],workstate:["workId"],favorite:["workId","saved"],forget:["workId","revision"],
  preferences:[],settings:["autoplay","captions","speed","revision"],resume:["workId","episodeId"],
  checkpoint:["workId","episodeId","positionMs","completed","revision","eventId","sequence"]
} as const;
export type Operation=keyof typeof keys;
export function isOperation(value:string):value is Operation{return Object.hasOwn(keys,value);}
