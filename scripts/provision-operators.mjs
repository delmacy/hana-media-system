// Offline utility. Feed a JSON array through a protected pipe from a secret manager.
// No command-line passwords, credential output, database changes or default accounts.
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { provision } from "../apps/api/dist/operator-mfa.js";

try {
  const path=process.argv[2];
  if(process.argv.length!==3||!isAbsolute(path)||process.stdin.isTTY)throw new Error();
  const root=realpathSync(fileURLToPath(new URL("../",import.meta.url)));
  const destination=realpathSync(dirname(resolve(path)));
  if(destination===root||destination.startsWith(root+sep))throw new Error();
  const entries=JSON.parse(readFileSync(0,"utf8"));
  if(!Array.isArray(entries)||!entries.length||entries.length>500)throw new Error();
  for(const field of ["account","login","seed"]){
    if(new Set(entries.map(row=>row[field])).size!==entries.length)throw new Error();
  }
  const result=[];
  for(const {account,login,password,seed} of entries)result.push(await provision(account,login,password,seed));
  writeFileSync(path,JSON.stringify(result),{flag:"wx",mode:0o600});
} catch {
  process.stderr.write("Não foi possível criar o arquivo privado de operadores. Confira a entrada e o destino.\n");
  process.exitCode=1;
}
