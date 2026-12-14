import { lab } from "../../server/lab.mjs";
import { design } from "../../server/studio/director.mjs";

const publicOrigin = process.env.IGROLET_ORIGIN;
if (!publicOrigin || new URL(publicOrigin).origin !== publicOrigin || !publicOrigin.startsWith("https://"))
  throw Error("Set IGROLET_ORIGIN to an HTTPS origin without a trailing slash");
const port = Number(process.env.IGROLET_LAB_PORT ?? 3917);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid port");
lab({publicOrigin, design}).listen(port,"127.0.0.1",()=>console.log("Arcade API ready on loopback",port));
