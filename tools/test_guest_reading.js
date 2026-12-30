/* Load on a fresh local preview without Firebase, then await runGuestReadingTests(). */
window.runWineFamilyChecks=()=>{
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const family=id=>nav.querySelector(`[data-family="${id}"]`);
  const category=id=>nav.querySelector(`.navcat[data-cat="${id}"]`);
  if(lang!=='en')langToggle.click();
  welcomeCover.click();
  assert(['sparkling','white','red'].every(id=>family(id).getAttribute('aria-expanded')==='false'),
    'The three guest families start collapsed');
  family('sparkling').click();
  assert(category('c26').offsetHeight&&category('c26').textContent.trim()==='International Sparkling'&&
    !category('c10')&&!pageStrip.querySelector('[data-category="c10"]'),'Sparkling opens without a separate collection page');
  const bundled=window.WINE_DATA.find(value=>value.id==='c10');
  const [section]=bundled.sections,[wine]=section.items;
  const key=catalogue.key(bundled,section,wine);
  const addition={...wine,catalogueId:'added-wine-family-test',v:'NV',name:'Test legacy addition',priceZh:wine.price};
  const state=catalogue.stateFromRemote({
    prices:{edit:{key,price:'$9,876',priceZh:'$9,876'}},
    additions:{added:{categoryId:'c10',sectionName:section.name,item:addition}}
  });
  const merged=guestCatalogue(catalogue.getData(false,state)).find(value=>value.id==='c11');
  const winesIn=name=>merged.sections.find(value=>value.name===name).items;
  assert(winesIn('Vintage').some(item=>item.layoutSourceKey===key&&item.price==='$9,876')&&
    winesIn('Non-Vintage').some(item=>item.layoutSourceKey===addition.catalogueId),
    'Legacy price edits and additions follow their new Champagne sections');
  for(const [label,name] of [['Grande Cuvée 172','Non-Vintage'],['Krug, Vintage','Vintage'],
    ['Rosé 27','Rose'],['Clos du Mesnil','Blanc de Blancs']]){
    assert(winesIn(name).some(item=>item.name.includes(label)),`${label} appears under ${name}`);
  }
  category('c11').click();
  const champagne=pageCategories().find(value=>value.id==='c11');
  assert(bundled.sections.every(original=>!nav.querySelector(`.navsub[data-cat="c11"][data-group="${CSS.escape(original.name)}"]`)&&
    original.items.every(wine=>
    champagne.sections.some(section=>section.items.some(item=>item.layoutSourceKey===catalogue.key(bundled,original,wine))))),
    'Every former collection listing is on Champagne without producer navigation buttons');
  const white=family('white'),sidebar=nav.closest('.side');
  const whitePanel=document.getElementById(white.getAttribute('aria-controls'));
  const collapsedChevron=getComputedStyle(white.querySelector('.chev')).transform;
  const collapsedColor=getComputedStyle(white).backgroundColor;
  sidebar.scrollTop+=white.getBoundingClientRect().bottom-sidebar.getBoundingClientRect().bottom+4;
  white.click();
  const expanded=family('white'),panel=document.getElementById(whitePanel.id);
  assert(getComputedStyle(expanded.querySelector('.chev')).transform!==collapsedChevron&&
    getComputedStyle(expanded).backgroundColor!==collapsedColor&&getComputedStyle(panel).borderInlineStartWidth==='3px'&&
    category('c14').getBoundingClientRect().left>expanded.getBoundingClientRect().left,
    'An open family has a distinct header, flipped chevron, and inset child panel');
  assert(category('c14').getBoundingClientRect().bottom<=sidebar.getBoundingClientRect().bottom+1,
    'Opening at the bottom of the sidebar brings the first child into view');
  assert(getComputedStyle(panel).animationName===(matchMedia('(prefers-reduced-motion: reduce)').matches?'none':'nav-family-reveal'),
    'Opening animates only when reduced motion is not requested');
  category('c14').click();
  const region=()=>nav.querySelector('.navsub[data-cat="c14"][data-group="Burgundy"]:not([data-section])');
  region().click();
  nav.querySelector('.nav-region[data-cat="c14"][data-section="Santenay"]').click();
  family('white').click();
  assert(!category('c14').offsetHeight&&current==='c14'&&activeSection==='Santenay'&&document.activeElement===family('white'),
    'Collapsing the family retains the active sub-region and focuses the disclosure');
  family('white').click();
  assert(region().getAttribute('aria-expanded')==='true'&&
    nav.querySelector('.nav-region[data-section="Santenay"][aria-current="page"]').offsetHeight,
    'Reopening reveals the same selected sub-region');
  langToggle.click();
  assert(family('white').textContent.includes('白葡萄酒')&&category('c26').textContent.includes('國際氣泡酒')&&
    document.documentElement.scrollWidth<=innerWidth,'Family labels translate and fit the viewport');
  langToggle.click();
  return 'Wine family and Champagne merge checks passed';
};

window.runFeaturedLanguageChecks=()=>{
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  if(lang!=='en')langToggle.click();
  navigateToCategory(pageCategories().find(category=>category.id==='c0'));
  const assertEnglish=()=>{
    const feature=main.querySelector('.wotm-guest-page');
    assert(feature.querySelector('.hero-wotm h2').textContent.includes('Wine of the Month')&&
      feature.querySelector('.wotm-copy [lang="en"]')&&
      !feature.querySelector('[lang="zh-Hant-HK"]')&&!/\p{Script=Han}/u.test(feature.textContent),
      'The English feature renders no Chinese text in its heading, wine name, notes, prices or footer');
  };
  assertEnglish();
  langToggle.click();
  assert(main.querySelector('.hero-wotm h2 [lang="zh-Hant-HK"]')&&
    main.querySelector('.wotm-summary h2 [lang="zh-Hant-HK"]')&&main.querySelector('.wotm-copy [lang="zh-Hant-HK"]'),
    'Switching to Chinese restores the translated heading, wine name and note');
  langToggle.click();
  assertEnglish();
  return 'Wine of the Month language checks passed';
};

window.runGuestTypographyChecks=async()=>{
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const family=(selector,pseudo)=>getComputedStyle(document.querySelector(selector),pseudo).fontFamily;
  for(const [language,serif] of [['en','Baskerville'],['zh','Wine List Song']]){
    if(lang!==language)langToggle.click();
    assert(family('.welcome-subtitle').includes(serif)&&family('.welcome-credit').includes(serif),
      `${language}: the welcome cover uses the menu serif`);
    welcomeCover.click();
    navigateToCategory(pageCategories().find(category=>category.id==='c2'));
    for(const selector of ['.side h1','.navcat','.hero h2','.section h3','.wine .name',
      '.wine .vintage','.wine .price','.legal','.status .lang-toggle','.status .search']){
      assert(family(selector).includes(serif),`${language}: ${selector} uses the menu serif`);
    }
    assert(family('.search','::placeholder')===family('.search-capsule','::before'),
      `${language}: search sizing is measured in the same font as the placeholder`);
    const regular=getComputedStyle(nav.querySelector('.navcat:not(.nav-featured)'));
    const featured=[...nav.querySelectorAll('.navcat.nav-featured')].map(button=>getComputedStyle(button));
    assert(featured.length===4&&regular.boxShadow==='none'&&
      featured.every(style=>style.fontWeight===regular.fontWeight&&style.boxShadow!=='none'&&style.textShadow==='none'),
      `${language}: the big four use the regular weight with a glow around the button, not the text`);
    if(language==='zh'){
      const faces=await document.fonts.load('20px "Wine List Song"','葡萄酒');
      assert(faces.some(face=>face.status==='loaded')&&family('.wine .english-name').includes('Baskerville'),
        'The Song font loads while bilingual English names retain the English serif');
    }
    await document.fonts.ready;
    assert(document.documentElement.scrollWidth<=innerWidth,`${language}: the serif type fits the viewport`);
  }
  document.documentElement.classList.add('manager-mode');
  try{
    assert(!family('body').includes('Wine List Song'),'The guest font does not replace Manager Mode typography');
  }finally{document.documentElement.classList.remove('manager-mode');}
  return 'Guest typography checks passed';
};

window.runGuestReadingTests=async()=>{
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const search=async value=>{
    q.value=value;q.dispatchEvent(new Event('input'));
    if(phoneLayout.matches)await new Promise(resolve=>setTimeout(resolve,200));
    return [...main.querySelectorAll('.wine')];
  };
  assert(!staffUnlocked()&&welcomeCover.textContent.includes('Tap to explore'),'The welcome cover explains how to enter');
  welcomeCover.click();
  assert(!main.querySelector('.wotm-ribbon')&&main.querySelector('.wotm-copy'),'Guest feature keeps the story without the repeated label');
  assert(main.querySelector('.wotm-copy [lang="en"]')&&!main.querySelector('.wotm-copy [lang="zh-Hant-HK"]')&&
    main.querySelectorAll('.wotm-price-line').length===2&&main.querySelector('.wotm-guest-page').lastElementChild.matches('footer.legal'),
    'The English guest feature shows the English tasting note, the two PDF offers and the service terms');
  assert((await search('dom perignon')).length===(await search('Dom Pérignon')).length&&main.querySelectorAll('.wine').length>0,'Search ignores accents');
  assert((await search('2024 Jean Marc Vincent')).length===1,'Producer and vintage can be entered in either order without the hyphen');
  assert((await search('Cos d’Estournel')).length>0,'Search accepts a curly apostrophe');
  assert((await search('霞多麗')).length===(await search('莎當妮')).length&&main.querySelectorAll('.wine').length>0,'Search recognizes both Chinese Chardonnay spellings');
  const wiston=await search('Wiston');
  assert(wiston.length===1&&wiston[0].querySelectorAll('.guest-price-line').length===2&&
    wiston[0].innerText.includes('HK$288')&&wiston[0].innerText.includes('HK$1,580'),
    'Wiston search merges repeated listings without losing either price');
  assert(main.querySelector('.search-service-charge').textContent.includes('10%'),'Search shows the service charge');
  const champagne=pageCategories().find(category=>category.id==='c11');
  assert(!champagne.sections.some(section=>section.items.some(item=>item.name.includes('Wiston')))&&
    pageCategories().find(category=>category.id==='c26').sections.some(section=>section.items.some(item=>item.name.includes('Wiston'))),
    'Wine remains under Sparkling Wine but is not repeated under Champagne');
  const sameName={v:'2020',name:'Estate Test',price:'$950'};
  const group=guestWineListings([{id:'test',title:'Test',sections:[{items:[
    sameName,{...sameName,price:'$950 · 375 ml'},{...sameName,v:'2021'}, {...sameName,name:'Estate Test Reserve'}
  ]}]}]);
  assert(group.size===4,'Different vintages, bottle sizes, and cuvées stay separate');
  assert(guestSearchRank('estate test',{}, {},sameName)>guestSearchRank('estate test',{}, {},{...sameName,name:'Estate Test Reserve'}),
    'An exact name ranks above a longer related name');
  wiston[0].querySelector('.guest-save').click();
  let rows=await search('Jean Marc Vincent');
  rows.forEach(row=>row.querySelector('.guest-save').click());
  rows=await search('Xian Heng');
  rows.find(row=>row.innerText.includes('HK$388')).querySelector('.guest-save').click();
  assert(guestSaved.size===3&&document.querySelector('#guest-save-notice').textContent.includes('up to three'),'Guest shortlist holds three choices');
  guestShortlistToggle.click();
  assert(guestShortlist.querySelectorAll('li').length===3&&!guestShortlist.querySelector('.seat-controls,.glass-controls'),'Guest shortlist contains no service controls');
  guestShortlist.querySelector('[data-remove]').click();
  guestShortlist.close();
  assert(guestSaved.size===2,'Guests can remove a saved choice');
  rows.find(row=>row.innerText.includes('HK$388')).querySelector('.guest-save').click();
  langToggle.click();
  guestShortlistToggle.click();
  const huadiao=[...guestShortlist.querySelectorAll('li')].find(row=>row.textContent.includes('咸亨'));
  assert(huadiao?.textContent.includes('杯裝')&&!huadiao.textContent.includes('原瓶')&&!huadiao.textContent.includes('NA'),'Chinese shortlist shows only the available pour');
  assert(main.querySelector('.search-service-charge').textContent.includes('加一'),'Search service charge is bilingual');
  guestShortlist.close();
  langToggle.click();
  await search('');
  assert(!pageStrip.offsetHeight&&navToggle.getAttribute('aria-expanded')==='true'&&
    getComputedStyle(nav.closest('.side')).visibility==='visible','Guest navigation starts with the classic sidebar');
  navToggle.click();
  assert(pageStrip.offsetHeight>0&&navToggle.getAttribute('aria-expanded')==='false',
    'Hiding the sidebar switches to the bottom page strip, including in portrait');
  assert(!pageStrip.querySelector('[data-category="c1"]'),'The default layout keeps Seasonal Selection hidden');
  const page=pageStrip.querySelector('.page-thumb[data-category="c14"]');
  const nextId=page.nextElementSibling.dataset.category;
  page.click();
  assert(current==='c14'&&!activeGroup,'The bottom page strip opens the whole category');
  for(const [type,clientX] of [['touchstart',240],['touchmove',120],['touchend',120]]){
    const event=new Event(type,{bubbles:true,cancelable:true});
    const point={clientX,clientY:100};
    Object.assign(event,{touches:type==='touchend'?[]:[point],changedTouches:[point]});
    main.dispatchEvent(event);
  }
  assert(current===nextId,'Swiping with the sidebar hidden turns to the next visible category');
  navToggle.click();
  for(const id of ['c14','c20']){
    const category=nav.querySelector(`.navcat[data-cat="${id}"]`);
    if(category.getAttribute('aria-expanded')!=='true')category.click();
    nav.querySelector(`.navsub[data-cat="${id}"][data-group="Burgundy"]`).click();
    assert([...main.querySelectorAll('h3')].some(heading=>heading.textContent==='Santenay'),'Santenay is reachable under Burgundy');
  }
  const hautBrion=await search('2010 Haut Brion Blanc');
  const hautBrionName=hautBrion[0]?.querySelector('.name');
  assert(hautBrion.length===1&&hautBrionName?.childElementCount===0&&
    hautBrionName.textContent==='Château Haut-Brion Blanc, Pessac-Léognan, Bordeaux, France',
    'Haut-Brion and its appellation render as one uninterrupted name in search');
  const selosse=await search('Selosse Sous le Mont');
  assert(selosse.length===1&&selosse[0].querySelector('.name').textContent.endsWith('Extra Brut, Mareuil-sur-Aÿ Premier Cru, Champagne, France'),
    'The corrected Selosse classification stays in the wine name');
  const maltroye=await search('2001 batard maltroye');
  assert(maltroye.length===1&&maltroye[0].querySelector('.guest-price-line').textContent==='HK$17,280 · Magnum',
    'All three appearances of the same magnum resolve to one price with the bottle format');
  const hamilton=await search('2025 Hamilton Russell');
  assert(hamilton.length===1&&[...hamilton[0].querySelectorAll('.guest-price-line')].map(line=>line.textContent).join('|')===
    'Glass HK$268|Bottle HK$1,280','Hamilton Russell groups the new glass offer with the main-list bottle');
  const rewa=await search('2020 Domaine Rewa');
  assert(rewa.length===1&&rewa[0].querySelector('.guest-price-line').textContent==='HK$980',
    'Domaine Rewa remains available by the bottle only');
  for(const [query,glass,bottle] of [
    ['2023 Henin Bulle Libre','HK$368','HK$1,980'],
    ['2025/26 Bull Paddock','HK$220','HK$1,080']
  ]){
    const offers=await search(query);
    assert(offers.length===1&&[...offers[0].querySelectorAll('.guest-price-line')].map(line=>line.textContent).join('|')===
      `Glass ${glass}|Bottle ${bottle}`,`${query} combines the current glass and bottle listings`);
  }
  for(const chinese of [false,true]){
    if(chinese)langToggle.click();
    const p3=(await search('dom perignon p3')).find(row=>row.dataset.v==='1992/1993');
    const vintage=p3.querySelector('.vintage'),range=document.createRange();
    range.selectNodeContents(vintage);
    assert(range.getClientRects().length===1&&vintage.getBoundingClientRect().right<=p3.querySelector('.name').getBoundingClientRect().left&&
      p3.querySelector('.guest-price-line').textContent.includes('HK$43,000'),'Paired P3 vintage fits without wrapping or overlapping');
    const water=await search('Be WTR');
    assert(water[0].querySelector('.guest-price-line').textContent.includes(chinese?'無限添飲':'Bottomless'),
      'Search retains the localized serving qualifier for the water offer');
  }
  langToggle.click();
  await Promise.allSettled(main.getAnimations().map(animation=>animation.finished));
  assert(document.documentElement.scrollWidth<=innerWidth,'Guest layout fits the viewport without horizontal overflow');
  return 'Guest reading checks passed';
};
