/* On a fresh local app page without Firebase, await runGuestLayoutTests(). */
window.runGuestLayoutTests=async()=>{
  const checks=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const dialog=document.querySelector('#guest-layout-dialog');
  const saved={staff:localStorage.getItem(STAFF_SESSION_KEY),layout:localStorage.getItem('wineListGuestLayout'),
    auth:catalogueAuth,connected:catalogueConnected,manager:catalogueManager,
    current,activeGroup,openCat,query:q.value,navigationHidden,markedWines};
  let live=null,listener,writes=0,deny=false,conflict=false;
  const receive=value=>{live=value;listener({val:()=>live});};
  const restoreStorage=(key,value)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value);
  const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
  const button=(action,id)=>dialog.querySelector(`${id?`li[data-category="${id}"] `:''}[data-layout="${action}"]`);
  const ids=(parent,selector,key)=>[...parent.querySelectorAll(selector)].map(item=>item.dataset[key]);
  const open=()=>catalogueToolbar.querySelector('[data-action="layout"]').click();
  try{
    guestLayout.sync({ref:path=>{
      assert(path==='settings/guestLayout','Layout settings are separate from wine records');
      return {
        on(type,callback){listener=callback;receive(null);},
        async transaction(update,completion,applyLocally){
          assert(applyLocally===false,'Unconfirmed writes are not applied locally');
          writes++;
          if(deny)throw new Error('PERMISSION_DENIED');
          if(conflict)receive('c1,c0,c2');
          const value=update(live);
          if(value===undefined)return {committed:false};
          receive(value);
          return {committed:true};
        }
      };
    }});
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));
    catalogueAuth={currentUser:{uid:'layout-test'}};
    catalogueConnected=true;catalogueManager=false;updateStaffUI();
    open();
    assert(dialog.open&&ids(dialog,'li','category').slice(0,3).join()==='c0,c1,c2','Editor starts in the original guest order');
    button('visibility','c0').click();
    button('up','c2').click();
    assert(button('publish').disabled&&writes===0,'Unauthorised managers cannot publish a draft');
    assert(live===null&&nav.querySelector('[data-cat="c0"]'),'Draft changes do not affect the live list');
    catalogueManager=true;updateCatalogueUI();
    deny=true;button('publish').click();await flush();
    assert(live===null&&dialog.querySelector('.guest-layout-status').textContent.includes('not published'),
      'A permission error leaves the published layout unchanged and reports failure');
    deny=false;button('publish').click();await flush();
    assert(live.startsWith('-c0,c2,c1')&&nav.querySelector('[data-cat="c0"]'),'Publishing preserves the staff catalogue');
    button('close').click();
    current='c0';activeGroup=null;openCat='';q.value='';navR();render();
    const feature=main.querySelector('.wotm-feature');
    addMarkedWine(markedWineData(feature));
    lockStaffMode();
    assert(!dialog.open&&current==='c2'&&!main.querySelector('.wotm-feature')&&markedWines.length===0,
      'Guests who were on the hidden page fall back to the first visible category and clear its selection');
    assert(ids(nav,'.navcat','cat').slice(0,2).join()==='c2,c1'&&!nav.querySelector('[data-cat="c0"]'),
      'Guest sidebar follows the published order and omits the hidden page');
    navigationHidden=true;renderPageStrip();
    assert(ids(pageStrip,'.page-thumb','category').slice(0,2).join()==='c2,c1'&&!pageStrip.querySelector('[data-category="c0"]'),
      'Bottom navigation uses the same guest order');
    q.value=feature.dataset.name;render();
    assert(!main.querySelector('[data-category="c0"]'),'Guest search excludes listings on the hidden page');
    q.value='';
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();open();
    assert(button('visibility','c0').textContent==='Restore','Hidden pages can be restored by a manager');
    button('visibility','c0').click();conflict=true;button('publish').click();await flush();
    assert(live==='c1,c0,c2'&&!button('reload').hidden&&button('publish').disabled,
      'Concurrent edits do not overwrite a newer layout');
    conflict=false;button('reload').click();button('reset').click();button('publish').click();await flush();
    assert(live==='default','The original layout can be restored and published');
    for(const id of ids(dialog,'li','category').slice(1))button('visibility',id).click();
    assert(button('visibility','c0').disabled,'The last visible category cannot be hidden');
    button('close').click();lockStaffMode();
    assert(nav.querySelector('[data-cat="c0"]')&&guestLayout.guestCategories().length===C.length,
      'Reset restores every category without changing the source catalogue');
    return {passed:checks.length,checks};
  }finally{
    guestLayout.close();
    if(listener)receive(null);
    restoreStorage(STAFF_SESSION_KEY,saved.staff);
    restoreStorage('wineListGuestLayout',saved.layout);
    catalogueAuth=saved.auth;catalogueConnected=saved.connected;catalogueManager=saved.manager;
    current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;q.value=saved.query;
    navigationHidden=saved.navigationHidden;markedWines=saved.markedWines;
    updateStaffUI();updateNavigationToggle();navR();render();
  }
};
