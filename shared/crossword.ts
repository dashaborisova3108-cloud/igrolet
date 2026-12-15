// One horizontal word and two vertical entries at distinct, non-adjacent crossings.
export function crosswordLayout(words:string[]) {
  for (const [main,upper,lower] of [[0,1,2],[1,0,2],[2,0,1]]) {
    const across=words[main];
    for(let x=0;x<across.length;x++) for(let y=x+2;y<across.length;y++) {
      for(const [a,b] of [[upper,lower],[lower,upper]]) {
        const ai=words[a].indexOf(across[x]), bi=words[b].indexOf(across[y]);
        if(ai<0 || bi<0)continue;
        const row=Math.max(ai,bi);
        return [
          {index:main,x:0,y:row,dx:1,dy:0},
          {index:a,x,y:row-ai,dx:0,dy:1},
          {index:b,x:y,y:row-bi,dx:0,dy:1}
        ];
      }
    }
  }
  return null;
}
