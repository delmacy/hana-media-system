// Only explicit, tagged video captions from the configured private channel.
export function parse(update, channel) {
  const message = update.channel_post ?? update.edited_channel_post
  if (!/^-100[1-9]\d+$/.test(channel) || message?.chat?.type !== "channel" ||
      String(message.chat.id) !== channel || !Number.isSafeInteger(message.message_id) ||
      message.message_id < 1) return null
  if (!message.video && !message.document?.mime_type?.startsWith("video/")) return null
  const lines = (message.caption ?? "").trim().split(/\r?\n/).map(x=>x.trim())
  const match = /^#hana\s+([a-z0-9_-]{1,48})\s+([1-9]\d{0,3}|0+[1-9]\d{0,2})$/i.exec(lines[0])
  if (!match || !lines[1] || lines[1].length > 120 || lines[0].length > 64) {
    // Removing the tag from an edited post removes that message from the catalog.
    return update.edited_channel_post ? {remove:message.message_id} : null
  }
  return {slug:match[1].toLowerCase(), number:Number(match[2]), title:lines[1],
    message_id:message.message_id, url:"https://t.me/c/"+channel.slice(4)+"/"+message.message_id}
}
