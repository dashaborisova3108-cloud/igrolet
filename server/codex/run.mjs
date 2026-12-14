import {spawn} from 'node:child_process';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {routePrompt, routeSchema, checkRouteDescription} from './space-route.mjs';

export function parseTurn(stdout, validate = checkRouteDescription) {
  let thread, answer, done=false;
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const event=JSON.parse(line);
    if (event.type==='thread.started') thread=event.thread_id;
    if (event.type==='turn.failed' || event.type==='error') throw Error('Codex failed');
    if (event.type==='item.completed' && event.item.type==='agent_message') answer=event.item.text;
    if (event.type==='turn.completed') done=true;
  }
  if (!done || !answer || !thread) throw Error('Incomplete Codex session');
  const plan=JSON.parse(answer);
  if (validate !== checkRouteDescription) console.log("Arcade search:",stdout.split("\n").some(l=>l.includes('"web_search"'))?"used":"not observed");
  validate(plan);
  return {thread,plan};
}

export async function runCodex(job, signal, {schema=routeSchema, prompt=routePrompt, validate=checkRouteDescription, executable, effort="medium", search=false, model, mcp}={}) {
  const cwd=await mkdtemp(join(tmpdir(),'igrolet-'));
  try {
    await writeFile(join(cwd,'format.json'),JSON.stringify(schema));
    const env={};
    for (const name of ['PATH','SystemRoot','TEMP','TMP','USERPROFILE','HOME','LOCALAPPDATA','APPDATA','PROGRAMDATA','ProgramFiles','PATHEXT','LANG','COMSPEC','HOMEDRIVE','HOMEPATH']) {
      if(process.env[name]) env[name]=process.env[name];
    }
    const args=['exec','--ignore-user-config','--skip-git-repo-check','--sandbox','read-only',
      ...(mcp?['-c','mcp_servers.igrolet.command='+JSON.stringify(process.execPath),'-c','mcp_servers.igrolet.args='+JSON.stringify([mcp])]:[]),
      '--model',model || process.env.IGROLET_MODEL || 'gpt-6.2-sol','-c',`model_reasoning_effort="${effort}"`,
      '-c','approval_policy="never"','-c',`web_search="${search?"live":"disabled"}"`,
      ...['shell_tool','unified_exec','apps','plugins','computer_use','in_app_browser','multi_agent','image_generation','hooks'].flatMap(f=>['--disable',f]),
      '--json','--output-schema','format.json','-'];
    return await new Promise((resolve,reject)=>{
      signal.throwIfAborted();
      const p=spawn(executable || process.env.IGROLET_CODEX || 'codex',args,{cwd,env,shell:false,windowsHide:true,signal});
      let out='',diagnostic='';
      p.on('error',reject);
      p.stdin.on('error',()=>{});
      p.stdout.setEncoding('utf8').on('data',chunk=>{
        out+=chunk;
        if(out.length>1_000_000) p.kill();
      });
      p.stderr.setEncoding('utf8').on('data',chunk=>{diagnostic=(diagnostic+chunk).slice(-4096)});
      p.on('close',code=>{
        try{
          if(code!==0) {
            const message=out.split('\n').filter(l=>l.includes('"error"')).pop() || diagnostic;
            const reason=/rate.limit|quota|usage limit/i.test(message)?'quota':
              /login|unauthorized|authentication/i.test(message)?'login':
              /schema/i.test(message)?'schema':'CLI';
            throw Object.assign(Error('Codex '+reason+' (exit '+code+')'),{code:'CODEX_'+reason.toUpperCase(),stage:'model'});
          }
          if(mcp)console.log("Studio MCP:",out.includes("mcp_tool_call")?"called":"no call observed");
          resolve(parseTurn(out,validate));
        }catch(e){reject(e)}
      });
      p.stdin.end(prompt(job),'utf8');
    });
  } finally {await rm(cwd,{recursive:true,force:true,maxRetries:3}).catch(()=>{});}
}
