import {build} from '../../web/node_modules/vite/dist/node/index.js';
import {fileURLToPath} from 'node:url';
const path=p=>fileURLToPath(new URL(p,import.meta.url));
await build({
  configFile:false,root:path('../../quest-player/'),publicDir:false,
  build:{lib:{entry:path('../../quest-player/src/project-engine.ts'),name:'IgroletEngine',
    formats:['iife'],fileName:()=> 'engine.js'},
    outDir:path('../../web/public/project-runtime/'),emptyOutDir:false,minify:true}
});
