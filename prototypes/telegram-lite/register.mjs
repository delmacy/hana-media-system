const {HANA_ENDPOINT:endpoint,HANA_WEBHOOK_SECRET:secret,HANA_BOT_TOKEN:token}=process.env
if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/hana-lite$/.test(endpoint||"")||!/^[-_a-zA-Z0-9]{32,256}$/.test(secret||"")||!token)throw Error("Confira a URL e os segredos.")
async function call(method,body={}){
  const r=await fetch("https://api.telegram.org/bot"+token+"/"+method,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error"})
  const json=await r.json()
  if(!json.ok)throw Error("Falha no Telegram")
  return json.result
}
try{
  const me=await call("getMe")
  if(me.username.toLowerCase()!=="hanamedia_bot")throw Error()
  const info=await call("getWebhookInfo")
  if(info.url){console.error("Já existe um webhook. Nada foi alterado.");process.exitCode=1}
  else{
    await call("setWebhook",{url:endpoint+"/telegram",secret_token:secret,allowed_updates:["channel_post","edited_channel_post"],max_connections:1})
    if((await call("getWebhookInfo")).url!==endpoint+"/telegram")throw Error()
    console.log("Webhook do HANA registrado.")
  }
}catch{console.error("Não foi possível confirmar a configuração. Confira o bot, a rede e os segredos.");process.exitCode=1}
