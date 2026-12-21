export type MediaCategory = { id:string; name:string; revision?:number; mediaType:"video"|"image"|"audio"|"file" };
export type AdminEpisode = { id:string; number:string; title:string; revision:number; durationMs:number|null };
export type AdminSeason = { id:string; number:string; title:string; revision:number; episodes:AdminEpisode[] };
export type AdminUniverse = { id:string; name:string; workCount:number };
export type AdminWork = { universeIds?:string[]; id:string; slug:string; title:string; revision:number; workType:string; genres:string[]; summary:string; country:string; seasons:AdminSeason[] };
export type AdminMedia = { id:string; workId:string; episodeId?:string; categoryId:string; title:string; file:string; contentType?:string; sizeBytes?:number; status:string; version:number };
export type AdminCatalog = { universes?:AdminUniverse[]; unassignedCount?:number; works:AdminWork[]; categories:MediaCategory[]; media:AdminMedia[]; nextCursor:string|null };
