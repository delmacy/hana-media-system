import {BadRequestException} from "@nestjs/common";

const limits:Record<string,number>={summary:600,country:60,language:60,genre:90,cast:240,credits:240,format:60,rating:30,year:4,attribution:140};

export function details(raw:unknown,patch:Record<string,unknown>={}){
  const prior=typeof raw==="string"?JSON.parse(raw):{};
  const result:Record<string,string>={};
  for(const [key,max] of Object.entries(limits)){
    const value=Object.hasOwn(patch,key)?patch[key]:prior?.[key];
    if(value===undefined)continue;
    if(typeof value!=="string"||value.trim().length>max)throw new BadRequestException();
    if(key==="year"&&value.trim()&&!/^[1-9]\d{3}$/.test(value.trim()))throw new BadRequestException();
    if(value.trim())result[key]=value.trim();
  }
  return result;
}
