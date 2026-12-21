export type BunnyEnvironment = "production"|"test";
export type BunnyLibrary = {environment:BunnyEnvironment; libraryId:string; revision:number};
export type BunnyCollection = {environment:BunnyEnvironment; collectionId:string|null; revision:number};
export type BunnyVideo = {guid:string; title:string; collectionId:string|null; status:number|null; encodeProgress:number|null; durationSeconds:number|null; thumbnailFileName:string|null; dateUploaded:string|null; storageSize:number|null; views:number|null};
export type BunnyCollectionVideos = {environment:BunnyEnvironment; libraryId:string; collectionId:string; fetchedAt:string; page:number; itemsPerPage:number; totalItems:number; videos:BunnyVideo[]};
export const bunnyEnvironments = [{environment:"production",name:"HANA — Produção"},{environment:"test",name:"HANA — Testes"}] as const;
export type MediaCategory = { id:string; name:string; revision?:number; mediaType:"video"|"image"|"audio"|"file" };
export type AdminEpisode = { id:string; number:string; title:string; revision:number; durationMs:number|null };
export type AdminSeason = { id:string; number:string; title:string; revision:number; episodes:AdminEpisode[] };
export type AdminUniverse = { id:string; name:string; themeKey?:string; workCount:number };
export type AdminWork = { bunnyCollections?:BunnyCollection[]; universeIds?:string[]; id:string; slug:string; title:string; revision:number; workType:string; genres:string[]; summary:string; country:string; seasons:AdminSeason[] };
export type AdminMedia = { id:string; workId:string; episodeId?:string; categoryId:string; title:string; file:string; contentType?:string; sizeBytes?:number; status:string; version:number; provider?:string; providerNamespace?:string; externalId?:string };
export type AdminCatalog = { bunnyLibraries?:BunnyLibrary[]; universes?:AdminUniverse[]; unassignedCount?:number; works:AdminWork[]; categories:MediaCategory[]; media:AdminMedia[]; nextCursor:string|null };

export const universeTemplates = [
  { key:"doramas", name:"Doramas", description:"Dramas coreanos, japoneses e asiáticos" },
  { key:"animes", name:"Animes", description:"Animação japonesa" },
  { key:"donghua", name:"Donghua", description:"Animação chinesa" },
  { key:"mangas", name:"Mangás", description:"Mangás, manhwas e manhuas" },
  { key:"minidramas", name:"Minidramas", description:"Novelas curtas e séries verticais" },
  { key:"mininovelas", name:"Mininovelas Online", description:"Mininovelas digitais em episódios curtos" },
] as const;
export type AdminBatchWork = { id:string; title:string; workType:string; genres:string[]; summary?:string; country?:string; universeId?:string; media?:{id:string;categoryId:string;title:string;libraryId:string;videoId:string}[] };
export type AdminBatchResult = { index:number; id?:string; status:"completed"|"failed"; stage:"universe"|"work"|"membership"|"media"; httpStatus?:number; message?:string };
