/* Load in the app preview, then await runCatalogueUITests(). No real DB writes. */
window.runCatalogueUITests=async()=>{
  const saved={catalogue,catalogueAuth,catalogueManager,catalogueConnected,catalogueError,
    current,activeGroup,openCat,lang,query:q.value,markedWines,updatedAt,updateDateUnavailable,
    stockDatabase,staffSession};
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
    const unlock=()=>{
      staffSession={uid:catalogueAuth.currentUser.uid,name:'Marco',expires:Date.now()+60000};
      updateStaffUI();
    };
    const lock=()=>{staffSession=null;updateStaffUI();};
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
      if(path!=='wineCatalogue/auditV1')throw new Error('History must use the private audit path.');
      return historyRef;
    }};
    catalogueManager=true;catalogueConnected=true;catalogueError='';
    unlock();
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
    button.click();
    catalogueDialog.querySelector('[name="editAmount"]').value='2530';
    catalogueDialog.querySelector('form').requestSubmit();
    await settle();
    assert(other.find(key).item.price==='$2,530 · 375 ml'&&other.exportSource().includes('$2,530 · 375 ml'),
      'Editing an added item reaches another client and export without removing the serving size');
    const audit=Object.values(ref.audit).find(entry=>entry.action==='price');
    assert(audit?.previous==='$2,380 · 375 ml'&&audit.item.price==='$2,530 · 375 ml',
      'Price history preserves the old and new offer');
    current='c0';refreshCatalogue();
    main.querySelector('.catalogue-manage').click();
    const offers=catalogueDialog.querySelectorAll('[name="editAmount"]');
    assert(offers.length===2,'The featured listing has independent glass and carafe inputs');
    offers[1].value='6380';
    catalogueDialog.querySelector('form').requestSubmit();
    await settle();
    const featured=other.getData().find(category=>category.id==='c0').sections[0].items[0];
    assert(featured.price==='Glass (100 mL) $1,880 · Carafe (375 mL) $6,380'&&
      featured.priceZh==='杯裝（100毫升）$1,880 · 醒酒瓶（375毫升）$6,380',
      'Only the edited carafe amount changes, in both languages');
    const sakeCategory=catalogue.getData().find(value=>value.id==='c25');
    const sakeSection=sakeCategory.sections.find(value=>value.name==='Hyogo');
    const sake=sakeSection.items[0],sakeKey=catalogue.key(sakeCategory,sakeSection,sake);
    await catalogue.setPrices(sakeKey,[2030],sake);
    assert(other.find(sakeKey).item.v===''&&other.find(sakeKey).item.priceZh==='$2,030',
      'Existing entries without a vintage or a separate Chinese price can still be repriced');
    current='c23';refreshCatalogue();
    button=[...main.querySelectorAll('.catalogue-manage')].find(value=>value.dataset.catalogueKey===key);
    const markedCount=markedWines.length;
    button.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    assert(markedWines.length===markedCount,'Manage control does not trigger wine selection');
    button.click();
    catalogueDialog.querySelector('[data-action="visibility"]').click();
    await settle();
    assert(catalogue.find(key).item.catalogueHidden,'Hide action preserves manager entry');
    q.value='CATALOGUE UI TEST';
    lock();
    assert(main.querySelectorAll('.wine').length===0,'Customer search excludes the hidden item');
    assert(catalogueToolbar.hidden,'Customer mode hides the catalogue toolbar');
    unlock();
    assert(main.querySelector('.catalogue-hidden-label'),'Manager search identifies the hidden item');
    main.querySelector('.catalogue-manage').click();
    catalogueDialog.querySelector('[data-action="visibility"]').click();
    await settle();
    assert(!catalogue.find(key).item.catalogueHidden,'Restore action makes the item available');
    lock();
    assert(main.querySelectorAll('.wine').length===1,'Customer search sees a restored item');
    unlock();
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
    assert(catalogueHistoryDialog.querySelectorAll('.catalogue-history-entry').length===7&&
      catalogueHistoryDialog.textContent.includes('$2,380 · 375 ml → $2,530 · 375 ml'),
      'Manager history shows price changes alongside the other catalogue actions');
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
    lock();
    lateHistory({val:()=>copy(ref.audit)});
    assert(!catalogueHistoryDialog.open&&!catalogueHistoryDialog.textContent&&historyOff>0,
      'Manager lock detaches and clears private history, ignoring late callbacks');
    unlock();
    denyHistory=true;
    catalogueToolbar.querySelector('[data-action="history"]').click();
    assert(catalogueHistoryDialog.querySelector('[role="alert"]').textContent.includes('PERMISSION_DENIED <history>')&&
      catalogueHistoryDialog.querySelector('[role="alert"]').textContent.includes('紀錄讀取規則')&&
      !catalogueHistoryDialog.querySelector('history'),'Private history read errors are visible and safely escaped');
    closeCatalogueHistory();denyHistory=false;
    lang='en';updateLanguageUI();current='c2';activeGroup=null;q.value='';updateStaffUI();navR();render();
    assert(staffButton.textContent==='Marco'&&staffButton.getAttribute('aria-label')==='Lock staff mode'
      &&!document.querySelector('canvas,.animation-dialog,[data-cat="animation-library"],.nav-capsule-orb'),
      'Launch manager mode uses the text lock button and does not mount legacy artwork');
    const vintage=main.querySelector('.wine[data-v="2018"] .vintage');
    const range=document.createRange();range.selectNodeContents(vintage);
    assert(range.getClientRects().length===1&&vintage.scrollWidth<=vintage.clientWidth+1,
      'Manager vintage badges keep a complete four-digit year on one line');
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
    stockDatabase=saved.stockDatabase;
    current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;lang=saved.lang;q.value=saved.query;
    markedWines=saved.markedWines;catalogueBusy=false;
    staffSession=saved.staffSession;
    C=catalogue?catalogue.getData():window.WINE_DATA;totalSelections=countDistinctBottles();
    updatedAt=saved.updatedAt;updateDateUnavailable=saved.updateDateUnavailable;
    updateLanguageUI();updateStaffUI();navR();render();updateCatalogueUI();
  }
};
