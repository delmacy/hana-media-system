import type {ChannelProvider} from "@hana/integrations";

export type CloudConfig={sender:string;version:string;token:string;template:string;language:string};

// Only approved authentication templates with the copy-code button at index 0.
export class WhatsAppCloud implements ChannelProvider {
  constructor(private readonly config:CloudConfig,private readonly transport:typeof fetch=fetch){
    if(!/^[1-9]\d{4,29}$/.test(config.sender)||!/^v\d{1,3}\.\d+$/.test(config.version)||
      !/^[a-z0-9_]{1,100}$/.test(config.template)||!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(config.language)||
      !/^\S{24,4096}$/.test(config.token))throw new Error("Incomplete WhatsApp authentication configuration");
  }
  async send(recipient:string,message:string){
    const code=/^Código de acesso HANA: (\d{6})$/.exec(message)?.[1];
    if(!code||!/^\+[1-9]\d{7,14}$/.test(recipient))throw new Error("Invalid challenge");
    const {version,sender,template,language,token}=this.config;
    const parameters=[{type:"text",text:code}];
    try{
      const res=await this.transport("https://graph.facebook.com/"+version+"/"+sender+"/messages",{
        method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(4000),
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({messaging_product:"whatsapp",to:recipient.slice(1),type:"template",
          template:{name:template,language:{code:language},components:[
            {type:"body",parameters},{type:"button",sub_type:"url",index:"0",parameters}
          ]}})
      });
      if(!res.ok)throw new Error();
      const body=await res.json() as {messages?:{id?:unknown}[]};
      const deliveryId=body.messages?.[0]?.id;
      if(typeof deliveryId!=="string"||!deliveryId.trim()||deliveryId.length>512)throw new Error();
      return {deliveryId,status:"queued" as const};
    }catch{throw new Error("Challenge delivery unavailable");}
  }
}
