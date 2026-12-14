import {readFileSync} from "node:fs";
import {join} from "node:path";
import {homedir} from "node:os";
import {verifyReplay} from "./replay.mjs";
const record=JSON.parse(readFileSync(process.argv[2],"utf8"));
if(!/^[a-f0-9]{64}$/.test(record.id))throw Error("Некорректный id");
const c=JSON.parse(readFileSync(join(homedir(),".igrolet","studio-v1",record.id+".json"),"utf8"));
console.log(verifyReplay(c,record));
