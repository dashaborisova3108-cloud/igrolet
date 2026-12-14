// Standalone lab or same-origin private preview. Only the local lab can edit and publish.
import {serveStudio,saveProject} from "./studio/package.mjs";
import {randomUUID} from "node:crypto";
import http from "node:http";
import {projectHttp} from "./studio/project-http.mjs";
import {publicationHttp} from "./publication-http.mjs";
import { demoWalk } from "../shared/walk/walk-game.ts";
import { validateDraftInput } from "./drafts.mjs";
import { moderatePublication } from "./moderation.mjs";
import { planRules, checkedIdea } from "./rules.mjs";

export function lab(options) {
  return http.createServer(labHandler(options));
}

export function labHandler({ request, design, localPlanner, publicOrigin, projectOptions, moderate = moderatePublication } = {}) {
  let busy = false;
  const studioProject=projectHttp({...projectOptions,moderate,local:!!design&&!publicOrigin});
  const jobs=new Map();

  return async (req, res) => {
    if (await studioProject(req,res)) return;
    if (!publicOrigin && req.method==="GET" && await publicationHttp(req,res,new URL(req.url,"http://localhost").pathname)) return;
    if((design || localPlanner) && req.method==="GET" && req.url.startsWith('/api/studio/jobs/')){
      const job=jobs.get(req.url.slice('/api/studio/jobs/'.length));
      // A completed job can have a failed outcome. Returning an HTTP gateway
      // error here lets reverse proxies replace that outcome with their HTML.
      const failed=localPlanner && job && job.status>=400;
      res.writeHead(failed?200:(job?.status??404),{'Content-Type':'application/json','Cache-Control':'no-store'});
      const outcome=failed ? {state:'failed',error:job.data.error} : job?.data;
      res.end(JSON.stringify(outcome??{error:{message:'Задание не найдено. Проверь, работает ли мастерская.'}}));
      return;
    }
    if (design && serveStudio(req,res)) return;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const reply = (code, data) => {
      res.writeHead(code);
      res.end(JSON.stringify(data));
    };
    if (publicOrigin && req.method==="GET" && req.url==="/healthz") return reply(200,{ok:true,mode:"arcade"});
    if (publicOrigin && req.headers.origin !== publicOrigin)
      return reply(403,{error:{message:"Открой мастерскую на её основном адресе."}});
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
      const rulesGame = async (planner, phase) => {
        const rules = await planner(idea, { request, moderate, phase });
        const game = { ...demoWalk, rules };
        validateDraftInput({ idea, themeId: body.themeId, title: rules.title, game, templateId: "walk-v1" });
        return { game, templateId: "walk-v1" };
      };
      if (design || localPlanner) {
        if (!publicOrigin && req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1):(5917|3917|5173)$/.test(req.headers.origin))
          return reply(403, {error:{message:"Открой локальную мастерскую."}});
        if (busy) return reply(429,{error:{message:"Другая игра ещё создаётся. Попробуй через минуту."}});
        if(body.asyncStudio===true){
          if(localPlanner && jobs.size>=64)jobs.delete(jobs.keys().next().value);
          const id=randomUUID(),job={status:202,data:{phase:"Продумываем игру"}};
          jobs.set(id,job);
          busy=true;
          reply(202,{studioJob:id});
          try{
            const progress = phase => { job.data = {phase}; };
            if (localPlanner) {
              job.data = await rulesGame(localPlanner, progress);
              job.status = 200;
              return;
            }
            const result=await design(idea,progress);
            const data=result.rooms||result.kind==='director'?{campaign:result}:{arcade:result};
            if(data.campaign)saveProject(result);
            job.data=data;job.status=200;
          }catch(e){
            console.warn("Studio job stopped",e.stage??'studio',e.code??e.name);
            const hints={
              CODEX_QUOTA:"У мастерской закончился лимит генерации. Идея сохранена в поле.",
              CODEX_LOGIN:"Мастерской нужно восстановить вход в Codex.",
              CODEX_SCHEMA:"Мастерская не смогла согласовать формат игры.",
              ABORT_ERR:"Время создания истекло. Попробуй ещё раз."
            };
            job.status=e.status??503;
            job.data={error:{message:e.status?e.message:(hints[e.code]??"Не удалось завершить генерацию. Твоя идея сохранена."),stage:e.stage,code:e.code,fields:e.fields}};
          }finally{
            busy=false;setTimeout(()=>jobs.delete(id),1200000).unref();
          }
          return;
        }
        if (localPlanner) return reply(400,{error:{message:"Обнови страницу мастерской."}});
        busy = true;
        try {
          const arcade = await design(idea);
          const data=arcade.rooms||arcade.kind==="director" ? {campaign:arcade}:{arcade};
          if(data.campaign)saveProject(arcade);
          return reply(200,data);
        } catch (e) {
          if (e.status) throw e;
          console.warn("Codex plan unavailable:",e.message);
          return reply(503,{error:{message:"Codex не смог подготовить игру. Попробуй ещё раз."}});
        } finally {busy = false;}
      }
      reply(200, await rulesGame(planRules));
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
  };
}
