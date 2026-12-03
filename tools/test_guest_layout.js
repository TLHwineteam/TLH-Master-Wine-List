/* On a fresh local app page without Firebase, await runGuestLayoutTests(). */
window.runGuestLayoutTests=async()=>{
  const checks=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const dialog=document.querySelector('#guest-layout-dialog');
  const saved={staff:staffSession,layout:localStorage.getItem('wineListGuestLayout'),
    auth:catalogueAuth,connected:catalogueConnected,manager:catalogueManager,database:stockDatabase,
    current,activeGroup,openCat,query:q.value,navigationHidden,markedWines};
  let live=null,listener,writes=0,deny=false,conflict=false;
  const receive=value=>{live=value;listener({val:()=>live});};
  const restoreStorage=(key,value)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value);
  const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
  const button=(action,id)=>dialog.querySelector(`${id?`li[data-category="${id}"] `:''}[data-layout="${action}"]`);
  const ids=(parent,selector,key)=>[...parent.querySelectorAll(selector)].map(item=>item.dataset[key]);
  const open=()=>catalogueToolbar.querySelector('[data-action="layout"]').click();
  const unlock=()=>{
    const uid='layout-test',email='marco@tin-lung-heen-wine-stock.firebaseapp.com';
    staffSession={uid,name:'Marco',expires:Date.now()+60000};
    catalogueAuth={currentUser:{uid,getIdTokenResult:async()=>({claims:{email}})},
      async signOut(){this.currentUser=null;}};
    updateStaffUI();
  };
  try{
    guestLayout.sync({ref:path=>{
      assert(path==='settings/guestLayout','Layout settings are separate from wine records');
      return {
        on(type,callback){listener=callback;receive(null);}
      };
    }});
    catalogueConnected=true;catalogueManager=false;updateStaffUI();
    assert(catalogueToolbar.hidden,'Guests cannot use the layout editor');
    catalogueManager=true;unlock();
    stockDatabase={ref:path=>path?{push:()=>({key:'layout-audit'})}:{async update(updates){
      writes++;
      const event=updates['wineCatalogue/auditV1/layout-audit'];
      assert(event.actor.uid==='layout-test'&&event.value===updates['settings/guestLayout'],'Structure and authenticated audit publish together');
      if(deny)throw new Error('PERMISSION_DENIED');
      if(conflict)receive('c1,c0,c2');
      if(event.previous!==(live??'default'))throw new Error('STALE');
      receive(event.value);
    }}};
    open();
    assert(dialog.open&&ids(dialog,'li','category').slice(0,3).join()==='c0,c1,c2','Editor starts in the original guest order');
    button('visibility','c0').click();
    button('up','c2').click();
    assert(!button('publish').disabled&&writes===0,'The draft is unpublished until confirmed');
    assert(live===null&&nav.querySelector('[data-cat="c0"]'),'Draft changes do not affect the live list');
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
    unlock();open();
    assert(button('visibility','c0').textContent==='Restore','Hidden pages can be restored by a manager');
    button('visibility','c0').click();conflict=true;button('publish').click();await flush();
    assert(live==='c1,c0,c2'&&!button('reload').hidden&&button('publish').disabled,
      'Concurrent edits do not overwrite a newer layout');
    conflict=false;button('reload').click();button('reset').click();button('publish').click();await flush();
    assert(live==='default','The original layout can be restored and published');
    const wine=C.find(category=>category.id==='c23').sections[0].items.find(item=>item.price);
    const sourceSection=C.find(category=>category.id==='c23').sections[0];
    const destination=C.find(category=>category.id==='c7').sections[0];
    const originalKey=catalogueEntryKey(wine,{id:'c23'},sourceSection);
    button('edit','c23').click();
    const field=name=>dialog.querySelector(`[data-layout-field="${name}"]`);
    field('en').value='Test Dessert Wines';field('zh').value='測試甜酒';
    field('wine').value=originalKey;field('target').value=JSON.stringify(['c7',destination.name]);
    assert(field('wine').value&&field('target').value,'The listing and destination are selectable');
    button('move').click();button('done').click();button('remove','c10').click();
    assert(!live.startsWith('v2:'),'Renames, moves and removals stay in the draft until publish');
    button('publish').click();await flush();
    const guest=guestLayout.guestCategories(), source=guest.find(category=>category.id==='c23');
    const moved=guest.find(category=>category.id==='c7').sections[0].items.find(item=>item.layoutSourceKey===originalKey);
    assert(live.startsWith('v2:')&&source.title==='Test Dessert Wines'&&source.titleZh==='測試甜酒','Both category names publish');
    assert(moved,'Moved listing is present at the selected destination');
    assert(catalogue.find(originalKey).item.name===moved.name&&!source.sections[0].items.includes(wine),
      'A move preserves the original editable listing identity without duplication');
    assert(!guest.some(category=>category.id==='c10')&&C.some(category=>category.id==='c10'),'Removed categories are excluded without deleting their wines');
    button('remove','c10').click();button('publish').click();await flush();
    assert(guestLayout.guestCategories().some(category=>category.id==='c10'),'A removed category can be restored');
    button('reset').click();button('publish').click();await flush();
    for(const id of ids(dialog,'li','category').slice(1))button('visibility',id).click();
    assert(button('visibility','c0').disabled,'The last visible category cannot be hidden');
    button('close').click();lockStaffMode();
    assert(nav.querySelector('[data-cat="c0"]')&&guestLayout.guestCategories().length===C.length,
      'Reset restores every category without changing the source catalogue');
    return {passed:checks.length,checks};
  }finally{
    guestLayout.close();
    if(listener)receive(null);
    restoreStorage('wineListGuestLayout',saved.layout);
    staffSession=saved.staff;stockDatabase=saved.database;
    catalogueAuth=saved.auth;catalogueConnected=saved.connected;catalogueManager=saved.manager;
    current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;q.value=saved.query;
    navigationHidden=saved.navigationHidden;markedWines=saved.markedWines;
    updateStaffUI();updateNavigationToggle();navR();render();
  }
};
