window.runCatalogueHistoryAvatarTests=async()=>{
  const checks=[],copy=value=>JSON.parse(JSON.stringify(value));
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const catalogue=new WineCatalogue([],{getItem:()=>null,setItem:()=>{}});
  let orderedBy,limit,callback,cancelledCallback,offCount=0,historyError,updates=[],canRead=true;
  const entries=Object.fromEntries(Array.from({length:105},(_,i)=>['audit-'+String(i).padStart(3,'0'),{at:i,action:'hide'}]));
  const query={
    orderByChild(field){orderedBy=field;return this;},
    limitToLast(count){limit=count;return this;},
    on(type,success,error){callback=success;cancelledCallback=error;},
    off(type,success){assert(type==='value'&&success===callback,'History removes only its own value callback');offCount++;}
  };
  const watch=()=>catalogue.watchHistory(query,{canRead:()=>canRead,
    onChange:items=>updates.push(items),onError:error=>historyError=error});
  watch();
  assert(orderedBy==='at'&&limit===100,'Private history requests only the latest 100 by server timestamp');
  callback({val:()=>Object.fromEntries(Object.entries(entries).slice(-100))});
  assert(updates[0].length===100&&updates[0][0].at===104&&updates[0].at(-1).at===5,
    'The recent history window is sorted newest first');
  const late=callback;catalogue.stopHistory();
  late({val:()=>entries});
  assert(updates.length===1&&offCount===1,'Detached history callbacks cannot repopulate cleared manager data');
  watch();canRead=false;callback({val:()=>entries});
  assert(updates.length===1,'Lost manager access prevents further history delivery');
  canRead=true;cancelledCallback(new Error('PERMISSION_DENIED'));
  assert(historyError?.message==='PERMISSION_DENIED','History permission errors are surfaced separately from catalogue state');
  catalogue.stopHistory();
  class SharedAvatarRef{
    constructor(){this.data={};this.listeners=new Set();this.queue=Promise.resolve();this.transactions=0;}
    on(type,callback){this.listeners.add(callback);callback({val:()=>copy(this.data)});}
    off(type,callback){this.listeners.delete(callback);}
    transaction(update,completion,applyLocally){
      assert(applyLocally===false,'Avatar transactions suppress optimistic ownership rendering');
      const task=this.queue.then(async()=>{
        this.transactions++;
        const next=update(copy(this.data));
        if(next===undefined)return {committed:false};
        const resolve=value=>value?.['.sv']==='timestamp'?1794900000000:value&&typeof value==='object'
          ?Object.fromEntries(Object.entries(value).map(([key,value])=>[key,resolve(value)])):value;
        this.data=resolve(next);
        for(const callback of this.listeners)callback({val:()=>copy(this.data)});
        return {committed:true};
      });
      this.queue=task.catch(()=>{});return task;
    }
  }
  const ref=new SharedAvatarRef(),errors=[];
  let allowed=true;
  const make=uid=>new WineManagerAvatars(ref,{canUse:()=>allowed,
    getActor:async()=>({uid,displayName:uid==='marco'?'Marco':'Other',email:uid+'@example.test'}),
    onChange:()=>{},onError:error=>errors.push(error)});
  const a=make('marco'),b=make('other');
  assert(Object.keys(ref.data).length===0&&ref.transactions===0,'Opening manager mode never auto-claims the default wolf');
  const race=await Promise.allSettled([a.use('dragon'),b.use('dragon')]);
  assert(race.filter(result=>result.status==='fulfilled').length===1&&ref.data.dragon.uid==='marco',
    'Simultaneous claims of one free avatar have exactly one winner');
  assert(race[1].reason.message.includes('already in use'),'An occupied avatar fails explicitly without stealing');
  await b.use('wheel');
  const before=copy(ref.data);
  let failed=false;try{await a.use('wheel');}catch(error){failed=true;}
  assert(failed&&JSON.stringify(ref.data)===JSON.stringify(before),'A failed switch preserves both the old avatar and the other owner');
  await a.use('wolf');
  assert(!ref.data.dragon&&ref.data.wolf.uid==='marco'&&ref.data.wheel.uid==='other',
    'Successful switching releases the previous claim and preserves other owners atomically');
  assert(ref.data.wolf.displayName==='Marco'&&typeof ref.data.wolf.at==='number',
    'Avatar ownership retains authenticated display identity and server time');
  const transactions=ref.transactions;
  assert(await a.use('wolf')===false&&ref.transactions===transactions+1,'Reselecting an owned avatar is a harmless no-op');
  allowed=false;failed=false;try{await a.use('dragon');}catch(error){failed=true;}
  assert(failed&&ref.transactions===transactions+1,'Disconnected or locked managers cannot start an avatar switch');
  const listener=a.listener;a.disconnect();listener({val:()=>({dragon:before.dragon})});
  assert(!a.ready&&Object.keys(a.avatars).length===0,'A disconnected avatar subscription cannot restore private ownership data');
  b.disconnect();
  assert(ref.listeners.size===0&&errors.length===0,'Avatar listeners are cleaned up without affecting other owners');
  return {passed:checks.length,checks};
};
