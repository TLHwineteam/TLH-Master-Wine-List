/* Deterministic expression-level regression checks; not a Firebase emulator. */
window.runCatalogueRuleTests=async()=>{
  const rules=(await (await fetch('../docs/firebase-catalogue.rules.json')).json()).rules;
  const checks=[],copy=value=>JSON.parse(JSON.stringify(value)),now=1794900000000;
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const read=(tree,path)=>path.reduce((value,key)=>value?.[key],tree)??null;
  class Snapshot{
    constructor(tree,path=[]){this.tree=tree;this.path=path;}
    val(){return read(this.tree,this.path);}
    exists(){return this.val()!==null;}
    child(path){return new Snapshot(this.tree,[...this.path,...String(path).split('/')]);}
    parent(){return new Snapshot(this.tree,this.path.slice(0,-1));}
    hasChildren(keys){return keys.every(key=>this.child(key).exists());}
    isString(){return typeof this.val()==='string';}
    isBoolean(){return typeof this.val()==='boolean';}
    isNumber(){return typeof this.val()==='number'&&Number.isFinite(this.val());}
  }
  const actor={uid:'marco',displayName:'Marco',email:'marco@example.test'};
  const other={uid:'other',displayName:'Other manager',email:'other@example.test'};
  const authFor=value=>value?{uid:value.uid,token:{name:value.displayName,email:value.email}}:null;
  const apply=(tree,paths)=>{
    const result=copy(tree);
    const resolve=value=>value?.['.sv']==='timestamp'?now:value&&typeof value==='object'
      ?Object.fromEntries(Object.entries(value).map(([key,value])=>[key,resolve(value)])):value;
    for(const [path,value] of Object.entries(paths)){
      const parts=path.split('/'),last=parts.pop();let target=result;
      for(const part of parts)target=target[part]||(target[part]={});
      if(value===null)delete target[last];else target[last]=resolve(value);
    }
    return result;
  };
  const evaluate=(expression,oldTree,newTree,path,auth,variables={},query={})=>{
    if(typeof expression==='boolean')return expression;
    const args={auth,root:new Snapshot(oldTree),data:new Snapshot(oldTree,path),
      newData:new Snapshot(newTree,path),now,query,...variables};
    return Function(...Object.keys(args),`return (${expression.replaceAll('.matches(','.match(')});`)(...Object.values(args));
  };
  const childRule=(rule,key)=>{
    if(rule[key])return [rule[key],{}];
    const wildcard=Object.keys(rule).find(key=>key.startsWith('$'));
    return wildcard?[rule[wildcard],{[wildcard]:key}]:[{},{}];
  };
  const allowed=(tree,paths,actorValue=actor)=>{
    allowed.failure='';
    const next=apply(tree,paths),auth=authFor(actorValue),changed=Object.keys(paths);
    try{
      for(const path of changed){
        let rule=rules,prefix=[],variables={},granted=evaluate(rule['.write']??false,tree,next,[],auth);
        for(const key of path.split('/')){
          const [child,bindings]=childRule(rule,key);rule=child;Object.assign(variables,bindings);prefix.push(key);
          if('.write' in rule)granted=granted||evaluate(rule['.write'],tree,next,prefix,auth,variables);
        }
        if(!granted){allowed.failure='Write denied at '+path;return false;}
      }
      const validate=(rule,path=[],variables={})=>{
        const name=path.join('/');
        if(!changed.some(change=>!name||change===name||change.startsWith(name+'/')||name.startsWith(change+'/')))return true;
        if(read(next,path)===null)return true;
        if('.validate' in rule&&!evaluate(rule['.validate'],tree,next,path,auth,variables)){
          allowed.failure='Validation denied at '+name;return false;
        }
        const value=read(next,path);
        if(value&&typeof value==='object'){
          for(const key of Object.keys(value)){
            const [child,bindings]=childRule(rule,key);
            if(!validate(child,[...path,key],{...variables,...bindings}))return false;
          }
        }
        return true;
      };
      return validate(rules);
    }catch(error){throw new Error(`Rule expression failed: ${error.message}`);}
  };
  const readable=(tree,path,actorValue,query={})=>{
    const auth=authFor(actorValue);let rule=rules,variables={},prefix=[];
    let granted=evaluate(rule['.read']??false,tree,tree,[],auth,variables,query);
    for(const key of path.split('/')){
      const [child,bindings]=childRule(rule,key);rule=child;Object.assign(variables,bindings);prefix.push(key);
      if('.read' in rule)granted=granted||evaluate(rule['.read'],tree,tree,prefix,auth,variables,query);
    }
    return granted;
  };
  const legacy={catalogueManagers:{marco:true,other:true},wineCatalogue:{v1:{
    updatedAt:now-1000,changes:{legacy:{key:'old',hidden:true,deleted:false}},
    additions:{old:{categoryId:'c10',sectionName:'France',item:{catalogueId:'old',section:'France',
      v:'NV',name:'Old wine',nameZh:'舊酒',price:'$10',priceZh:'$10'}}}
  }}};
  const item={section:'France',v:'2020',name:'A wine',nameZh:'葡萄酒',price:'$100',priceZh:'$100'};
  const event=(action='hide',id='change',auditId='audit-1')=>{
    const addition=action==='add',targetType=addition?'additions':'changes',key=addition?id:'listing-key';
    const snapshotItem=addition?{...item,catalogueId:id}:copy(item);
    return {
      [`wineCatalogue/v1/${targetType}/${id}`]:addition
        ?{categoryId:'c10',sectionName:'France',item:snapshotItem,auditId}
        :{key,hidden:action==='hide',deleted:action==='delete',auditId},
      'wineCatalogue/v1/updatedAt':{'.sv':'timestamp'},'wineCatalogue/v1/lastAuditId':auditId,
      [`wineCatalogue/auditV1/${auditId}`]:{action,key,targetId:id,targetType,at:{'.sv':'timestamp'},actor:copy(actor),
        category:{id:'c10',title:'Test',titleZh:''},section:{name:'France',nameZh:''},item:snapshotItem}
    };
  };
  const hide=event();
  assert(allowed(legacy,hide),'Legacy state without history accepts its first atomically audited hide: '+allowed.failure);
  const legacyDescription=copy(hide);
  legacyDescription['wineCatalogue/auditV1/audit-1'].item={...item,v:'',nameZh:'',priceZh:''};
  assert(allowed(legacy,legacyDescription),'Legacy descriptions without vintage or translated prices remain auditable');
  const hidden=apply(legacy,hide),restore=event('restore','change','audit-2');
  assert(allowed(hidden,restore),'A matching audited restore is allowed');
  const restored=apply(hidden,restore),deletion=event('delete','change','audit-3');
  assert(allowed(restored,deletion),'A matching audited delete is allowed');
  assert(allowed(legacy,event('add','added-1')),'A bilingual add and matching audit snapshot are allowed');
  const missing=copy(hide);delete missing['wineCatalogue/auditV1/audit-1'];
  assert(!allowed(legacy,missing),'An item change without its audit is denied');
  for(const [field,value] of [['targetId','another-entry'],['key','another-listing'],['action','restore']]){
    const mismatched=copy(hide);mismatched['wineCatalogue/auditV1/audit-1'][field]=value;
    assert(!allowed(legacy,mismatched),`An audit companion with mismatched ${field} is denied`);
  }
  const orphan=copy(hide);delete orphan['wineCatalogue/v1/changes/change'];
  assert(!allowed(legacy,orphan),'An orphan audit without its mutation is denied');
  const metadata=copy(hide);delete metadata['wineCatalogue/v1/lastAuditId'];
  assert(!allowed(legacy,metadata),'A mutation without the matching last audit pointer is denied');
  for(const [field,value] of [['uid','other'],['displayName','Forged name'],['email','forged@example.test']]){
    const forged=copy(hide);forged['wineCatalogue/auditV1/audit-1'].actor[field]=value;
    assert(!allowed(legacy,forged),`Forged actor ${field} is denied`);
  }
  const time=copy(hide);time['wineCatalogue/auditV1/audit-1'].at=now-1;
  assert(!allowed(legacy,time),'A client-supplied historical audit time is denied');
  const snapshotMismatch=event('add','added-1');
  snapshotMismatch['wineCatalogue/auditV1/audit-1'].item=copy(snapshotMismatch['wineCatalogue/auditV1/audit-1'].item);
  snapshotMismatch['wineCatalogue/auditV1/audit-1'].item.name='Not the added item';
  assert(!allowed(legacy,snapshotMismatch),'An add with a mismatched item snapshot is denied');
  assert(!allowed(hidden,{'wineCatalogue/auditV1/audit-1/action':'delete'}),'An existing log cannot be edited');
  assert(!allowed(hidden,{'wineCatalogue/auditV1/audit-1':null}),'An existing log cannot be deleted');
  assert(!allowed(hidden,{'wineCatalogue/v1/changes/change':null}),'An item marker cannot be silently removed');
  assert(!allowed(hidden,hide),'A previously used audit identifier cannot be reused');
  assert(!allowed(apply(restored,deletion),event('restore','change','audit-4')),'Deleted markers cannot be restored by a forged client');
  assert(!allowed(legacy,hide,null),'Anonymous catalogue writes are denied');
  assert(!allowed(legacy,hide,{uid:'unlisted',displayName:'No',email:''}),'Non-allowlisted catalogue writes are denied');
  const priceEdit=(auditId,previous,price,previousZh=previous,priceZh=price)=>({
    'wineCatalogue/v1/prices/change':{key:'listing-key',price,priceZh,auditId},
    'wineCatalogue/v1/updatedAt':{'.sv':'timestamp'},'wineCatalogue/v1/lastAuditId':auditId,
    [`wineCatalogue/auditV1/${auditId}`]:{action:'price',key:'listing-key',targetId:'change',
      targetType:'prices',actor,at:{'.sv':'timestamp'},previous,previousZh,
      category:{id:'c10',title:'Test',titleZh:''},section:{name:'France',nameZh:''},
      item:{...item,price,priceZh}}
  });
  const edit=priceEdit('audit-price','$100','$120');
  assert(allowed(hidden,edit),'An audited price edit can update a temporarily hidden listing: '+allowed.failure);
  assert(!allowed(hidden,edit,null),'Read-only guests cannot save prices');
  const newPrices=apply(hidden,edit);
  assert(allowed(newPrices,priceEdit('audit-next','$120','$130')),'Price edits accept the latest reviewed value');
  assert(!allowed(newPrices,priceEdit('audit-stale','$100','$130')),'Stale price edits cannot overwrite a more recent price');
  const unmatched=copy(edit);
  unmatched['wineCatalogue/auditV1/audit-price'].item.priceZh='$115';
  assert(!allowed(hidden,unmatched),'Both new price strings must match the audit');
  assert(!allowed(apply(restored,deletion),edit),'Price edits are rejected for deleted listings');
  const layoutValue='v2:'+JSON.stringify({order:'default',removed:['c10'],titles:[['c1','Specials','精選']],
    moves:Array.from({length:20},(_,i)=>[`listing-key-${i}`,'c2','France'])});
  const layoutChange=(value,previous='default',id='layout-update')=>({
    'settings/guestLayout':value,'settings/managerAuditIds/guestLayout':id,
    [`wineCatalogue/auditV1/${id}`]:{action:'guestLayout',key:'guestLayout',targetType:'settings',
      targetId:'guestLayout',previous,value,actor,at:{'.sv':'timestamp'}}
  });
  const richLayout=layoutChange(layoutValue);
  assert(layoutValue.length>512&&allowed(legacy,richLayout),'Versioned structure and its matching audit may exceed the old 512-character limit');
  assert(!allowed(legacy,richLayout,null),'Guests cannot publish a category structure');
  assert(!allowed(legacy,{'settings/guestLayout':layoutValue}),'The category structure requires a matching audit');
  assert(!allowed(apply(legacy,richLayout),layoutChange('c2,c1','default','stale-layout')),'A stale editor cannot overwrite the latest structure');
  assert(allowed(apply(legacy,richLayout),layoutChange('c2,c1',layoutValue,'reset-layout')),'A legacy-format layout can replace a versioned layout');
  assert(readable(hidden,'wineCatalogue/v1',null),'Public catalogue reads remain compatible');
  assert(!readable(hidden,'wineCatalogue',null),'Public clients cannot read the private audit ancestor');
  assert(!readable(hidden,'wineCatalogue/auditV1',null,{orderByChild:'at',limitToLast:100}),'Anonymous history reads are denied');
  assert(!readable(hidden,'wineCatalogue/auditV1',{uid:'unlisted',displayName:'No',email:''},
    {orderByChild:'at',limitToLast:100}),'Signed-in non-managers cannot read private history');
  assert(!readable(hidden,'wineCatalogue/auditV1',actor),'Unbounded manager history reads are denied');
  assert(!readable(hidden,'wineCatalogue/auditV1',actor,{orderByChild:'at',limitToLast:101}),'History pages larger than 100 are denied');
  assert(readable(hidden,'wineCatalogue/auditV1',actor,{orderByChild:'at',limitToLast:100}),'Authorised bounded history queries are allowed');
  const claim=(kind,owner=actor)=>({[kind]:{...owner,at:now}});
  const state={...copy(legacy),managerAvatars:{v1:claim('dragon',other)}};
  const switching={...claim('dragon',other),...claim('wheel')};
  assert(allowed(state,{'managerAvatars/v1':switching}),'A manager can claim a free avatar without changing another owner');
  const claimed=apply(state,{'managerAvatars/v1':switching});
  assert(allowed(claimed,{'managerAvatars/v1':{...claim('dragon',other),...claim('wolf')}}),
    'Switching atomically releases the manager’s previous avatar');
  assert(!allowed(state,{'managerAvatars/v1':claim('dragon')}),'An occupied avatar cannot be stolen');
  assert(!allowed(state,{'managerAvatars/v1':claim('wheel')}),'Another owner’s avatar cannot be deleted while claiming');
  assert(!allowed(state,{'managerAvatars/v1/dragon/displayName':'Changed'}),'Another owner’s identity cannot be edited');
  assert(!allowed(legacy,{'managerAvatars/v1':{...claim('wheel'),...claim('wolf')}}),'One manager cannot own two avatars');
  assert(!allowed(legacy,{'managerAvatars/v1':claim('wolf',other)}),'A manager cannot claim an avatar on behalf of another UID');
  assert(!allowed(legacy,{'managerAvatars/v1':claim('fox')}),'Unknown avatar keys are denied');
  for(const [field,value] of [['displayName','Forged name'],['email','forged@example.test'],['at',now-1]]){
    const forged=claim('wolf');forged.wolf[field]=value;
    assert(!allowed(legacy,{'managerAvatars/v1':forged}),`Forged avatar ${field} is denied`);
  }
  assert(!allowed(legacy,{'managerAvatars/v1':claim('wolf')},null),'Anonymous avatar claims are denied');
  assert(!readable(state,'managerAvatars/v1',null),'Avatar assignments are private to authorised managers');
  assert(!readable(state,'managerAvatars/v1',{uid:'unlisted',displayName:'No',email:''}),
    'Signed-in non-managers cannot read private avatar assignments');
  assert(readable(state,'managerAvatars/v1',actor),'Authorised managers can read the fixed-size avatar assignment map');
  return {passed:checks.length,checks};
};
