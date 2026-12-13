// Local-only API. No credentials, database, worker or art provider.
import http from "node:http";
import { demoWalk } from "../shared/walk/walk-game.ts";
import { validateDraftInput } from "./drafts.mjs";
import { moderatePublication } from "./moderation.mjs";
import { planRules, checkedIdea } from "./rules.mjs";

export function lab({ request, moderate = moderatePublication } = {}) {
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
