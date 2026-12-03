function createGuestLayout({categories,itemKey,title,text,escape,isStaff,canPublish,onChange,publish}){
  const key='wineListGuestLayout';
  const path='settings/guestLayout';
  const pattern=/^(?:-c[0-9]{1,3},)*c[0-9]{1,3}(?:,-?c[0-9]{1,3})*$/;
  const validOrder=value=>value==='default'||(typeof value==='string'&&value.length<=512&&pattern.test(value));
  const idPattern=/^c[0-9]{1,3}$/;
  const bounded=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
  function decode(value){
    if(value===null)value='default';
    if(validOrder(value))return {order:value,removed:[],titles:[],moves:[]};
    if(typeof value==='string'&&value.length<=65536&&value.startsWith('v2:')){
      const {order,removed,titles,moves}=JSON.parse(value.slice(3));
      const entries=(list,size,check)=>Array.isArray(list)&&new Set(list.map(row=>row?.[0])).size===list.length&&
        list.every(row=>Array.isArray(row)&&row.length===size&&check(...row));
      const category=id=>typeof id==='string'&&idPattern.test(id);
      if(validOrder(order)&&Array.isArray(removed)&&removed.every(category)&&new Set(removed).size===removed.length&&
        entries(titles,3,(id,en,zh)=>category(id)&&bounded(en,100)&&bounded(zh,100))&&
        entries(moves,3,(key,id,section)=>bounded(key,2048)&&category(id)&&id!=='c0'&&bounded(section,500))){
        return {order,removed,titles,moves};
      }
    }
    throw new Error('Invalid published guest layout.');
  }
  const dialog=document.querySelector('#guest-layout-dialog');
  let published='default',base='default',baseline='default',draft=[],titles=new Map(),moves=new Map(),editing=null,readable=false,readError=false,busy=false,result='';
  try{
    const stored=localStorage.getItem(key);
    const layout=decode(stored);
    rows(layout.order,categories(),layout.removed);
    if(stored!==null)published=stored;
  }catch(error){console.warn('Guest layout cache unavailable:',error);}
  let firstSync=published==='default';

  function rows(value,source=categories(),removed=[]){
    const ids=new Set(source.map(category=>category.id));
    const ordered=[];
    if(value!=='default'){
      for(const token of value.split(',')){
        const hidden=token.startsWith('-'),id=hidden?token.slice(1):token;
        if(ids.delete(id))ordered.push({id,hidden});
      }
    }
    ordered.push(...[...ids].map(id=>({id,hidden:false})));
    const deleted=new Set(removed);
    ordered.forEach(row=>{row.removed=deleted.has(row.id);});
    if(ordered.length&&ordered.every(row=>row.hidden||row.removed))throw new Error('Keep at least one category visible.');
    return ordered;
  }
  function encodeOrder(list){
    const format=items=>items.map(({id,hidden})=>(hidden?'-':'')+id).join(',');
    const selected=format(list);
    return selected===format(rows('default'))?'default':selected;
  }
  function encode(){
    const order=encodeOrder(draft),removed=draft.filter(row=>row.removed).map(row=>row.id);
    if(!removed.length&&!titles.size&&!moves.size)return order;
    return 'v2:'+JSON.stringify({order,removed,titles:[...titles].map(([id,names])=>[id,...names]),
      moves:[...moves].map(([key,target])=>[key,...target])});
  }
  function loadDraft(value){
    const layout=decode(value);
    draft=rows(layout.order,categories(),layout.removed);
    titles=new Map(layout.titles.map(([id,...names])=>[id,names]));
    moves=new Map(layout.moves.map(([key,...target])=>[key,target]));
  }
  function project(source,titles,moves){
    const destinations=new Map(),transfers=[];
    const output=source.map(category=>{
      const names=titles.get(category.id);
      const sections=category.sections.map(section=>{
        const items=[];
        destinations.set(JSON.stringify([category.id,section.name]),items);
        for(const item of section.items){
          const key=itemKey(category,section,item),target=moves.get(key);
          if(target&&category.id!=='c0'&&(target[0]!==category.id||target[1]!==section.name)){
            transfers.push({key,item,target,items});
          }else items.push(item);
        }
        return {...section,items};
      });
      return names?{...category,title:names[0],titleZh:names[1],layoutRenamed:true,sections}:{...category,sections};
    });
    for(const {key,item,target,items} of transfers){
      const destination=destinations.get(JSON.stringify(target));
      if(destination)destination.push({...item,layoutSourceKey:key});
      else items.push(item);
    }
    return output;
  }
  function categoriesForLayout(source,value,includeUnavailable=false){
    const layout=decode(value);
    const order=rows(layout.order,source,layout.removed);
    const projected=layout.titles.length||layout.moves.length?project(source,
      new Map(layout.titles.map(([id,...names])=>[id,names])),
      new Map(layout.moves.map(([key,...target])=>[key,target]))):source;
    if(includeUnavailable)return projected;
    const byId=new Map(projected.map(category=>[category.id,category]));
    return order.filter(row=>!row.hidden&&!row.removed).map(row=>byId.get(row.id));
  }
  function guestCategories(){return categoriesForLayout(categories(),published);}
  function staffCategories(source){return categoriesForLayout(source,published,true);}
  function sync(database){
    database.ref(path).on('value',snapshot=>{
      const next=snapshot.val()??'default';
      try{
        const layout=decode(next);
        rows(layout.order,categories(),layout.removed);
      }catch(error){
        readable=false;readError=true;
        console.error('Invalid published guest layout; keeping the last usable layout:',error);
        update();return;
      }
      readable=true;readError=false;
      if(next!==published){
        published=next;
        onChange(firstSync);
      }
      firstSync=false;
      try{localStorage.setItem(key,published);}
      catch(error){console.warn('Guest layout cache could not be updated:',error);}
      update();
    },error=>{
      readable=false;
      readError=true;
      console.error('Shared guest layout unavailable:',error);
      update();
    });
  }
  function update(){
    if(!dialog.open)return;
    if(!isStaff()){dialog.close();return;}
    const stale=base!==published;
    const dirty=encode()!==baseline;
    const ready=readable&&canPublish();
    dialog.querySelector('fieldset').disabled=busy||stale;
    dialog.querySelector('[data-layout="publish"]').disabled=busy||stale||!dirty||!ready||Boolean(editing);
    dialog.querySelector('[data-layout="reload"]').hidden=!stale;
    dialog.querySelector('.guest-layout-status').textContent=busy
      ?text('Waiting for Firebase confirmation…','正在等待 Firebase 確認……')
      :stale?text('The live layout changed. Load it before making further edits.','線上結構已變更。請先載入最新版本。')
      :result|| (readError
        ?text('Could not read the shared layout. Check the Firebase guest layout rule.','無法讀取共用結構，請檢查 Firebase 規則。')
        :!ready?text('To publish, connect and sign in with an authorised manager account.','發佈須連線並登入已獲授權的管理員帳戶。'):'');
  }
  function renderRows(focusId,action){
    const labels=new Map(categories().map(category=>[category.id,draftTitle(category)]));
    const visible=draft.filter(row=>!row.hidden&&!row.removed).length;
    const list=dialog.querySelector('.guest-layout-list');
    list.innerHTML=draft.map(({id,hidden,removed},i)=>{
      const label=escape(labels.get(id)||id);
      const button=(name,caption,description,disabled=false)=>
        `<button type="button" data-layout="${name}" aria-label="${description}: ${label}"${disabled?' disabled':''}>${caption}</button>`;
      return `<li data-category="${escape(id)}">
        <div class="guest-layout-name"><strong>${label}</strong>${removed?`<small>${text('Removed from the list','已從酒單移除')}</small>`:hidden?`<small>${text('Hidden from guests','已向顧客隱藏')}</small>`:''}</div>
        <div class="guest-layout-controls">
          ${button('up','↑',text('Move up','上移'),i===0)}
          ${button('down','↓',text('Move down','下移'),i===draft.length-1)}
          ${button('visibility',hidden?text('Restore','恢復'):text('Hide','隱藏'),
            hidden?text('Restore visibility','恢復顯示'):text('Hide','隱藏'),removed||(!hidden&&visible===1))}
          ${button('remove',removed?text('Restore category','還原分類'):text('Remove category','移除分類'),
            removed?text('Restore category','還原分類'):text('Remove category','移除分類'),!removed&&!hidden&&visible===1)}
          ${button('edit',text('Edit','編輯'),text('Edit category','編輯分類'))}
        </div></li>`;
    }).join('');
    if(focusId){
      const row=[...list.children].find(item=>item.dataset.category===focusId);
      const button=row?.querySelector(`[data-layout="${action}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)');
      button?.focus();
    }
  }
    function draftTitle(category){
      const names=titles.get(category.id);
      return title(names?{...category,title:names[0],titleZh:names[1],layoutRenamed:true}:category);
    }
    function editCategory(id){
      editing=id;
      const source=categories(), original=source.find(category=>category.id===id);
      const category=project(source,titles,moves).find(category=>category.id===id);
      const editor=dialog.querySelector('.guest-layout-editor');
      editor.hidden=false;
      dialog.querySelector('.guest-layout-list').hidden=true;
      dialog.querySelector('[data-layout="reset"]').hidden=true;
      const options=(values,placeholder)=>`<option value="">${placeholder}</option>`+values.map(([value,label])=>
        `<option value="${escape(value)}">${escape(label)}</option>`).join('');
      const wines=category.sections.flatMap(section=>section.items.filter(item=>item.price).map(item=>[
        item.layoutSourceKey||itemKey(category,section,item),`${item.v||''} ${(text(item.name,item.nameZh)||item.name)} · ${text(section.name,section.nameZh)||section.name}`.trim()
      ]));
      const targets=source.filter(target=>target.id!=='c0'&&draft.some(row=>row.id===target.id&&!row.removed))
        .flatMap(target=>target.sections.map(section=>[JSON.stringify([target.id,section.name]),
          `${draftTitle(target)} · ${text(section.name,section.nameZh)||section.name}`]));
      editor.innerHTML=`<h3>${escape(draftTitle(original))}</h3>
        <label>${text('English category name','英文分類名稱')}<input data-layout-field="en" maxlength="100" value="${escape(category.title)}"></label>
        <label>${text('Traditional Chinese category name','繁體中文分類名稱')}<input data-layout-field="zh" maxlength="100" value="${escape(category.titleZh||category.title)}"></label>
        ${id==='c0'?`<p>${text('The featured page has a fixed single-item layout. Its name can still be changed.','精選頁只顯示一款酒，仍可更改頁名。')}</p>`:`
        <label>${text('Wine or beverage to move','要移動的酒款或飲品')}<select data-layout-field="wine">${options(wines,text('Choose a listing','選擇酒款'))}</select></label>
        <label>${text('Destination category and section','目的分類及小節')}<select data-layout-field="target">${options(targets,text('Choose a destination','選擇目的地'))}</select></label>
        <button type="button" data-layout="move">${text('Move listing','移動酒款')}</button>`}
        <button type="button" data-layout="done">${text('Done editing','完成編輯')}</button>
        <p class="guest-layout-edit-status" role="status"></p>`;
      editor.querySelector('input').focus();
      update();
    }
    function stageNames(){
      const original=categories().find(category=>category.id===editing);
      const names=['en','zh'].map(field=>dialog.querySelector(`[data-layout-field="${field}"]`).value.trim());
      if(!names.every(name=>bounded(name,100))){
        dialog.querySelector('.guest-layout-edit-status').textContent=text('Enter both category names.','請輸入中英文分類名稱。');
        return false;
      }
      if(names[0]===original.title&&names[1]===(original.titleZh||original.title))titles.delete(editing);
      else titles.set(editing,names);
      return true;
    }
  function open(){
    if(!isStaff()||dialog.open||busy)return;
    base=published;
    loadDraft(base);baseline=encode();editing=null;
    result='';
    dialog.innerHTML=`<form class="catalogue-dialog-card">
      <header class="catalogue-dialog-heading">
        <h2 id="guest-layout-title">${text('Edit wine list structure','編輯酒單結構')}</h2>
        <button type="button" data-layout="close" aria-label="${text('Close','關閉')}">×</button>
      </header>
      <p>${text('Reorder, rename or remove categories, and move listings between them. Hidden or removed categories can be restored; their wines are not deleted.','可排序、重新命名或移除分類，亦可移動酒款。隱藏或移除分類不會刪除酒款，日後可還原。')}</p>
      <fieldset><legend>${text('Categories in guest order','顧客所見的分類順序')}</legend>
        <ol class="guest-layout-list"></ol>
        <button type="button" data-layout="reset">${text('Restore original layout','還原原有結構')}</button>
        <div class="guest-layout-editor" hidden></div>
      </fieldset>
      <p>${text('Keep at least one category visible. Publish to update guest devices and future PDF downloads.','請保留至少一個可見分類。發佈後，顧客裝置及之後下載的 PDF 將使用新結構。')}</p>
      <div class="catalogue-dialog-actions">
        <button type="submit" data-layout="publish">${text('Publish to guests','發佈至顧客裝置')}</button>
        <button type="button" data-layout="reload" hidden>${text('Load live layout','載入線上結構')}</button>
      </div>
      <p class="guest-layout-status" role="status"></p></form>`;
    const form=dialog.querySelector('form');
    form.onclick=event=>{
      const button=event.target.closest('button');
      const action=button?.dataset.layout;
      if(action==='close'){dialog.close();return;}
      if(!action||button.disabled||busy)return;
      if(action==='reload'){
        base=published;loadDraft(base);baseline=encode();result='';editing=null;
        dialog.querySelector('.guest-layout-editor').hidden=true;
        dialog.querySelector('.guest-layout-list').hidden=false;
        dialog.querySelector('[data-layout="reset"]').hidden=false;
        renderRows();update();dialog.querySelector('[data-layout="close"]').focus();
        return;
      }
      if(base!==published)return;
      if(action==='reset'){loadDraft('default');result='';renderRows();update();return;}
      if(action==='done'||action==='move'){
        if(!editing||!stageNames())return;
        if(action==='move'){
          const wine=dialog.querySelector('[data-layout-field="wine"]').value;
          const target=dialog.querySelector('[data-layout-field="target"]').value;
          if(!wine||!target){
            dialog.querySelector('.guest-layout-edit-status').textContent=text('Choose a listing and its destination.','請選擇酒款和目的地。');return;
          }
          const destination=JSON.parse(target);
          const origin=categories().find(category=>category.sections.some(section=>section.items.some(item=>itemKey(category,section,item)===wine)));
          if(origin?.id===destination[0]&&origin.sections.some(section=>section.name===destination[1]&&section.items.some(item=>itemKey(origin,section,item)===wine)))moves.delete(wine);
          else moves.set(wine,destination);
          editCategory(editing);
          dialog.querySelector('.guest-layout-edit-status').textContent=text('Move staged. Publish to make it live.','移動已加入草稿，發佈後生效。');return;
        }
        const id=editing;editing=null;
        dialog.querySelector('.guest-layout-editor').hidden=true;
        dialog.querySelector('.guest-layout-list').hidden=false;
        dialog.querySelector('[data-layout="reset"]').hidden=false;
        renderRows(id,'edit');update();return;
      }
      const id=button.closest('li')?.dataset.category;
      if(!id)return;
      const index=draft.findIndex(row=>row.id===id);
      if(action==='edit'){editCategory(id);return;}
      if(action==='visibility')draft[index].hidden=!draft[index].hidden;
      else if(action==='remove'){
        draft[index].removed=!draft[index].removed;
        if(!draft[index].removed)draft[index].hidden=false;
      }
      else if(action==='up'||action==='down'){
        const target=index+(action==='up'?-1:1);
        [draft[index],draft[target]]=[draft[target],draft[index]];
      }
      result='';renderRows(id,action);update();
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      const value=encode();
      if(busy||editing||!isStaff()||!canPublish()||!readable||base!==published||value===baseline)return;
      try{decode(value);}
      catch(error){console.error('Invalid layout draft:',error);result=text('The layout is too large or contains an invalid entry.','結構過大或含有無效項目。');update();return;}
      const expected=base;
      busy=true;result='';update();
      try{
        await publish('guestLayout',expected,value);
        base=value;baseline=value;
        result=text('Guest layout published.','已發佈顧客酒單結構。');
      }catch(error){
        console.error('Guest layout publish failed:',error);
        result=text('Layout not published. Check your connection and Firebase permissions, then try again.','未能發佈。請檢查連線及 Firebase 權限後重試。');
      }finally{busy=false;update();}
    };
    renderRows();
    dialog.showModal();
    update();
  }
  return {guestCategories,staffCategories,categoriesForLayout,custom:()=>published!=='default',sync,open,update,close:()=>dialog.close()};
}
