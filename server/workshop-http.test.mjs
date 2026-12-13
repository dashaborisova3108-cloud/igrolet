import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { test } from "node:test";

test("the private workshop gates creation, moderates ideas and polls separately from Yoda", async () => {
  const idea = "Лисёнок ищет оазис в Сахаре";
  const invite = "a".repeat(48);
  const originalFetch = globalThis.fetch;
  const originalCreate = http.createServer;
  const settings = { GENERATION_MODE:"qwen-codex", IGROLET_CREATE_KEY:invite, IGROLET_MOD_PORT:"8787",
    IGROLET_YODA_ROUTES:"0", SUPABASE_URL:"https://test.supabase.co", SUPABASE_SERVICE_ROLE_KEY:"test-only" };
  const oldSettings = Object.fromEntries(Object.keys(settings).map(key => [key,process.env[key]]));
  Object.assign(process.env,settings);
  const outgoing = [];
  let decision = "rewrite", server;
  try {
    http.createServer = (...args) => {
      server = originalCreate(...args);
      const listen = server.listen.bind(server);
      server.listen = (_port, host, callback) => listen(0, host, callback);
      return server;
    };
    globalThis.fetch = async (input, options) => {
      const url = new URL(input);
      outgoing.push(url.pathname);
      if (url.href === "http://127.0.0.1:8787/moderate") {
        assert.deepEqual(JSON.parse(options.body),{fields:[{path:"idea",text:idea}]});
        return Response.json({allowed:decision === "allow",results:[{path:"idea",decision}]});
      }
      if (url.origin === "https://test.supabase.co" && url.pathname === "/rest/v1/drafts") return Response.json([]);
      if (url.href === "http://127.0.0.1:11434/api/chat") {
        const input = JSON.parse(options.body);
        assert.equal(input.model,"qwen3:4b");
        assert.equal(JSON.parse(input.messages[1].content).idea,idea);
        return new Response(null,{status:503});
      }
      throw new Error("Unplanned outgoing request");
    };
    await import("./index.mjs");
    if (!server.listening) await once(server,"listening");
    const api = "http://127.0.0.1:" + server.address().port;
    const post = (path, key, body = {idea,templateId:"walk-v1"}) => originalFetch(api + path,{
      method:"POST", headers:{"Content-Type":"application/json",...(key && {"X-Igrolet-Create":key})},
      body:JSON.stringify(body),
    });
    const health = await (await originalFetch(api + "/api/health")).json();
    assert.equal(health.mode,"qwen-codex");
    for (const path of ["/api/games/generate","/api/heroes/generate"]) {
      const response = await post(path);
      assert.equal(response.status,401);
      assert.equal((await response.json()).error.code,"WORKSHOP_INVITE_REQUIRED");
    }
    for (const path of ["/api/backgrounds/generate","/api/items/generate"]) {
      const response = await post(path,invite);
      assert.equal(response.status,503);
      assert.equal((await response.json()).error.code,"ART_DISABLED");
    }
    assert.deepEqual(outgoing,[]);
    const refused = await post("/api/games/generate",invite);
    assert.equal(refused.status,422);
    assert.deepEqual(outgoing,["/moderate"]);
    decision = "allow";
    const response = await post("/api/games/generate",invite);
    assert.equal(response.status,202);
    const {jobId} = await response.json();
    const wrong = await originalFetch(api + "/api/workshop/jobs/" + jobId);
    assert.equal(wrong.status,401);
    const yoda = await originalFetch(api + "/api/jobs/" + jobId);
    assert.equal((await yoda.json()).error.code,"YODA_DISABLED");
    let state;
    for (let i=0;i<50;i++) {
      const job = await originalFetch(api + "/api/workshop/jobs/" + jobId,{headers:{"X-Igrolet-Create":invite}});
      state = await job.json();
      if (state.status === "failed") break;
      await new Promise(resolve => setTimeout(resolve,10));
    }
    assert.equal(state.status,"failed");
    assert.match(state.message,/Qwen/);
    assert.deepEqual(outgoing,["/moderate","/moderate","/rest/v1/drafts","/api/chat"]);
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    http.createServer = originalCreate;
    globalThis.fetch = originalFetch;
    for (const [key,value] of Object.entries(oldSettings)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
