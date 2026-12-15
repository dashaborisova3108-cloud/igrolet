import Ajv from 'ajv';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { lookSchema, defaultLook } from '../../shared/director-look.mjs';
import { runCodex } from '../codex/run.mjs';
import { model } from './compiler.mjs';

export const validLook = new Ajv().compile(lookSchema);
export async function designHeroLook(game, request, signal = AbortSignal.timeout(60000)) {
  const bin=join(process.env.APPDATA??'','npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe');
  const current=game.heroLook??defaultLook;
  const {plan}=await runCodex(null,signal,{
    model, schema:lookSchema, effort:'low', search:false,
    executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined),
    validate: v=>{if(!validLook(v))throw Error('Invalid hero appearance')},
    prompt:()=>[
      'Ты редактор внешности героя детской игры. Возвращай только JSON по схеме, без кода.',
      'Меняй только запрошенные свойства. Не меняй вид героя, сцену или правила. Сохрани незатронутые свойства из current.',
      'Поля: color — цвет героя либо original, accent — цвет аксессуара, accessory — один аксессуар (none = снять), width/height — множители силуэта.',
      'Если запрос в основном невозможно выполнить этими средствами (например, превратить героя в другое существо, изменить движения или фон), верни applied=false. Не подменяй запрос другим действием.',
      JSON.stringify({title:game.design.title,hero:game.design.visual?.hero,current,request}),
    ].join('\n'),
  });
  return plan;
}
