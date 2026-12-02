function createGuestLayout({categories,title,text,escape,isStaff,canPublish,onChange}){
  const key='wineListGuestLayout';
  const path='settings/guestLayout';
  const pattern=/^(?:-c[0-9]{1,3},)*c[0-9]{1,3}(?:,-?c[0-9]{1,3})*$/;
  const valid=value=>value==='default'||(typeof value==='string'&&value.length<=512&&pattern.test(value));
  const dialog=document.querySelector('#guest-layout-dialog');
  let published='default',base='default',draft=[],ref=null,readable=false,readError=false,busy=false,result='';
  try{
    const stored=localStorage.getItem(key);
    if(valid(stored))published=stored;
  }catch(error){console.warn('Guest layout cache unavailable:',error);}
  let firstSync=published==='default';

  function rows(value){
    const ids=new Set(categories().map(category=>category.id));
    const ordered=[];
    if(value!=='default'){
      for(const token of value.split(',')){
        const hidden=token.startsWith('-'),id=hidden?token.slice(1):token;
        if(ids.delete(id))ordered.push({id,hidden});
      }
    }
    ordered.push(...[...ids].map(id=>({id,hidden:false})));
    if(ordered.length&&ordered.every(row=>row.hidden))return rows('default');
    return ordered;
  }
  function encode(list){
    const format=items=>items.map(({id,hidden})=>(hidden?'-':'')+id).join(',');
    const selected=format(list);
    return selected===format(rows('default'))?'default':selected;
  }
  function guestCategories(){
    const source=new Map(categories().map(category=>[category.id,category]));
    return rows(published).filter(row=>!row.hidden).map(row=>source.get(row.id));
  }
  function sync(database){
    ref=database.ref(path);
    ref.on('value',snapshot=>{
      readable=true;
      readError=false;
      const value=snapshot.val();
      const next=valid(value)?value:'default';
      if(value!==null&&!valid(value))console.warn('Invalid guest layout setting; using the original layout.');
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
    const dirty=encode(draft)!==encode(rows(base));
    const ready=readable&&canPublish();
    dialog.querySelector('fieldset').disabled=busy||stale;
    dialog.querySelector('[data-layout="publish"]').disabled=busy||stale||!dirty||!ready;
    dialog.querySelector('[data-layout="reload"]').hidden=!stale;
    dialog.querySelector('.guest-layout-status').textContent=busy
      ?text('Waiting for Firebase confirmation…','正在等待 Firebase 確認……')
      :stale?text('The live layout changed. Load it before making further edits.','線上結構已變更。請先載入最新版本。')
      :result|| (readError
        ?text('Could not read the shared layout. Check the Firebase guest layout rule.','無法讀取共用結構，請檢查 Firebase 規則。')
        :!ready?text('To publish, connect and sign in with an authorised manager account.','發佈須連線並登入已獲授權的管理員帳戶。'):'');
  }
  function renderRows(focusId,action){
    const labels=new Map(categories().map(category=>[category.id,title(category)]));
    const visible=draft.filter(row=>!row.hidden).length;
    const list=dialog.querySelector('.guest-layout-list');
    list.innerHTML=draft.map(({id,hidden},i)=>{
      const label=escape(labels.get(id)||id);
      const button=(name,caption,description,disabled=false)=>
        `<button type="button" data-layout="${name}" aria-label="${description}: ${label}"${disabled?' disabled':''}>${caption}</button>`;
      return `<li data-category="${escape(id)}">
        <div class="guest-layout-name"><strong>${label}</strong>${hidden?`<small>${text('Hidden from guests','已向顧客隱藏')}</small>`:''}</div>
        <div class="guest-layout-controls">
          ${button('up','↑',text('Move up','上移'),i===0)}
          ${button('down','↓',text('Move down','下移'),i===draft.length-1)}
          ${button('visibility',hidden?text('Restore','恢復'):text('Hide','隱藏'),
            hidden?text('Restore','恢復'):text('Hide','隱藏'),!hidden&&visible===1)}
        </div></li>`;
    }).join('');
    if(focusId){
      const row=[...list.children].find(item=>item.dataset.category===focusId);
      const button=row?.querySelector(`[data-layout="${action}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)');
      button?.focus();
    }
  }
  function open(){
    if(!isStaff()||dialog.open||busy)return;
    base=published;
    draft=rows(base);
    result='';
    dialog.innerHTML=`<form class="catalogue-dialog-card">
      <header class="catalogue-dialog-heading">
        <h2 id="guest-layout-title">${text('Edit wine list structure','編輯酒單結構')}</h2>
        <button type="button" data-layout="close" aria-label="${text('Close','關閉')}">×</button>
      </header>
      <p>${text('Move categories up or down. Hide a page to remove it from the guest list without deleting its wines. You can restore it later.','上下移動分類可調整順序。隱藏頁面不會刪除酒款，日後可恢復。')}</p>
      <fieldset><legend>${text('Categories in guest order','顧客所見的分類順序')}</legend>
        <ol class="guest-layout-list"></ol>
        <button type="button" data-layout="reset">${text('Restore original layout','還原原有結構')}</button>
      </fieldset>
      <p>${text('Keep at least one category visible. Publishing updates connected guest devices, not the PDF.','請保留至少一個可見分類。發佈會更新已連線的顧客裝置，不會更改 PDF。')}</p>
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
        base=published;draft=rows(base);result='';
        renderRows();update();dialog.querySelector('[data-layout="close"]').focus();
        return;
      }
      if(base!==published)return;
      if(action==='reset'){draft=rows('default');result='';renderRows();update();return;}
      const id=button.closest('li')?.dataset.category;
      if(!id)return;
      const index=draft.findIndex(row=>row.id===id);
      if(action==='visibility')draft[index].hidden=!draft[index].hidden;
      else if(action==='up'||action==='down'){
        const target=index+(action==='up'?-1:1);
        [draft[index],draft[target]]=[draft[target],draft[index]];
      }
      result='';renderRows(id,action);update();
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      const value=encode(draft);
      if(busy||!isStaff()||!canPublish()||!readable||base!==published||value===encode(rows(base))||!valid(value))return;
      const expected=base;
      busy=true;result='';update();
      try{
        const write=await ref.transaction(current=>(valid(current)?current:'default')===expected?value:undefined,undefined,false);
        if(write.committed){
          base=value;
          result=text('Guest layout published.','已發佈顧客酒單結構。');
        }else result=text('The layout was not saved because the live version changed. Load it and try again.','線上版本已變更，未能儲存。請載入最新版本後重試。');
      }catch(error){
        console.error('Guest layout publish failed:',error);
        result=text('Layout not published. Check your connection and Firebase permissions, then try again.','未能發佈。請檢查連線及 Firebase 權限後重試。');
      }finally{busy=false;update();}
    };
    renderRows();
    dialog.showModal();
    update();
  }
  return {guestCategories,custom:()=>published!=='default',sync,open,update,close:()=>dialog.close()};
}
