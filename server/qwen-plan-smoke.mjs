import { qwenWorkshopPlan } from "./codex/qwen-plan.mjs";
import { checkText } from "./hero-errors.mjs";
const start = Date.now();
try {
  const idea=checkText(process.argv.slice(2).join(" ").trim() || "Рыжий динозавр ищет батарейку, чтобы запустить маяк на ледяной станции.",2000);
  const plan=await qwenWorkshopPlan({idea,themeId:null});
  console.log("HYBRID_PLAN: OK");
  console.log("SECONDS:",Math.round((Date.now()-start)/1000));
  console.log("SCENES:",plan.first.title+" | "+plan.second.title);
  console.log("ITEMS:",plan.first.item+" | "+plan.second.item);
} catch(error) {
  console.log("HYBRID_PLAN:",error.code ?? error.name);
  process.exitCode=1;
}
