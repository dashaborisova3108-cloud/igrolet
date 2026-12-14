const sections={
 text:['Уточняем подписи','Не удалось согласовать текст игры с модератором.'],
 art:['Исправляем графику','Не удалось проверить графику игры.'],
 play:['Исправляем прохождение','Не удалось подтвердить прохождение игры.'],
 format:['Исправляем структуру','Не удалось проверить структуру игры.']
};

function classify(error){
 if(error.code==='CONTENT_REWRITE')return 'text';
 if(error.code==='SIMULATION'||/^Repeated game code/.test(error.message))return 'play';
 if(/profile|silhouette|geometry|asset names|dimension mismatch/i.test(error.message))return 'art';
 return 'format';
}

// Never return an unchecked draft, including after the last repair.
export async function repair(plan,signal,progress,check,fix){
 const left={text:2,art:2,play:2,format:1};
 for(;;){
   signal.throwIfAborted();
   progress('Проверяем текст, управление и прохождение глав');
   try{return await check(plan)}
   catch(error){
     if(error.code&& !['CONTENT_REWRITE','SIMULATION'].includes(error.code))throw error;
     const part=classify(error);
     const [label,message]=sections[part];
     console.info('Studio correction',part,error.code||'design',error.fields?.map(f=>f.path)??'');
     if(!left[part]-- || (part==='text'&&!error.fields?.length)){
       throw Object.assign(Error(message+' Идея сохранена. Можно попробовать ещё раз.'),{
         status:422,stage:'model',code:part==='play'?'PLAYTEST_FAILED':'STUDIO_'+part.toUpperCase()+'_FAILED'
       });
     }
     progress(label);
     plan=await fix[part](plan,error);
   }
 }
}
