"""Offline check of pinned Telethon wire types; absolutely no Telegram requests."""
from telethon import functions as F, types as T, __version__
from bridge_adapter import TelethonTransport, PART
from test_bridge_adapter import make_job
job=make_job()
transport=TelethonTransport(None)
src=T.InputPeerChannel(123,456)
dst=T.InputPeerChannel(124,457)
rid=transport._random_id(job)
forward=F.messages.ForwardMessagesRequest(from_peer=src,id=[1],random_id=[rid],to_peer=dst,silent=True)
media=T.InputMediaUploadedDocument(file=T.InputFile(1,1,"test.mp4","0"*32),mime_type="video/mp4",
     attributes=[T.DocumentAttributeVideo(duration=1,w=16,h=16),T.DocumentAttributeFilename("test.mp4")])
send=F.messages.SendMediaRequest(peer=dst,media=media,message="synthetic",random_id=rid,silent=True,entities=None)
part=F.upload.SaveBigFilePartRequest(1,0,1,b"x"*PART)
assert bytes(forward) and bytes(send) and bytes(part)
from types import SimpleNamespace
assert transport._message_id(SimpleNamespace(updates=[T.UpdateMessageID(id=100,random_id=rid)]),job)==100
print("Telethon",__version__,"MTProto request constructors serialize; no network calls.")
