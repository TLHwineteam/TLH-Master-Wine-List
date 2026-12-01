/* Load in the app preview, then await runCatalogueUITests(). No real DB writes. */
window.runCatalogueUITests=async()=>{
  const saved={catalogue,catalogueAuth,catalogueManager,catalogueConnected,catalogueError,
    current,activeGroup,openCat,lang,query:q.value,markedWines,updatedAt,updateDateUnavailable,
    stockDatabase,managerAvatarError,avatar:localStorage.getItem(MANAGER_AVATAR_KEY),staff:localStorage.getItem(STAFF_SESSION_KEY)};
  const checks=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const copy=value=>JSON.parse(JSON.stringify(value));
  const storage=()=>{
    const values=new Map();
    return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  };
  class Ref{
    constructor(){
      this.data={};this.audit={};this.listeners=[];this.sequence=0;
      this.parent={child:()=>({push:()=>({key:'audit-'+(++this.sequence)})}),update:paths=>this.update(paths)};
    }
    on(type,callback){this.listeners.push(callback);callback({val:()=>copy(this.data)});}
    async update(paths){
      for(const [path,value] of Object.entries(paths)){
        const [node,...parts]=path.split('/'),last=parts.pop();
        let parent=node==='v1'?this.data:this.audit;
        for(const part of parts)parent=parent[part]||(parent[part]={});
        const resolve=value=>value?.['.sv']==='timestamp'?Date.now():value&&typeof value==='object'
          ?Object.fromEntries(Object.entries(value).map(([key,value])=>[key,resolve(value)])):value;
        parent[last]=resolve(copy(value));
      }
      this.listeners.forEach(callback=>callback({val:()=>copy(this.data)}));
    }
  }
  const settle=async()=>{
    for(let i=0;i<100;i++){
      await new Promise(resolve=>setTimeout(resolve,10));
      if(!catalogueBusy&&!catalogue.pending)return;
    }
    throw new Error('UI save did not settle');
  };
  try{
    if(catalogueDialog.open)throw new Error('Close the open manager dialog before running tests.');
    const ref=new Ref();
    catalogue=new WineCatalogue(window.WINE_DATA,storage());
    catalogueAuth={currentUser:{uid:'isolated-test-manager',displayName:'Marco <manager>',email:'marco@example.test',
      getIdTokenResult:async()=>({claims:{name:'Marco <manager>',email:'marco@example.test'}})}};
    localStorage.removeItem(MANAGER_AVATAR_KEY);
    let historyCallback,holdHistory=false,denyHistory=false,historyOff=0;
    const historyRef={
      orderByChild(field){assert(field==='at','History query uses server time ordering');return this;},
      limitToLast(count){assert(count===100,'History UI never requests the entire shared audit');return this;},
      on(type,callback,onError){
        historyCallback=callback;
        if(denyHistory)onError(new Error('PERMISSION_DENIED <history>'));
        else if(!holdHistory)callback({val:()=>copy(ref.audit)});
      },
      off(){historyOff++;}
    };
    stockDatabase={ref:path=>{
      if(path!=='wineCatalogue/auditV1')throw new Error('Avatar choices must not access the database.');
      return historyRef;
    }};
    catalogueManager=true;catalogueConnected=true;catalogueError='';
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));
    updateStaffUI();
    catalogue.connect(ref,{canWrite:()=>catalogueManager&&catalogueConnected&&staffUnlocked(),
      getActor:async()=>({uid:'isolated-test-manager',displayName:'Marco <manager>',email:'marco@example.test'}),
      onChange:refreshCatalogue,onStatus:error=>{catalogueError=error?.message||'';updateCatalogueUI();}});
    const other=new WineCatalogue(window.WINE_DATA,storage());
    other.connect(ref,{canWrite:()=>false,onChange:()=>{},onStatus:()=>{}});
    lang='en';updateLanguageUI();current='c23';q.value='';activeGroup=null;refreshCatalogue();
    assert(document.querySelectorAll('.stock-dot').length===0,'Old red/green stock controls are absent');
    catalogueToolbar.querySelector('[data-action="add"]').click();
    const form=catalogueDialog.querySelector('form');
    const set=(name,value)=>form.elements.namedItem(name).value=value;
    set('category','c23');
    form.elements.namedItem('category').dispatchEvent(new Event('change'));
    set('section','Sherry');set('v','Solera 2000');
    set('name','CATALOGUE UI TEST <wine> & producer');set('nameZh','酒單介面測試');
    set('amount','2380');set('size','375 ml');
    form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    await settle();
    assert(!catalogueDialog.open,'Valid bilingual add form saves and closes');
    assert(Object.values(ref.audit)[0].actor.uid==='isolated-test-manager','UI saves include authenticated manager attribution');
    const addition=catalogue.state.additions[0];
    assert(addition?.item.price==='$2,380 · 375 ml','Bottle-only add uses plain price and optional format');
    assert(other.state.additions.length===1,'Customer client receives the new item');
    const key=addition.item.catalogueId;
    let button=[...main.querySelectorAll('.catalogue-manage')].find(value=>value.dataset.catalogueKey===key);
    assert(Boolean(button),'New entry has a manager control');
    assert(button.closest('.wine').querySelector('.name').textContent.includes('<wine>'),
      'Name is displayed as escaped text: '+button.closest('.wine').querySelector('.name').textContent);
    assert(!button.closest('.wine').querySelector('wine'),'Name cannot create an HTML element');
    const markedCount=markedWines.length;
    button.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    assert(markedWines.length===markedCount,'Manage control does not trigger wine selection');
    button.click();
    catalogueDialog.querySelector('[data-action="visibility"]').click();
    await settle();
    assert(catalogue.find(key).item.catalogueHidden,'Hide action preserves manager entry');
    q.value='CATALOGUE UI TEST';
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    assert(main.querySelectorAll('.wine').length===0,'Customer search excludes the hidden item');
    assert(catalogueToolbar.hidden,'Customer mode hides the catalogue toolbar');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
    assert(main.querySelector('.catalogue-hidden-label'),'Manager search identifies the hidden item');
    main.querySelector('.catalogue-manage').click();
    catalogueDialog.querySelector('[data-action="visibility"]').click();
    await settle();
    assert(!catalogue.find(key).item.catalogueHidden,'Restore action makes the item available');
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    assert(main.querySelectorAll('.wine').length===1,'Customer search sees a restored item');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
    lang='zh';updateLanguageUI();render();updateCatalogueUI();
    assert(main.querySelector('.catalogue-manage').textContent==='管理酒款','Manager controls use Traditional Chinese');
    main.querySelector('.catalogue-manage').click();
    catalogueDialog.querySelector('[data-action="delete"]').click();
    assert(catalogue.find(key).item&&!catalogueDialog.querySelector('.catalogue-delete-warning').hidden,
      'First delete action requires a separate confirmation');
    catalogueDialog.querySelector('[data-action="confirm-delete"]').click();
    await settle();
    assert(!catalogueDialog.open&&main.querySelectorAll('.wine').length===0,'Confirmed deletion removes the entry from manager search');
    assert(!other.exportSource().includes('CATALOGUE UI TEST'),'Deletion reaches the second client and exported source');
    lang='en';updateLanguageUI();render();updateCatalogueUI();
    holdHistory=true;
    catalogueToolbar.querySelector('[data-action="history"]').click();
    assert(catalogueHistoryDialog.open&&catalogueHistoryDialog.textContent.includes('Loading change history'),
      'Private history opens with a loading state');
    historyCallback({val:()=>({})});
    assert(catalogueHistoryDialog.textContent.includes('Earlier catalogue changes were not logged'),
      'Empty history explicitly explains that legacy changes are not backfilled');
    closeCatalogueHistory();holdHistory=false;
    catalogueToolbar.querySelector('[data-action="history"]').click();
    assert(catalogueHistoryDialog.querySelectorAll('.catalogue-history-entry').length===4,
      'All four catalogue actions appear in manager history');
    assert(catalogueHistoryDialog.textContent.includes('Marco <manager>')&&!catalogueHistoryDialog.querySelector('manager,wine'),
      'History safely escapes actor identities and deleted item snapshots');
    assert(catalogueHistoryDialog.querySelector('time[datetime]'),'History includes a readable timestamp and machine-readable date');
    catalogueConnected=false;updateCatalogueUI();
    assert(catalogueHistoryDialog.textContent.includes('Offline: history may be out of date'),
      'An open history warns when its connection is lost');
    catalogueConnected=true;updateCatalogueUI();
    lang='zh';renderCatalogueHistory();
    assert(catalogueHistoryDialog.textContent.includes('酒單更新紀錄')&&catalogueHistoryDialog.textContent.includes('刪除'),
      'History headings and actions use Traditional Chinese');
    const lateHistory=historyCallback;
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    lateHistory({val:()=>copy(ref.audit)});
    assert(!catalogueHistoryDialog.open&&!catalogueHistoryDialog.textContent&&historyOff>0,
      'Manager lock detaches and clears private history, ignoring late callbacks');
    let refused=false;
    try{await selectManagerAvatar('wheel');}catch(error){refused=true;}
    assert(refused,'Locked customer mode cannot change the manager avatar');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
    denyHistory=true;
    catalogueToolbar.querySelector('[data-action="history"]').click();
    assert(catalogueHistoryDialog.querySelector('[role="alert"]').textContent.includes('PERMISSION_DENIED <history>')&&
      !catalogueHistoryDialog.querySelector('history'),'Private history read errors are visible and safely escaped');
    closeCatalogueHistory();denyHistory=false;
    lang='en';updateLanguageUI();current=AnimationLibrary.category.id;activeGroup=null;q.value='';navR();render();
    assert(meta.textContent.includes('3'),'Library metadata derives the actual three avatar count');
    assert(!document.querySelector('.manager-avatar-play'),'No extra Play avatar control remains in the header');
    assert(staffButton.dataset.avatar==='wolf'&&staffButton.querySelector('img').src.includes('manager-wolf-avatar.webp'),
      'The default manager badge uses the new full-wolf thumbnail');
    main.querySelector('[data-animation="dragon"]').click();await Promise.resolve();
    assert(staffButton.dataset.avatar==='dragon'&&staffButton.querySelector('img').getAttribute('src').includes('manager-dragon-avatar.webp'),
      'Clicking a library card immediately updates the thumbnail beside Marco');
    assert(main.querySelector('[data-avatar-owner="dragon"]').textContent==='Marco’s avatar'
      &&staffButton.querySelector('.manager-badge-name').textContent==='Marco',
      'The selected card and manager badge consistently identify Marco: '+
      main.querySelector('[data-avatar-owner="dragon"]').textContent+' / '+staffButton.querySelector('.manager-badge-name').textContent);
    catalogueManager=false;catalogueConnected=false;catalogueAuth={currentUser:null};updateCatalogueUI();
    main.querySelector('[data-animation="wheel"]').click();await Promise.resolve();
    assert(staffButton.dataset.avatar==='wheel'&&localStorage.getItem(MANAGER_AVATAR_KEY)==='wheel',
      'Avatar switching is free, offline-capable and independent of Google sign-in or reservations');
    render();renderManagerAvatarBadge();
    assert(main.querySelector('[data-animation="wheel"]').getAttribute('aria-pressed')==='true',
      'The saved avatar survives rerendering and remains selected');
    await selectManagerAvatar('wolf');await selectManagerAvatar('dragon');await selectManagerAvatar('wheel');
    assert(staffButton.dataset.avatar==='wheel'&&!animationLibrary.dialog.open,
      'Repeated switches between all three cards never open a player or require a shared claim');
    localStorage.setItem(MANAGER_AVATAR_KEY,'not-a-real-avatar');renderManagerAvatarBadge();
    assert(staffButton.dataset.avatar==='wolf','An obsolete saved avatar resolves to the new wolf safely');
    catalogueManager=true;catalogueConnected=true;catalogueAuth={currentUser:{uid:'isolated-test-manager'}};updateCatalogueUI();
    catalogueConnected=false;updateCatalogueUI();
    assert(catalogueToolbar.querySelector('[data-action="add"]').disabled,'Offline add is disabled');
    assert(catalogueToolbar.querySelector('[data-action="export"]').disabled,'Offline export is disabled');
    catalogueConnected=true;catalogueManager=false;updateCatalogueUI();
    assert(catalogueToolbar.querySelector('[data-action="add"]').disabled,'Unauthorised manager cannot add');
    assert(catalogueToolbar.querySelector('[data-action="history"]').disabled,'Unauthorised managers cannot open private history');
    return {passed:checks.length,checks};
  }finally{
    catalogueDialog.close();closeCatalogueHistory();
    catalogue=saved.catalogue;catalogueAuth=saved.catalogueAuth;catalogueManager=saved.catalogueManager;
    catalogueConnected=saved.catalogueConnected;catalogueError=saved.catalogueError;
    stockDatabase=saved.stockDatabase;managerAvatarError=saved.managerAvatarError;
    if(saved.avatar===null)localStorage.removeItem(MANAGER_AVATAR_KEY);
    else localStorage.setItem(MANAGER_AVATAR_KEY,saved.avatar);
    current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;lang=saved.lang;q.value=saved.query;
    markedWines=saved.markedWines;catalogueBusy=false;
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);
    else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    C=catalogue?catalogue.getData():window.WINE_DATA;totalSelections=countDistinctBottles();
    updatedAt=saved.updatedAt;updateDateUnavailable=saved.updateDateUnavailable;
    updateLanguageUI();updateStaffUI();navR();render();updateCatalogueUI();
  }
};
