/* Load on a fresh local app page without Firebase, then await runCatalogueChineseNameTests(). */
window.runCatalogueChineseNameTests=async()=>{
  const saved={catalogue,catalogueManager,catalogueConnected,catalogueAuth,staffSession,C,lang};
  const clipboard=Object.getOwnPropertyDescriptor(navigator,'clipboard');
  let copied='',fail=false;
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
  try{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{async writeText(value){
      if(fail)throw new Error('Clipboard denied in test');
      copied=value;
    }}});
    const uid='name-helper-test';
    catalogueAuth={currentUser:{uid}};
    staffSession={uid,name:'Test',expires:Date.now()+60000};
    catalogueManager=catalogueConnected=true;
    catalogue={ready:true,pending:false};
    lang='en';
    C=[{id:'c14',title:'White Wines - France',sections:[{name:'Burgundy',items:[
      {name:'Bourgogne Blanc, Domaine du Test',nameZh:'測試酒莊，勃艮第白葡萄酒',v:'2024',price:'DO NOT COPY'},
      {name:'Bourgogne Blanc, Domaine du Test',nameZh:'隱藏酒款',v:'2024',catalogueHidden:true},
      {name:'Hidden Bourgogne Blanc',nameZh:'未公開名稱',v:'2024',catalogueHidden:true},
      {name:'Vintage Label',nameZh:'2020 年珍藏',v:'2020'}
    ]}]}];
    showCatalogueDialog();
    const form=catalogueDialog.querySelector('form'),fields=form.elements;
    const suggest=()=>form.querySelector('[data-name-suggestion]').click();
    const set=(field,value)=>{
      fields.namedItem(field).value=value;
      fields.namedItem(field).dispatchEvent(new Event('input',{bubbles:true}));
    };
    suggest();
    assert(form.querySelector('[role="status"]').textContent.includes('Enter the English name'),'Requires the English name');
    set('name','BOURGOGNE BLANC, Domaine du Test');set('v','2025');suggest();
    assert(fields.nameZh.value==='測試酒莊，勃艮第白葡萄酒'&&!copied,'Reuses one unambiguous visible catalogue name');
    set('name','New Bourgogne Blanc');
    assert(!fields.nameZh.value,'Changing identity clears an unedited reused name');
    set('nameZh','自訂名稱');suggest();
    assert(fields.nameZh.value==='自訂名稱'&&!copied,'Does not replace a manually entered name');
    set('nameZh','');suggest();await flush();
    assert(copied.includes('Traditional Chinese (Hong Kong)')&&copied.includes('測試酒莊，勃艮第白葡萄酒')
      &&!copied.includes('DO NOT COPY')&&!copied.includes('未公開名稱')&&!copied.includes('隱藏酒款'),
      'Copies a prompt with visible catalogue examples and no prices');
    const link=form.querySelector('a');
    assert(!link.parentElement.hidden&&link.href==='https://copilot.microsoft.com/'&&
      !fields.nameZh.value&&catalogueDialog.open,'Offers Copilot without saving or filling an unreviewed name');
    const items=C[0].sections[0].items;
    items.push({...items[0],nameZh:'不同中文名稱'});
    assert(catalogueChineseNameDraft(items[0].name,'2024','c14','Burgundy').prompt,
      'Conflicting matches are not auto-filled');
    assert(catalogueChineseNameDraft('Vintage Label','2024','c14','Burgundy').prompt,
      'A name containing an older vintage is not auto-filled');
    items.pop();
    fail=true;suggest();await flush();
    const manual=form.querySelector('textarea');
    assert(!manual.hidden&&manual.readOnly&&manual.value===copied,'Offers a manual prompt when clipboard access fails');
    set('name','Unfamiliar Cuvée');
    assert(manual.hidden&&link.parentElement.hidden&&!manual.value,'Clears an obsolete prompt after changing the wine');
    return 'Chinese name suggestion checks passed';
  }finally{
    catalogueDialog.close();
    ({catalogue,catalogueManager,catalogueConnected,catalogueAuth,staffSession,C,lang}=saved);
    if(clipboard)Object.defineProperty(navigator,'clipboard',clipboard);
    else delete navigator.clipboard;
  }
};
