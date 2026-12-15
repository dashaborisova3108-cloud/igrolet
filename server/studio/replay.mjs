import {targetMs} from './pacing.mjs';
import {begin,move,won,solve,stepMs} from '../../shared/studio.ts';
export function verifyReplay(c,record){
  if(c.id!==record.id||!Array.isArray(record.trace)||record.trace.length!==c.rooms.length)throw Error('Неполное прохождение');
  let steps=0,minSteps=0;
  for(const [i,r] of c.rooms.entries()){
    const trace=record.trace[i];
    if(typeof trace!=='string'||!/^[0123]+$/.test(trace))throw Error('Запись карты повреждена');
    let state=begin(r);
    for(const dir of trace){
      if(won(r,state))throw Error('Движение после победы');
      const next=move(r,state,[-r.width,-1,r.width,1][Number(dir)]);
      if(next===state)throw Error('Невозможный шаг');
      state=next;steps++;
    }
    if(!won(r,state))throw Error('Карта не пройдена');
    minSteps+=solve(r).length;
  }
  if(minSteps*stepMs<targetMs||minSteps*stepMs!==c.minimumMs)throw Error('Неверная продолжительность');
  return {status:'route_verified',minimumMs:minSteps*stepMs,movementMs:steps*stepMs,realTimeVerified:false};
}
