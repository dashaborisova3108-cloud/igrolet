import {checkShape} from './blueprint.mjs';
import {createHash} from 'node:crypto';
import {validateWalkGame} from '../../shared/walk/validate-walk-game.ts';
import {storybookFinaleGoal} from '../../shared/walk/storybook-art.ts';
import {embeddedArt, reefBeacon, reefItem, reefTarget, sceneryArt, storybookHero} from './storybook-art.mjs';
export const digest=game=>createHash('sha256').update(JSON.stringify(game)).digest('hex');

// Only validated colors, numbers and our own SVG markup reach the image decoder.
export const svg=(body,w=100,h=w)=>'data:image/svg+xml;base64,'+Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w*2}" height="${h*2}" viewBox="0 0 ${w} ${h}">${body}</svg>`).toString('base64');
const paint = (layers, textureUrl, glow = false) => {
  const shape = ({ points, fill }) => `<polygon points="${points.join(' ')}" fill="${fill}" stroke="${fill}" stroke-linejoin="round" stroke-width="1.5"/>`;
  const silhouette = layers.map(layer => shape({...layer, fill:'white'})).join('');
  const texture = embeddedArt(textureUrl);
  return svg(`<defs>
    <mask id="silhouette">${silhouette}</mask>
    <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#fff5d5" stop-opacity=".30"/>
      <stop offset=".48" stop-color="#fff7e2" stop-opacity="0"/><stop offset="1" stop-color="#172040" stop-opacity=".32"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="#ffe896" stop-opacity=".74"/><stop offset="1" stop-color="#ffcd78" stop-opacity="0"/></radialGradient>
  </defs>
  ${glow ? '<circle cx="50" cy="50" r="50" fill="url(#glow)"/>' : ''}
  ${layers.map(shape).join('')}
  <g mask="url(#silhouette)"><image href="${texture}" width="100" height="100" preserveAspectRatio="xMidYMid slice" opacity=".55" style="mix-blend-mode:soft-light"/>
    <rect width="100" height="100" fill="url(#shade)"/></g>`);
};

const bridgeByScenery = { forest: 'leaves', ice: 'ice' };
function stage(m,plan) {
  const first=!!plan;
  const platform = first
    ? {left:373, right:543, height:33, inspectLabel:plan.inspect}
    : {left:m.x-67, right:m.x+67, height:27, inspectLabel:'Подойти к уступу'};
  const art = sceneryArt(m.world.scenery, first ? 0 : 1);
  const targetArt = reefTarget(m.world.scenery, m.target);
  return {title:m.world.title,background:art.background,...(art.artMirror && {artMirror:true}),floorY:364,spawnX:139,
    platform:{...platform,image:art.platform},
    item:{id:first?'one':'two',name:m.item,x:m.x,y:m.height,
      image:reefItem(m.world.scenery,m.item) ?? paint(m.icon,art.bridgeArt)},
    target:{x:820,closedLabel:m.target,openLabel:m.activated,actionLabel:m.action,
      closedImage:targetArt?.closed ?? paint(m.destination,art.bridgeArt),
      openImage:targetArt?.open ?? paint(m.destination,art.bridgeArt,true)},
    messages:{start:m.start,carrying:m.carrying,completed:m.completed,collectTip:'Прыгни за предметом',applyTip:m.action,
      ...(first?{inspectTip:plan.inspect,revealed:plan.found,exitTip:'Иди вправо к проходу'}:{})}};
}

export function assemble(plan) {
  checkShape(plan);
  if(new Set([plan.first.world.title,plan.second.world.title,plan.finale.world.title]).size!==3 ||
    plan.first.item.toLowerCase()===plan.second.item.toLowerCase()) throw Error('Repeated mission');
  const end=plan.finale;
  const scenery = end.world.scenery;
  const story = [plan.goal, end.world.title, end.win].join(' ');
  const art = sceneryArt(scenery, 2, story);
  const goalArt = storybookFinaleGoal(art.background, story) ?? reefBeacon(scenery, story) ?? paint(end.home,art.bridgeArt);
  const technical = scenery === 'orbit' || scenery === 'city';
  const glowItem = scenery === 'forest' ? undefined : {
    name: technical ? 'Элемент питания' : 'Светящийся кристалл',
    image: paint(technical ? [
      {fill:'#26445D', points:[22,16,70,16,78,26,78,82,69,90,31,90,22,82]},
      {fill:'#65D7CC', points:[30,31,70,31,70,71,30,71]},
      {fill:'#FFE0A0', points:[41,38,64,38,51,50,59,50,39,65,46,53,37,53]},
    ] : [
      {fill:'#C77463', points:[50,9,83,41,73,71,50,92,27,71,17,41]},
      {fill:'#F4BA87', points:[50,9,59,40,50,92,35,43]},
      {fill:'#FFF0AD', points:[50,9,59,40,35,43]},
    ], art.bridgeArt, true),
  };
  const game={version:1,title:plan.title,goal:plan.goal,hero:storybookHero(plan.hero,svg),
    stages:[stage(plan.first,plan),stage(plan.second),{kind:'lake',title:end.world.title,
      background:art.background,
      bridge:bridgeByScenery[scenery] ?? 'stones',
      ...(glowItem && {glowItem}),
      bridgeArt:art.bridgeArt,...(art.alternateBridgeArt && {alternateBridgeArt:art.alternateBridgeArt}),
      goalArt,
      win:end.win}]};
  const validation=validateWalkGame(game);
  if(!validation.ok) throw Error(validation.code+' '+validation.path);
  return game;
}
