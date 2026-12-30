/* Load in the app preview, then await runBottomNavigationTests(). No database writes. */
window.runBottomNavigationTests=async(pointerType='touch')=>{
  const saved={staff:localStorage.getItem(STAFF_SESSION_KEY),current,activeGroup,activeSection,regionExpanded,openCat,lang,
    query:q.value,navigationHidden,scrollY,stripScroll:pageStrip.scrollLeft,
    hidden:Object.getOwnPropertyDescriptor(document,'hidden')};
  const checks=[],assert=(value,message)=>{if(!value)throw new Error(message);checks.push(message);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const send=(type,target,point,pointerId=91)=>target.dispatchEvent(new PointerEvent(type,{
    bubbles:true,cancelable:true,pointerType,pointerId,isPrimary:true,button:0,clientX:point.x,clientY:point.y
  }));
  const category=C.find(c=>c.id==='c14'),groups=navChildren(category),chosen=groups[2];
  const prepare=async(c=category)=>{
    const button=[...pageStrip.querySelectorAll('.page-thumb')].find(item=>item.dataset.category===c.id);
    button.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'});await wait(60);
    const box=button.getBoundingClientRect(),point={x:box.left+box.width/2,y:box.top+box.height/2};
    assert(document.elementFromPoint(point.x,point.y)?.closest('.page-thumb')===button,
      'Real hit-testing reaches the bottom category button');
    return {button,point};
  };
  const hold=async(c=category)=>{
    const press=await prepare(c);
    send('pointerdown',press.button,press.point);
    await wait(PAGE_CATEGORY_HOLD_MS+80);
    assert(pageSubcategoryPopup.open,'Holding the bottom category opens its subcategory popup');
    return press;
  };
  try{
    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    lang='en';navigationHidden=true;current='c0';activeGroup=activeSection=null;q.value='';
    updateLanguageUI();navR();render();await wait(100);
    assert(!pageStrip.hidden&&pageNavigationReady,'The customer bottom navigation is initialized');
    let press=await prepare();
    assert(press.button.getAttribute('aria-haspopup')==='dialog'
      &&press.button.getAttribute('aria-expanded')==='false',
      'Categories with children expose an accessible popup action');
    send('pointerdown',press.button,press.point);await wait(60);
    send('pointerup',press.button,press.point);
    press.button.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
    assert(current===category.id&&activeGroup===null&&!pageSubcategoryPopup.open,
      'A normal tap still opens the whole category without a popup');
    const before=current;
    press=await hold();
    assert(current===before&&activeGroup===null,'Long press does not navigate before a subcategory is chosen');
    assert(press.button.getAttribute('aria-expanded')==='true'
      &&pageSubcategoryPopup.querySelector('h2').textContent===category.title,
      'The popup identifies its parent category and expanded state');
    const options=[...pageSubcategoryPopup.querySelectorAll('.page-subcategory-option:not(.page-region-option)')];
    assert(options.length===groups.length&&options.every((option,index)=>option.textContent===groups[index].name),
      'The popup uses exactly the sidebar subcategories in their established order');
    assert(document.activeElement===options[0],'Opening the popup focuses its first subcategory');
    const popupBox=pageSubcategoryPopup.getBoundingClientRect(),stripBox=pageStrip.getBoundingClientRect();
    assert(popupBox.bottom<=stripBox.top-8&&popupBox.top>=8&&popupBox.left>=8&&popupBox.right<=innerWidth-8,
      'The popup fits the viewport above the bottom navigation');
    send('pointerup',pageSubcategoryPopup,press.point);
    press.button.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
    assert(pageSubcategoryPopup.open&&activeGroup===null,
      'Releasing the hold neither dismisses the popup nor activates the category underneath');
    options[2].click();
    assert(!pageSubcategoryPopup.open&&current===category.id&&activeGroup===chosen.name
      &&main.querySelector('h2').textContent===chosen.name,
      'Choosing a subcategory opens its wine page and closes the popup');
    assert(pageStrip.querySelector('.page-thumb.active')?.dataset.category===category.id
      &&nav.querySelector('.navsub.active')?.dataset.group===chosen.name,
      'Parent-category and sidebar-subcategory highlights follow the selection');
    assert(document.activeElement===pageStrip.querySelector('.page-thumb.active'),
      'Selection returns keyboard focus to the selected bottom category');
    const wineKeys=()=>[...main.querySelectorAll('.wine,.wotm-feature')].map(wine=>wine.dataset.wineKey).join('|');
    const popupWines=wineKeys();
    const sidebarButton=[...nav.querySelectorAll('.navsub')].find(button=>button.dataset.cat===category.id&&button.dataset.group===chosen.name);
    sidebarButton.click();
    assert(popupWines.length>0&&wineKeys()===popupWines,
      'Popup selection renders exactly the same wines as sidebar selection, including multi-section groups');
    press=await hold();
    assert(pageSubcategoryPopup.querySelector('[aria-current="page"]')?.textContent===chosen.name,
      'Reopening marks the current subcategory');
    pageSubcategoryPopup.querySelector('.page-subcategory-close').click();
    assert(!pageSubcategoryPopup.open&&document.activeElement===press.button
      &&press.button.getAttribute('aria-expanded')==='false',
      'Close dismisses the popup and restores focus and expanded state');
    press=await prepare();
    press.button.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
    assert(pageSubcategoryPopup.open,'Arrow Up opens subcategories without requiring a long press');
    pageSubcategoryPopup.dispatchEvent(new Event('cancel',{cancelable:true}));
    assert(!pageSubcategoryPopup.open&&document.activeElement===press.button,'Escape dismissal restores the originating button');
    press.button.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    assert(pageSubcategoryPopup.open,'Right-click/context-menu access opens the same subcategories');
    const outside={x:1,y:pageSubcategoryPopup.getBoundingClientRect().top+10};
    send('pointerdown',pageSubcategoryPopup,outside);
    assert(!pageSubcategoryPopup.open,'Pressing outside dismisses the popup');
    for(const action of ['move','scroll','cancel','release','leave','second-pointer']){
      press=await prepare();
      send('pointerdown',press.button,press.point);
      if(action==='move')send('pointermove',press.button,{x:press.point.x+25,y:press.point.y});
      if(action==='scroll')pageStrip.dispatchEvent(new Event('scroll'));
      if(action==='cancel')send('pointercancel',press.button,press.point);
      if(action==='release')send('pointerup',press.button,press.point);
      if(action==='leave')pageStrip.dispatchEvent(new PointerEvent('pointerleave'));
      if(action==='second-pointer')send('pointerdown',document.body,press.point,92);
      await wait(PAGE_CATEGORY_HOLD_MS+50);
      assert(!pageSubcategoryPopup.open&&!pageLongPress,`${action} cancels the hold without opening a stale popup`);
    }
    const plain=C.find(c=>navChildren(c).length===0);
    press=await prepare(plain);
    assert(!press.button.hasAttribute('aria-haspopup'),'Categories without subcategories do not advertise an empty popup');
    send('pointerdown',press.button,press.point);await wait(PAGE_CATEGORY_HOLD_MS+50);
    assert(!pageSubcategoryPopup.open&&!pageLongPress,'Holding a category without children never opens an empty popup');
    send('pointerup',press.button,press.point);press.button.click();
    assert(current===plain.id&&activeGroup===null,'Categories without children retain normal navigation');
    await hold();
    navigationHidden=false;updateNavigationToggle();
    assert(!pageSubcategoryPopup.open&&pageStrip.hidden,'Restoring the sidebar dismisses bottom subcategories');
    navigationHidden=true;updateNavigationToggle();
    await hold();q.value='Bordeaux';render();renderPageStrip();
    assert(!pageSubcategoryPopup.open&&pageStrip.hidden,'Searching dismisses the popup and hides the bottom bar');
    q.value='';render();renderPageStrip();
    await hold();window.dispatchEvent(new Event('resize'));
    assert(!pageSubcategoryPopup.open,'Viewport changes dismiss the popup instead of leaving it outside the viewport');
    press=await prepare();send('pointerdown',press.button,press.point);window.dispatchEvent(new Event('blur'));
    await wait(PAGE_CATEGORY_HOLD_MS+50);
    assert(!pageLongPress&&!pageSubcategoryPopup.open,'Window blur cancels a pending hold');
    lang='zh';updateLanguageUI();navR();render();
    await hold();
    assert(pageSubcategoryPopup.querySelector('h2').textContent===category.titleZh
      &&pageSubcategoryPopup.querySelector('.page-subcategory-option').textContent===groups[0].nameZh
      &&pageSubcategoryPopup.querySelector('.page-subcategory-close').textContent==='關閉',
      'Category titles, subcategories and dismissal are localized in Traditional Chinese');
    closePageSubcategories(false);
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
    const longest=C.reduce((best,c)=>navChildren(c).length>navChildren(best).length?c:best,C[0]);
    await hold(longest);
    assert(pageSubcategoryPopup.querySelectorAll('.page-subcategory-option').length===navChildren(longest).length
      &&getComputedStyle(pageSubcategoryPopup).backgroundColor==='rgb(16, 25, 19)',
      'Manager mode retains all subcategories in the dark terminal popup');
    pageSubcategoryPopup.style.maxHeight='180px';
    const list=pageSubcategoryPopup.querySelector('.page-subcategory-list');
    assert(list.scrollHeight>list.clientHeight&&getComputedStyle(list).overflowY==='auto',
      'Long subcategory lists scroll independently in a constrained viewport');
    list.lastElementChild.scrollIntoView({block:'nearest',behavior:'instant'});
    const last=list.lastElementChild.getBoundingClientRect(),listBox=list.getBoundingClientRect();
    assert(last.bottom<=listBox.bottom+1&&last.top>=listBox.top-1,
      'The last subcategory remains reachable without scrolling the wine page');
    pageSubcategoryPopup.style.removeProperty('max-height');
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    assert(!pageSubcategoryPopup.open&&!pageLongPress,'Hiding the document dismisses the popup and its pending work');
    return {pointerType,passed:checks.length,checks};
  }finally{
    cancelPageLongPress();closePageSubcategories(false);pageClickSuppressed=null;
    pageSubcategoryPopup.style.removeProperty('max-height');
    if(saved.hidden)Object.defineProperty(document,'hidden',saved.hidden);else delete document.hidden;
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    current=saved.current;activeGroup=saved.activeGroup;activeSection=saved.activeSection;openCat=saved.openCat;q.value=saved.query;
    regionExpanded=saved.regionExpanded;
    lang=saved.lang;navigationHidden=saved.navigationHidden;
    updateLanguageUI();updateStaffUI();navR();render();pageStrip.scrollLeft=saved.stripScroll;
    window.scrollTo({top:saved.scrollY,behavior:'instant'});
  }
};

window.runRegionalNavigationChecks=()=>{
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  welcomeCover.click();
  for(const [id,region,label] of [['c14','Burgundy','Meursault'],['c20','Bordeaux','Saint-Émilion'],['c20','Burgundy','Morey-Saint-Denis']]){
    const category=pageCategories().find(category=>category.id===id);
    navigateToCategory(category);
    const regionButton=()=>nav.querySelector(`.navsub[aria-expanded][data-cat="${id}"][data-group="${region}"]`);
    regionButton().click();
    const expected=category.sections.filter(section=>category.regionalNavigation.find(group=>group.name===region).sections.includes(section.name));
    const leaves=[...nav.querySelectorAll('.nav-region')];
    assert(leaves.map(button=>button.dataset.section).join('|')===expected.map(section=>section.name).join('|'),
      `${id} ${region} shows each populated section in catalogue order`);
    leaves.find(button=>button.dataset.section===label).click();
    const section=expected.find(section=>section.name===label);
    assert(main.querySelector('h2').textContent===pick(section,'name')&&main.querySelectorAll('.wine').length===section.items.length,
      `${label} opens only its own listings`);
    assert(nav.querySelector('.nav-region[aria-current="page"]').dataset.section===label,'The selected third-tier button is marked current');
    const heading=main.querySelector('h2');
    regionButton().click();
    assert(regionButton().getAttribute('aria-expanded')==='false'&&!nav.querySelector('.nav-region')
      &&document.activeElement===regionButton(),'Clicking the parent collapses tier three and restores focus');
    assert(main.querySelector('h2')===heading,'Collapsing keeps the selected sub-region page in place');
    regionButton().click();
    assert(regionButton().getAttribute('aria-expanded')==='true'&&main.querySelector('h2')===heading
      &&nav.querySelector('.nav-region[aria-current="page"]').dataset.section===label,'Reopening restores the navigation highlight without changing the page');
  }
  const italy=pageCategories().find(category=>category.id==='c12');
  navigateToCategory(italy);
  assert(!nav.querySelector('.navsub[data-cat="c12"][data-group="Liguria"],.navsub[data-cat="c12"][data-group="Umbria"]')
    && nav.querySelector('.navsub[data-cat="c12"][data-group="Marche"]'),'Empty Italian sections are absent while populated ones remain');
  const saved=C;
  try{
    C=C.map(category=>category.id==='c12'?{...category,sections:category.sections.map(section=>({...section,items:[]}))}:category);
    navR();render();
    assert(!nav.querySelector('.navcat[data-cat="c12"]')&&current!=='c12','An entirely empty category disappears and releases the current selection');
  }finally{C=saved;navR();render();}
  const france=pageCategories().find(category=>category.id==='c14');
  navigationHidden=true;updateNavigationToggle();navigateToCategory(france);
  openPageSubcategories(pageStrip.querySelector('[data-category="c14"]'),france);
  const option=[...pageSubcategoryPopup.querySelectorAll('.page-region-option')].find(button=>button.textContent===pick(france.sections.find(section=>section.name==='Chablis'),'name'));
  option.click();
  assert(!pageSubcategoryPopup.open&&activeSection==='Chablis','The bottom navigation opens the same third-tier destination');
  navigationHidden=false;updateNavigationToggle();
  return 'Regional navigation checks passed';
};
