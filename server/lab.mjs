// Loopback only. No publishing or database.
import http from "node:http";
import { demoWalk } from "../shared/walk/walk-game.ts";
import { validateDraftInput } from "./drafts.mjs";
import { moderatePublication } from "./moderation.mjs";
import { planRules, checkedIdea } from "./rules.mjs";

export function lab({ request, design, moderate = moderatePublication } = {}) {
  let busy = false;
  const recent = new Map();
  return http.createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    const reply = (code, data) => {
      res.writeHead(code);
      res.end(JSON.stringify(data));
    };
    if (
      req.method !== "POST" ||
      req.url !== "/api/games/generate" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return reply(404, {});
    try {
      let input = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        input += part;
        if (input.length > 16384) return reply(413, {});
      }
      const body = JSON.parse(input);
      const idea = await checkedIdea(body.idea, moderate);
      if (design) {
        if (req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1):(5917|3917|5173)$/.test(req.headers.origin))
          return reply(403, {error:{message:"Открой локальную мастерскую."}});
        if (recent.has(idea)) return reply(200,{arcade:recent.get(idea)});
        if (busy) return reply(429,{error:{message:"Другая игра ещё создаётся. Попробуй через минуту."}});
        busy = true;
        try {
          const arcade = await design(idea);
          if (recent.size >= 24) recent.delete(recent.keys().next().value);
          recent.set(idea,arcade);
          return reply(200,{arcade});
        } catch (e) {
          if (e.status) throw e;
          console.warn("Codex plan unavailable:",e.message);
          return reply(503,{error:{message:"Codex не смог подготовить игру. Попробуй ещё раз."}});
        } finally {busy = false;}
      }
      const rules = await planRules(idea, { request, moderate });
      const game = { ...demoWalk, rules };
      validateDraftInput({
        idea,
        themeId: body.themeId,
        title: rules.title,
        game,
        templateId: "walk-v1",
      });
      reply(200, { game, templateId: "walk-v1" });
    } catch (e) {
      reply(e.status ?? 400, {
        error: {
          code: e.code,
          stage: e.stage,
          fields: e.fields,
          message: e.status ? e.message : "Не удалось проверить игру.",
        },
      });
    }
  });
}
