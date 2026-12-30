/* Load in the app preview, then runWineEntryUITests(). No database writes. */
window.runGrowerHeadingChecks=(assert=(value,message)=>{if(!value)throw new Error(message);})=>{
  for(const [language,champagne,growerSparkling,white] of [
    ['en','Champagne','Grower Sparkling','White'],
    ['zh','香檳','小農氣泡酒','白葡萄酒']
  ]){
    lang=language;updateLanguageUI();openCat='';navR();
    const category=nav.querySelector('.navcat[data-cat="c2"]');
    if(language==='en')assert(category.querySelector('span').textContent==='Wine By The Glass',
      'The English navigation uses the requested Wine By The Glass spelling');
    category.click();
    const buttons=()=>[...nav.querySelectorAll('.navsub[data-cat="c2"]')];
    assert(buttons().slice(0,3).map(button=>button.textContent).join('|')===[champagne,growerSparkling,white].join('|'),
      `${language}: Champagne and Grower Sparkling are the only sparkling headings`);
    buttons()[0].click();
    const englishName=entry=>entry.querySelector('.english-name')?.textContent??entry.dataset.name;
    const champagnes=[...main.querySelectorAll('.wine')];
    assert(main.querySelector('h2')?.textContent===champagne&&champagnes.length===5&&
      ['Ruinart','Romain Hénin','Billecart-Salmon'].every((name,index)=>englishName(champagnes[index+1]).includes(name)),
      `${language}: Champagne includes Hénin between Ruinart and Billecart-Salmon`);
    const first=main.querySelector('.wine');
    assert(!main.querySelector('.wine-ai-button'),`${language}: guest wine rows do not render Ask AI`);
    const prices=[...first.querySelectorAll('.guest-price-line')].map(line=>line.textContent);
    assert(prices.join('|')===(language==='en'?'Glass HK$268|Bottle HK$1,538':'杯裝 HK$268|原瓶 HK$1,538')
      &&first.dataset.price.includes('$1,538')&&!first.dataset.price.includes('HK$'),
      `${language}: guest rows label glass and bottle prices without changing the saved price`);
    buttons()[1].click();
    const entries=[...main.querySelectorAll('.wine')];
    assert(main.querySelector('h2')?.textContent===growerSparkling&&entries.length===2
      &&['Silver Heights','Wiston Estate'].every((name,index)=>englishName(entries[index]).includes(name)),
      `${language}: Grower Sparkling lists only Silver Heights and Wiston Estate`);
  }
};

window.runWineEntryUITests=()=>{
  const saved={C,totalSelections,lang,current,activeGroup,openCat,query:q.value,
    staff:localStorage.getItem(STAFF_SESSION_KEY)};
  const checks=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  try{
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    C=window.WINE_DATA;totalSelections=countDistinctBottles();
    current='c0';activeGroup=null;q.value='';render();
    assert(main.querySelector('.wotm-feature')&&!main.querySelector('.wine-ai-button'),
      'Guest Wine of the Month does not render an Ask AI button');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
    assert(main.querySelector('.wotm-feature .wine-ai-button'),'Manager Wine of the Month retains Ask AI');
    lockStaffMode();
    assert(!main.querySelector('.wine-ai-button'),'Locking Manager Mode immediately removes Ask AI');
    current='c1';activeGroup=null;q.value='';lang='en';updateLanguageUI();navR();render();
    assert(main.querySelector('h2').textContent==='Seasonal Selection'
      &&nav.textContent.includes('Seasonal Selection'),'Seasonal Selection appears in the English heading and navigation');
    lang='zh';updateLanguageUI();navR();render();
    assert(main.querySelector('h2').textContent==='季節精選'&&nav.textContent.includes('季節精選'),
      'Seasonal Selection appears in the Chinese heading and navigation');
    assert(!document.querySelector('.status a[href*=".pdf"]'),
      'The guest toolbar does not link to a PDF');
    runGrowerHeadingChecks(assert);
    lang='en';updateLanguageUI();current='c21';activeGroup='Spain';openCat='c21';navR();render();
    const region=[...main.querySelectorAll('.section')].find(section=>section.querySelector('h3')?.textContent==='Arlanza');
    assert(region?.textContent.includes('Cerro Cerezo')&&region.textContent.includes('$2,280'),
      'The new Arlanza wine is visible inside Spain navigation, not just global search');
    activeGroup=null;
    for(const [name,vintage,price,count] of [
      ['Smith Haut Lafitte Blanc','2013','$2,880',1],
      ['Clos de la Pucelle','2020','$4,280',2],
      ['Rauzan-Ségla','2014','$2,280',1],
      ['Pontet Canet','2013','$2,480',1],
      ['Charlopin Tissier','2023','$1,580',2],
      ['Amiot-Servelle','2021','$3,280',1],
      ['Cerro Cerezo','2021','$2,280',1],
      ['Annamaria Clementi','1980','$9,880',1],
      ['Ferrari','2015','$1,580',1],
      ['Jacques Carillon','2022','$2,480',2],
      ['Clos du Cailleret','2008','$4,680',2],
      ['Robert Groffier','2021','$5,680',2],
      ['Yeringberg Chardonnay','2021','$1,380',1],
      ['Schubert','2021','$1,380',1]
    ]){
      q.value=name;render();
      const entries=[...main.querySelectorAll('.wine')].filter(entry=>entry.dataset.v===vintage);
      assert(entries.length===count&&entries.every(entry=>entry.dataset.price===price),
        `${name} ${vintage} renders ${count} listing(s) at ${price}`);
    }
    lang='zh';updateLanguageUI();q.value='';activeGroup=null;
    let chineseListings=0;
    for(const category of C){
      current=category.id;render();
      const entries=[...main.querySelectorAll('.wine,.wotm-feature')];
      const expected=category.sections.flatMap(section=>section.items)
        .filter(item=>staffUnlocked()||!item.catalogueHidden).length;
      assert(entries.length===expected&&entries.every(entry=>{
        const primary=entry.querySelector('.primary-name'),english=entry.querySelector('.english-name');
        return primary&&/[\u3400-\u9fff]/.test(primary.textContent)&&english?.textContent.trim();
      }),`${category.title}: every displayed entry has a Chinese primary name and its English original`);
      chineseListings+=entries.length;
    }
    for(const manager of [false,true]){
      if(manager)localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));
      else localStorage.removeItem(STAFF_SESSION_KEY);
      updateStaffUI();current=C[0].id;activeGroup=null;
      for(const language of ['en','zh']){
        lang=language;updateLanguageUI();
        for(const query of ['','Chardonnay']){
          q.value=query;render();
          assert(!meta.textContent&&!st.textContent,
            `${manager?'Manager':'Guest'} ${language} ${query?'search':'category'} header omits the selection count and update date`);
        }
      }
    }
    const fixture=[
      {id:'c2',sections:[{name:'Champagne',items:[
        {name:'Example Brut',v:'NV',price:'Glass $300 · Bottle $1,500'},
        {name:'Glass Only',v:'NV',price:'Glass $300'},
        {name:'Hidden Brut',v:'NV',price:'$1,499',catalogueHidden:true}
      ]}]},
      {id:'c11',sections:[{name:'Champagne',items:[
        {name:'Example Brut',v:'NV',price:'$1,600'},
        {name:'Example Brut Magnum',v:'NV',price:'$3,000'}
      ]}]},
      {id:'c26',sections:[{name:'Sparkling Wine',items:[{name:'Other Brut',v:'NV',price:'$1,200'}]}]},
      {id:'c14',sections:[{name:'White',items:[
        {name:'White A',v:'2021',price:'Carafe $720 · Bottle $1,000'},
        {name:'White B',v:'2021',price:'$2,000'}
      ]}]},
      {id:'c20',sections:[{name:'Red',items:[
        {name:'Red A',v:'2020',price:'$3,999'},
        {name:'Red B',v:'2020',price:'$8,000'},
        {name:'Red C',v:'2020',price:'Glass $300'}
      ]}]}
    ];
    const report=catalogueOverview(fixture);
    const [champagne,white,red]=report.priceGroups;
    assert(report.wines===9&&report.total===9&&report.types.champagne===3&&report.types.sparkling===1
      &&champagne.otherFormats===1&&champagne.unpriced===1&&champagne.priced===1
      &&champagne.median===1500&&champagne.bands.join(',')==='0,1,0,0,0',
    'Analysis deduplicates visible wines and uses the lowest eligible bottle price and correct band');
    assert(white.median===1500&&white.min===1000&&white.max===2000&&white.bands.join(',')==='0,1,1,0,0'
      &&red.unpriced===1&&red.median===5999.5&&red.bands.join(',')==='0,0,1,0,1',
    'White and red use comparable price bands, exclude carafe and glass prices, and calculate their own medians');
    lockStaffMode();
    for(const language of ['en','zh']){
      lang=language;updateLanguageUI();openCatalogueOverview();
      assert(!overviewDialog.open&&wineListTitle.hidden&&!guestWineListTitle.hidden,`${language}: guests cannot open wine list analysis`);
      localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
      assert(!wineListTitle.hidden&&guestWineListTitle.hidden,`${language}: managers have an interactive title`);
      wineListTitle.click();
      assert(overviewDialog.open&&overviewDialog.querySelector('h2').textContent===catalogueText('Wine list analysis','酒單分析')
        &&overviewDialog.querySelector('.overview-summary strong').textContent===String(catalogueOverview(C).wines)
        &&overviewDialog.querySelector('[data-wine-type="white"] h3').textContent===catalogueText('White wine by bottle price','白葡萄酒瓶裝價格分佈')
        &&overviewDialog.querySelector('[data-wine-type="red"] h3').textContent===catalogueText('Red wine by bottle price','紅葡萄酒瓶裝價格分佈')
        &&wineListTitle.textContent===catalogueText('Master Wine List','葡萄酒及飲料全單'),
      `${language}: manager title opens the live catalogue analysis with white and red price breakdowns`);
      lockStaffMode();
      assert(!overviewDialog.open,`${language}: locking Manager Mode closes the analysis`);
    }
    return {passed:checks.length,checks,selections:totalSelections,chineseListings};
  }finally{
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);
    else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    updateStaffUI();
    C=saved.C;totalSelections=saved.totalSelections;lang=saved.lang;current=saved.current;
    activeGroup=saved.activeGroup;openCat=saved.openCat;q.value=saved.query;updateLanguageUI();navR();render();
  }
};
