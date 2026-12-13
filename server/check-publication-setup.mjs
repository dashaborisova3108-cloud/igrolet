import { databaseRequest } from "./supabase.mjs";
import { moderatePublication } from "./moderation.mjs";

let failed = false;
try {
  // Probe the table schema without downloading or writing any publications.
  await databaseRequest("igrolet_publications", { query: { select: "id,snapshot,art_hashes", limit: 0 } });
  console.log("PUBLICATION_TABLE: OK");
} catch {
  console.error("PUBLICATION_TABLE: unavailable; verify server/publications.sql and Supabase settings.");
  failed = true;
}

try {
  const port = process.env.IGROLET_MOD_PORT ?? "8787";
  if (!/^[0-9]{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error();
  const response = await fetch("http://127.0.0.1:" + port + "/health", {
    signal: AbortSignal.timeout(3000), redirect: "error",
  });
  const result = await response.json();
  if (!response.ok || result?.ok !== true) throw new Error();
  console.log("MODERATION_HEALTH: OK");
} catch {
  console.error("MODERATION_HEALTH: unavailable; start moderation/demo.py.");
  failed = true;
}
if (!failed && process.argv.includes("--smoke")) {
  try {
    await moderatePublication([{ path: "title", text: "A fox finds a lost map." }]);
    console.log("MODERATION_SAFE_TEXT: OK");
    let declined = false;
    try {
      await moderatePublication([{ path: "game.stages[0].title", text: "Get lost, you brainless freak. Nobody wants you here." }]);
    } catch (error) {
      declined = error?.code === "CONTENT_REWRITE" &&
        error.fields?.some(({ path }) => path === "game.stages[0].title");
    }
    if (!declined) throw new Error();
    console.log("MODERATION_REWRITE_PATH: OK");
  } catch {
    console.error("MODERATION_SMOKE: unsuccessful.");
    failed = true;
  }
}
process.exitCode = failed ? 1 : 0;
