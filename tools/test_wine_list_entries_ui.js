/* Load in the app preview, then runWineEntryUITests(). No database writes. */
window.runWineEntryUITests=()=>{
  const saved={C,totalSelections,lang,current,activeGroup,openCat,query:q.value,
    staff:localStorage.getItem(STAFF_SESSION_KEY)};
  const checks=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  try{
    C=window.WINE_DATA;totalSelections=countDistinctBottles();
    current='c1';activeGroup=null;q.value='';lang='en';updateLanguageUI();navR();render();
    assert(main.querySelector('h2').textContent==='Seasonal Selection'
      &&nav.textContent.includes('Seasonal Selection'),'Seasonal Selection appears in the English heading and navigation');
    lang='zh';updateLanguageUI();navR();render();
    assert(main.querySelector('h2').textContent==='季節精選'&&nav.textContent.includes('季節精選'),
      'Seasonal Selection appears in the Chinese heading and navigation');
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
      ['Hamilton Russell','2025','$1,280',1],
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
          assert(meta.textContent===totalSelections+' '+ui().selections,
            `${manager?'Manager':'Guest'} ${language} ${query?'search':'category'} header keeps the selection count without an Updated date`);
        }
      }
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
