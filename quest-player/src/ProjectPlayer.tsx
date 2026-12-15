import {useEffect,useRef,useState} from 'react';
import {projectAssets,validProject,type ProjectGame} from '../../shared/project-game';

type Bridge = {root:HTMLElement; assets:Record<string,string>; title:string; mode:string;
  ready:()=>void; finish:(message:string)=>void};
declare global { interface Window { Game:Bridge } }

// Serialized into the sandbox. This function must not close over application state.
function bootstrap(data:{assets:Record<string,string>;title:string;mode:string}) {
  const send=(type:string)=>parent.postMessage({channel:'igrolet-project',type},'*');
  const root=document.getElementById('game-root')!;
  window.Game={root,assets:data.assets,title:data.title,mode:data.mode,
    ready:()=>send('ready'),
    finish:(message:string)=>{
      const panel=document.createElement('div');
      panel.style.cssText='position:absolute;inset:0;display:grid;place-content:center;background:#17172cbb;z-index:10000;color:white;text-align:center;padding:24px;font:700 20px system-ui';
      const text=document.createElement('p');text.textContent=message;
      const button=document.createElement('button');button.textContent='Сыграть ещё раз';
      button.style.cssText='padding:14px 22px;border:0;border-radius:16px;background:#ffce55;color:#242039;font:700 18px system-ui;cursor:pointer';
      button.onclick=()=>send('restart');panel.append(text,button);root.append(panel);
    }};
  window.addEventListener('error',()=>send('error'));
  window.addEventListener('unhandledrejection',()=>send('error'));
}
const escapeScript=(s:string)=>s.replace(/<\/script/gi,'<\\/script');
const json=(value:unknown)=>JSON.stringify(value).replace(/</g,'\\u003c');
const script=(s:string)=>'<script>'+escapeScript(s)+'</script>';
function dataUrl(blob:Blob):Promise<string> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
  });
}
async function loadProject(plan:ProjectGame,signal:AbortSignal) {
  const fetchOk=async(path:string)=>{
    const response=await fetch(path,{signal});
    if(!response.ok) throw Error('Не удалось загрузить ресурсы игры');
    return response;
  };
  const [engine,entries]=await Promise.all([
    fetchOk('/project-runtime/engine.js').then(r=>r.text()),
    Promise.all(plan.assets.map(async id=>[id,await dataUrl(await (await fetchOk(projectAssets[id].path)).blob())] as const))
  ]);
  const assets=Object.fromEntries(entries);
  const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'";
  return '<!doctype html><html lang="ru"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
    '<style>html,body,#game-root{width:100%;height:100%;margin:0;overflow:hidden}*{box-sizing:border-box}body{background:#202038}canvas{display:block;touch-action:none}'+
    plan.files['style.css']+'</style></head><body><main id="game-root"></main>'+
    script(engine)+script('('+bootstrap.toString()+')('+json({assets,title:plan.title,mode:plan.mode})+');')+
    ['world.js','mechanics.js','ui.js','game.js'].map(n=>script(plan.files[n as keyof typeof plan.files])).join('')+
    '</body></html>';
}
export function ProjectPlayer({plan,onBack}:{plan:ProjectGame;onBack:()=>void}) {
  const frame=useRef<HTMLIFrameElement>(null);
  const [html,setHtml]=useState('');
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    setHtml('');setError('');setReady(false);
    if(!validProject(plan)){setError('Игра повреждена.');return ()=>controller.abort();}
    loadProject(plan,controller.signal).then(result=>{if(!controller.signal.aborted)setHtml(result);})
      .catch(()=>{if(!controller.signal.aborted)setError('Не удалось загрузить ресурсы игры.');});
    return ()=>controller.abort();
  },[plan,attempt]);
  useEffect(()=>{
    const receive=(event:MessageEvent)=>{
      if(event.source!==frame.current?.contentWindow || event.data?.channel!=='igrolet-project')return;
      if(event.data.type==='ready')setReady(true);
      if(event.data.type==='error')setError('Игра столкнулась с ошибкой при запуске.');
      if(event.data.type==='restart')setAttempt(n=>n+1);
    };
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[]);
  useEffect(()=>{
    if(!html || ready || error)return;
    const timer=window.setTimeout(()=>setError('Игра не завершила запуск.'),45000);
    return ()=>window.clearTimeout(timer);
  },[html,ready,error]);
  return <section style={{height:'100dvh',display:'flex',flexDirection:'column',background:'#201b34',color:'#fff'}}>
    <header style={{display:'flex',alignItems:'center',gap:12,padding:'8px 12px',background:'#29223d',flexShrink:0}}>
      <button type="button" onClick={onBack} style={{borderRadius:14,padding:'9px 14px'}}>← Назад</button>
      <strong style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{plan.title}</strong>
      <button type="button" onClick={()=>setAttempt(n=>n+1)} style={{borderRadius:14,padding:'9px 12px'}}>↻</button>
    </header>
    {error ? <div role="alert" style={{margin:'auto',textAlign:'center',padding:20}}>
      <p>{error}</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>Попробовать снова</button>
    </div> : html ? <iframe key={attempt} ref={frame} title={plan.title} sandbox="allow-scripts"
      srcDoc={html} onLoad={()=>frame.current?.focus()}
      style={{width:'100%',flex:1,minHeight:0,border:0,display:'block'}} /> :
      <p role="status" style={{margin:'auto'}}>Загружаем игру…</p>}
  </section>;
}
