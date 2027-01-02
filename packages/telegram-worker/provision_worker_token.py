"""Offline operator utility. Never echo bearer token to a terminal or Git."""
import argparse
import json
import os
import secrets
import tempfile
import time
from pathlib import Path
from uuid import UUID
from worker_api import token_digest, strict_object


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--worker",type=UUID,required=True)
    parser.add_argument("--credentials",type=Path,required=True)
    parser.add_argument("--token-file",type=Path,required=True)
    parser.add_argument("--hours",type=int,default=24)
    args=parser.parse_args()
    if not 1<=args.hours<=168 or args.credentials.resolve()==args.token_file.resolve():
        parser.error("use separate credential/token paths; max expiry 168 hours")
    records=json.loads(args.credentials.read_text(),object_pairs_hook=strict_object) if args.credentials.exists() else {}
    # Revoke preceding credentials for this worker when rotating.
    records={k:v for k,v in records.items() if v.get("worker_id")!=str(args.worker) and v.get("expires_at",0)>time.time()}
    token=secrets.token_urlsafe(32)
    records[token_digest(token)]={"worker_id":str(args.worker),"expires_at":int(time.time())+3600*args.hours}
    # Fail if token target exists; no overwrite of an active secret or unrelated file.
    fd=os.open(args.token_file,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    try:
        with os.fdopen(fd,"w") as stream:
            stream.write(token+"\n")
        with tempfile.NamedTemporaryFile(mode="w",dir=args.credentials.parent,delete=False) as f:
            tmp=Path(f.name)
            json.dump(records,f)
        try:
            os.replace(tmp,args.credentials)
        finally:
            tmp.unlink(missing_ok=True)
    except BaseException:
        args.token_file.unlink(missing_ok=True)
        raise
    print("Credential written, token stored in requested private file; do not commit either.")


if __name__=="__main__":
    main()
