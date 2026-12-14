import { createServer } from "vite";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { lab } from "../server/lab.mjs";

const fixtures = process.argv.includes("--fixtures");
const arcade = !fixtures && !process.argv.includes("--qwen");
const api = lab(
  fixtures ? (await import("../server/lab-fixtures.mjs")).mock : arcade ? {design:(await import(process.argv.includes("--arcade") ? "../server/arcade.mjs" : process.argv.includes("--classic") ? "../server/studio/generate.mjs" : "../server/studio/director.mjs")).design} : {},
);
api.listen(3917, "127.0.0.1");
await once(api, "listening");
try {
  const web = await createServer({
    root: fileURLToPath(new URL(".", import.meta.url)),
    mode: "lab",
    server: { host: "127.0.0.1", port: 5917, strictPort: true },
  });
  await web.listen();
  console.log(
    fixtures
      ? "Только тестовые примеры"
      : arcade ? "Codex • локальная модерация • игровые действия" : "Qwen • локальная модерация • без Codex",
  );
  web.printUrls();
} catch (error) {
  api.close();
  throw error;
}
