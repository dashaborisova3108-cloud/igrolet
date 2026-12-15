import type {ProjectGame} from '../../shared/project-game.ts';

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
export function projectDocument(plan:ProjectGame,engine:string,assets:Record<string,string>) {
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
