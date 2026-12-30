function createGuestLayout({categories,itemKey,title,text,escape,isStaff,canPublish,onChange,publish}){
  const key='wineListGuestLayout';
  const path='settings/guestLayout';
  const sectionTitle=section=>text(section.nameEn??section.name,section.nameZh)||section.nameEn||section.name;
  const pattern=/^(?:-c[0-9]{1,3},)*c[0-9]{1,3}(?:,-?c[0-9]{1,3})*$/;
  const validOrder=value=>value==='default'||(typeof value==='string'&&value.length<=512&&pattern.test(value));
  const idPattern=/^c[0-9]{1,3}$/;
  const bounded=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
  const showcaseIds=new Set(['c1','c2','c6','c7','c10']);
  const featureFields={v:40,name:500,nameZh:500,price:500,priceZh:500,note:3500,noteZh:3500};
  const embeddedPhoto=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
  const localPhoto=/^images\/[a-z0-9][a-z0-9_.-]*\.(png|jpe?g|webp)$/i;
  const validPhoto=value=>typeof value==='string'&&value.length<=32000&&
    (value===''||localPhoto.test(value)||embeddedPhoto.test(value));
  function decode(value){
    if(value===null)value='default';
    if(validOrder(value))return {order:value,removed:[],titles:[],moves:[],feature:null,showcases:[]};
    if(typeof value==='string'&&value.length<=65536&&value.startsWith('v2:')){
      const {order,removed,titles,moves,feature=null,showcases=[]}=JSON.parse(value.slice(3));
      const entries=(list,size,check)=>Array.isArray(list)&&new Set(list.map(row=>row?.[0])).size===list.length&&
        list.every(row=>Array.isArray(row)&&row.length===size&&check(...row));
      const category=id=>typeof id==='string'&&idPattern.test(id);
      if(validOrder(order)&&Array.isArray(removed)&&removed.every(category)&&new Set(removed).size===removed.length&&
        entries(titles,3,(id,en,zh)=>category(id)&&bounded(en,100)&&bounded(zh,100))&&
        entries(moves,3,(key,id,section)=>bounded(key,2048)&&category(id)&&id!=='c0'&&bounded(section,500))&&
        (feature===null||(typeof feature==='object'&&Object.entries(featureFields).every(([field,max])=>bounded(feature[field],max))&&validPhoto(feature.image)))&&
        entries(showcases,2,(id,sections)=>showcaseIds.has(id)&&entries(sections,2,(section,items)=>
          bounded(section,500)&&entries(items,3,(key,en,zh)=>bounded(key,2048)&&
            ((en===''&&zh==='')||(bounded(en,500)&&bounded(zh,500))))))){
        return {order,removed,titles,moves,feature,showcases};
      }
    }
    throw new Error('Invalid published guest layout.');
  }
  const dialog=document.querySelector('#guest-layout-dialog');
  let published='default',base='default',baseline='default',draft=[],titles=new Map(),moves=new Map(),editing=null,readable=false,readError=false,busy=false,result='';
  let feature=null,showcases=new Map();
  try{
    const stored=localStorage.getItem(key);
    const layout=decode(stored);
    rows(layout.order,categories(),layout.removed);
    if(stored!==null)published=stored;
  }catch(error){console.warn('Guest layout cache unavailable:',error);}
  let firstSync=published==='default';

  function rows(value,source=categories(),removed=[]){
    const remaining=new Map(source.map(category=>[category.id,category]));
    const ordered=[];
    if(value!=='default'){
      for(const token of value.split(',')){
        const hidden=token.startsWith('-'),id=hidden?token.slice(1):token;
        if(remaining.delete(id))ordered.push({id,hidden});
      }
    }
    ordered.push(...[...remaining.values()].map(({id,guestHiddenByDefault})=>({id,hidden:guestHiddenByDefault===true})));
    const deleted=new Set(removed);
    ordered.forEach(row=>{row.removed=deleted.has(row.id);});
    if(ordered.length&&ordered.every(row=>row.hidden||row.removed))throw new Error('Keep at least one category visible.');
    return ordered;
  }
  function encodeOrder(list){
    const format=items=>items.map(({id,hidden})=>(hidden?'-':'')+id).join(',');
    const selected=format(list);
    return selected===format(rows('default'))?'default':selected;
  }
  function encode(){
    const order=encodeOrder(draft),removed=draft.filter(row=>row.removed).map(row=>row.id);
    if(!removed.length&&!titles.size&&!moves.size&&!feature&&!showcases.size)return order;
    return 'v2:'+JSON.stringify({order,removed,titles:[...titles].map(([id,names])=>[id,...names]),
      moves:[...moves].map(([key,target])=>[key,...target]),...(feature&&{feature}),
      ...(showcases.size&&{showcases:[...showcases].map(([id,sections])=>[id,[...sections]])})});
  }
  function loadDraft(value){
    const layout=decode(value);
    draft=rows(layout.order,categories(),layout.removed);
    titles=new Map(layout.titles.map(([id,...names])=>[id,names]));
    moves=new Map(layout.moves.map(([key,...target])=>[key,target]));
    feature=layout.feature;
    showcases=new Map(layout.showcases.map(([id,sections])=>[id,new Map(sections)]));
  }
  function listingRecords(source){
    return new Map(source.flatMap(category=>category.id==='c0'?[]:
      category.sections.flatMap(section=>section.items.filter(item=>item.price)
        .map(item=>[itemKey(category,section,item),{item,category,section}]))));
  }
  function project(source,titles,moves,feature=null,showcases=new Map()){
    const destinations=new Map(),transfers=[];
    const output=source.map(category=>{
      const names=titles.get(category.id);
      const sections=category.sections.map(section=>{
        const items=[];
        destinations.set(JSON.stringify([category.id,section.name]),items);
        for(const item of section.items){
          const key=itemKey(category,section,item),target=moves.get(key);
          if(target&&category.id!=='c0'&&(target[0]!==category.id||target[1]!==section.name)){
            transfers.push({key,item,target,items});
          }else items.push(item);
        }
        return {...section,items};
      });
      return names?{...category,title:names[0],titleZh:names[1],layoutRenamed:true,sections}:{...category,sections};
    });
    for(const {key,item,target,items} of transfers){
      const destination=destinations.get(JSON.stringify(target));
      if(destination)destination.push({...item,layoutSourceKey:key});
      else items.push(item);
    }
    if(feature){
      const monthly=output.find(category=>category.id==='c0');
      if(monthly?.sections.length){
        const wine=Object.fromEntries(Object.keys(featureFields).map(field=>[field,feature[field]]));
        monthly.sections[0].items=[{...wine,image:feature.image,layoutFeature:true}];
        monthly.sections.slice(1).forEach(section=>{section.items=[];});
      }
    }
    if(showcases.size){
      const records=listingRecords(source);
      for(const category of output){
        const arranged=showcases.get(category.id);
        if(!arranged)continue;
        for(const section of category.sections){
          const entries=arranged.get(section.name);
          if(!entries)continue;
          section.items=entries.flatMap(([key,price,priceZh])=>{
            const record=records.get(key);
            return record?[{...record.item,layoutHighlight:true,...(price&&{price,priceZh}),
              ...(record.category.id!==category.id||record.section.name!==section.name?{layoutSourceKey:key}:{})}]:[];
          });
        }
      }
    }
    return output;
  }
  function categoriesForLayout(source,value,includeUnavailable=false){
    const layout=decode(value);
    const order=rows(layout.order,source,layout.removed);
    const projected=layout.titles.length||layout.moves.length||layout.feature||layout.showcases.length?project(source,
      new Map(layout.titles.map(([id,...names])=>[id,names])),
      new Map(layout.moves.map(([key,...target])=>[key,target])),layout.feature,
      new Map(layout.showcases.map(([id,sections])=>[id,new Map(sections)]))):source;
    if(includeUnavailable)return projected;
    const byId=new Map(projected.map(category=>[category.id,category]));
    return order.filter(row=>!row.hidden&&!row.removed).map(row=>byId.get(row.id));
  }
  function guestCategories(){return categoriesForLayout(categories(),published);}
  function staffCategories(source){return categoriesForLayout(source,published,true);}
  function sync(database){
    database.ref(path).on('value',snapshot=>{
      const next=snapshot.val()??'default';
      try{
        const layout=decode(next);
        rows(layout.order,categories(),layout.removed);
      }catch(error){
        readable=false;readError=true;
        console.error('Invalid published guest layout; keeping the last usable layout:',error);
        update();return;
      }
      readable=true;readError=false;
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
    const dirty=encode()!==baseline;
    const ready=readable&&canPublish();
    dialog.querySelector('fieldset').disabled=busy||stale;
    dialog.querySelector('[data-layout="publish"]').disabled=busy||stale||!dirty||!ready||Boolean(editing);
    dialog.querySelector('[data-layout="reload"]').hidden=!stale;
    dialog.querySelector('.guest-layout-status').textContent=busy
      ?text('Waiting for Firebase confirmation…','正在等待 Firebase 確認……')
      :stale?text('The live layout changed. Load it before making further edits.','線上結構已變更。請先載入最新版本。')
      :result|| (readError
        ?text('Could not read the shared layout. Check the Firebase guest layout rule.','無法讀取共用結構，請檢查 Firebase 規則。')
        :!ready?text('To publish, connect and sign in with an authorised manager account.','發佈須連線並登入已獲授權的管理員帳戶。'):'');
  }
  function renderRows(focusId,action){
    const labels=new Map(categories().map(category=>[category.id,draftTitle(category)]));
    const visible=draft.filter(row=>!row.hidden&&!row.removed).length;
    const list=dialog.querySelector('.guest-layout-list');
    list.innerHTML=draft.map(({id,hidden,removed},i)=>{
      const label=escape(labels.get(id)||id);
      const button=(name,caption,description,disabled=false)=>
        `<button type="button" data-layout="${name}" aria-label="${description}: ${label}"${disabled?' disabled':''}>${caption}</button>`;
      return `<li data-category="${escape(id)}">
        <div class="guest-layout-name"><strong>${label}</strong>${removed?`<small>${text('Removed from the list','已從酒單移除')}</small>`:hidden?`<small>${text('Hidden from guests','已向顧客隱藏')}</small>`:''}</div>
        <div class="guest-layout-controls">
          ${button('up','↑',text('Move up','上移'),i===0)}
          ${button('down','↓',text('Move down','下移'),i===draft.length-1)}
          ${button('visibility',hidden?text('Restore','恢復'):text('Hide','隱藏'),
            hidden?text('Restore visibility','恢復顯示'):text('Hide','隱藏'),removed||(!hidden&&visible===1))}
          ${button('remove',removed?text('Restore category','還原分類'):text('Remove category','移除分類'),
            removed?text('Restore category','還原分類'):text('Remove category','移除分類'),!removed&&!hidden&&visible===1)}
          ${button('edit',text('Edit','編輯'),text('Edit category','編輯分類'))}
        </div></li>`;
    }).join('');
    if(focusId){
      const row=[...list.children].find(item=>item.dataset.category===focusId);
      const button=row?.querySelector(`[data-layout="${action}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)');
      button?.focus();
    }
  }
    function draftTitle(category){
      const names=titles.get(category.id);
      return title(names?{...category,title:names[0],titleZh:names[1],layoutRenamed:true}:category);
    }
    const listingLabel=item=>`${item.v||''} ${text(item.name,item.nameZh)||item.name}`.trim();
    const featureLabels={
      v:['Vintage (or NV)','年份（或 NV）'],name:['English wine name','英文酒名'],nameZh:['Chinese wine name','中文酒名'],
      price:['English prices and serving sizes','英文價格及份量'],priceZh:['Chinese prices and serving sizes','中文價格及份量'],
      note:['English introduction','英文介紹'],noteZh:['Chinese introduction','中文介紹']
    };
    const options=(values,placeholder)=>`<option value="">${placeholder}</option>`+values.map(([value,label])=>
      `<option value="${escape(value)}">${escape(label)}</option>`).join('');
    function featureEditor(item){
      return `<p>${text('Separate multiple serving prices with ·. Use blank lines between paragraphs.','用 · 分隔各份量的價格。段落之間請留空行。')}</p>
        ${Object.entries(featureFields).map(([field,max])=>{
          const attrs=`data-feature="${field}" maxlength="${max}"`,value=escape(item?.[field]||'');
          return `<label>${text(...featureLabels[field])}${field.startsWith('note')
            ?`<textarea ${attrs} rows="5">${value}</textarea>`:`<input ${attrs} value="${value}">`}</label>`;
        }).join('')}
        <label>${text('Replace bottle photo (JPEG, PNG or WebP)','更換酒瓶圖片（JPEG、PNG 或 WebP）')}<input type="file" accept="image/jpeg,image/png,image/webp" data-feature-photo></label>
        <img class="guest-layout-photo" alt="${text('Bottle photo preview','酒瓶圖片預覽')}"${item?.image?` src="${escape(item.image)}"`:' hidden'}>
        <button type="button" data-layout="clear-photo">${text('Remove photo','移除圖片')}</button>
        ${feature?`<button type="button" data-layout="restore-feature">${text('Restore original feature','還原原有每月精選')}</button>`:''}`;
    }
    let activePhoto='',photoPending=false,showcaseDraft=null,showcasePick=null;
    async function preparePhoto(file){
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw new Error('Unsupported photo or file exceeds 12 MB.');
      const url=URL.createObjectURL(file);
      try{
        const img=new Image();
        img.src=url;
        await img.decode();
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
        for(const size of [600,450,320,240]){
          const scale=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(img,0,0,canvas.width,canvas.height);
          const photo=canvas.toDataURL('image/jpeg',.78);
          if(embeddedPhoto.test(photo)&&validPhoto(photo))return photo;
        }
        throw new Error('Could not compress photo within the layout limit.');
      }finally{URL.revokeObjectURL(url);}
    }
    function updatePhoto(editor,photo){
      activePhoto=photo;
      const preview=editor.querySelector('.guest-layout-photo');
      if(photo)preview.src=photo;
      else preview.removeAttribute('src');
      preview.hidden=!photo;
    }
    function renderShowcase(editor){
      const records=listingRecords(categories());
      const pane=editor.querySelector('.guest-showcase');
      const action=(id,en,zh,disabled=false)=>`<button type="button" data-layout="${id}"${disabled?' disabled':''}>${text(en,zh)}</button>`;
      pane.innerHTML=[...showcaseDraft].map(([section,items],s)=>`<section data-showcase-section="${s}">
        <h4>${escape(section)}</h4><ol>${items.map(([key,en,zh],i)=>{
          const item=records.get(key)?.item;
          return `<li data-showcase-row="${i}"><strong>${escape(item?listingLabel(item):text('Unavailable listing','酒款已無法使用'))}</strong>
            <small>${escape(text(en,zh)||text(item?.price,item?.priceZh)||item?.price||'')}</small>
            <div class="guest-layout-controls">${action('listing-up','↑ Up','↑ 上移',!i)}
              ${action('listing-down','↓ Down','↓ 下移',i===items.length-1)}
              ${action('listing-price','Edit price','編輯價格',!item)} ${action('listing-replace','Replace','更換')} ${action('listing-remove','Remove','移除')}</div></li>`;
        }).join('')}</ol>${action('listing-add','Add listing','加入酒款')}
        ${action('listing-reset','Restore original section','還原原有小節')}</section>`).join('');
      const picker=editor.querySelector('.guest-showcase-picker');
      picker.hidden=!showcasePick;
      if(!showcasePick){picker.innerHTML='';return;}
      const {section,index,mode}=showcasePick,rows=showcaseDraft.get(section);
      const current=rows[index];
      const currentItem=records.get(current?.[0])?.item;
      const choices=[...records].filter(([key])=>!rows.some(([used],i)=>i!==index&&used===key))
        .map(([key,{item,category,section}])=>[key,`${listingLabel(item)} · ${draftTitle(category)} / ${sectionTitle(section)} · ${text(item.price,item.priceZh)||item.price}`]);
      picker.innerHTML=`<strong>${escape(section)}</strong>
        ${mode==='price'?`<p>${escape(listingLabel(currentItem))}</p>`:
          `<label>${text('Find a source listing','搜尋來源酒款')}<input type="search" data-showcase-search></label>
           <label>${text('Choose a source listing','選擇來源酒款')}<select data-showcase-source>${options(choices,text('Choose a listing','選擇酒款'))}</select></label>`}
        <p>${text('Enter both prices to set a price for this placement only, or leave both blank to use the source price.','輸入中英文價格以只更改此處的價格；兩欄留空則使用來源價格。')}
          ${editing==='c2'?text(' Use the format “Glass (100ml) $300 · Bottle $1,800”.',' 英文格式例如「Glass (100ml) $300 · Bottle $1,800」。'):''}</p>
        <label>${text('English display price','英文顯示價格')}<input data-showcase-price maxlength="500" value="${escape(mode==='price'?(current[1]||currentItem.price):'')}"></label>
        <label>${text('Chinese display price','中文顯示價格')}<input data-showcase-price maxlength="500" value="${escape(mode==='price'?(current[2]||currentItem.priceZh||currentItem.price):'')}"></label>
        ${action('listing-apply','Apply to this list','套用至此清單')} ${action('listing-cancel','Cancel','取消')}
        <p data-showcase-status role="status"></p>`;
      const filter=picker.querySelector('[data-showcase-search]');
      if(filter)filter.oninput=()=>{
        const words=filter.value.trim().toLowerCase().split(/\s+/);
        picker.querySelector('select').innerHTML=options(
          choices.filter(([,label])=>words.every(word=>label.toLowerCase().includes(word))),text('Choose a listing','選擇酒款'));
      };
      picker.querySelector('input').focus();
    }
    function handleShowcase(editor,button,action){
      const status=editor.querySelector('.guest-layout-edit-status');
      if(action==='listing-apply'){
        const {section,index,mode}=showcasePick;
        const rows=showcaseDraft.get(section);
        const key=mode==='price'?rows[index][0]:editor.querySelector('[data-showcase-source]').value;
        const [en,zh]=[...editor.querySelectorAll('[data-showcase-price]')].map(input=>input.value.trim());
        if(!key||Boolean(en)!==Boolean(zh)){
          editor.querySelector('[data-showcase-status]').textContent=text('Choose a listing and enter both prices or leave both blank.','請選擇酒款，並輸入兩種語言的價格或將兩欄留空。');
          return;
        }
        const effectivePrice=en||listingRecords(categories()).get(key)?.item.price||'';
        if(editing==='c2'&&!/(?:^|·)\s*Glass\b[^·]*\$\s*\d/i.test(effectivePrice)){
          editor.querySelector('[data-showcase-status]').textContent=text('Enter an English glass price for this placement.','請輸入此酒款的英文杯裝價格。');
          return;
        }
        if(index<0)rows.push([key,en,zh]);
        else rows[index]=[key,en,zh];
      }else if(action!=='listing-cancel'){
        if(showcasePick){status.textContent=text('Apply or cancel the open listing editor first.','請先套用或取消目前的酒款編輯。');return;}
        const section=[...showcaseDraft.keys()][Number(button.closest('[data-showcase-section]').dataset.showcaseSection)];
        const index=Number(button.closest('[data-showcase-row]')?.dataset.showcaseRow??-1);
        const rows=showcaseDraft.get(section);
        if(action==='listing-reset'){
          const category=project(categories(),titles,moves).find(category=>category.id===editing);
          const original=category.sections.find(row=>row.name===section);
          showcaseDraft.set(section,original.items.filter(item=>item.price)
            .map(item=>[item.layoutSourceKey||itemKey(category,original,item),'','']));
        }else if(action==='listing-remove')rows.splice(index,1);
        else if(action==='listing-up'||action==='listing-down'){
          const target=index+(action==='listing-up'?-1:1);
          [rows[index],rows[target]]=[rows[target],rows[index]];
        }else{
          showcasePick={section,index,mode:action.slice(8)};
          renderShowcase(editor);return;
        }
      }
      showcasePick=null;status.textContent='';
      renderShowcase(editor);
    }
    function editCategory(id){
      editing=id;
      const source=categories(), original=source.find(category=>category.id===id);
      const category=project(source,titles,moves,feature,showcases).find(category=>category.id===id);
      const editor=dialog.querySelector('.guest-layout-editor');
      editor.hidden=false;
      dialog.querySelector('.guest-layout-list').hidden=true;
      dialog.querySelector('[data-layout="reset"]').hidden=true;
      showcasePick=null;showcaseDraft=null;photoPending=false;
      const featured=category.sections.flatMap(section=>section.items).find(item=>item.price);
      activePhoto=featured?.image||'';
      const wines=category.sections.flatMap(section=>section.items.filter(item=>item.price).map(item=>[
        item.layoutSourceKey||itemKey(category,section,item),`${item.v||''} ${(text(item.name,item.nameZh)||item.name)} · ${sectionTitle(section)}`.trim()
      ]));
      const targets=source.filter(target=>target.id!=='c0'&&!showcases.has(target.id)&&draft.some(row=>row.id===target.id&&!row.removed))
        .flatMap(target=>target.sections.map(section=>[JSON.stringify([target.id,section.name]),
          `${draftTitle(target)} · ${sectionTitle(section)}`]));
      editor.innerHTML=`<h3>${escape(draftTitle(original))}</h3>
        <label>${text('English category name','英文分類名稱')}<input data-layout-field="en" maxlength="100" value="${escape(category.title)}"></label>
        <label>${text('Traditional Chinese category name','繁體中文分類名稱')}<input data-layout-field="zh" maxlength="100" value="${escape(category.titleZh||category.title)}"></label>
        ${id==='c0'?featureEditor(featured):showcaseIds.has(id)?`
        <p>${text('These are placements in this category only. Removing, replacing or changing a price here does not edit the source listing.','這些操作只影響此分類；移除、更換或調整價格不會修改來源酒款。')}</p>
        <div class="guest-showcase-picker" hidden></div><div class="guest-showcase"></div>`:`
        <label>${text('Wine or beverage to move','要移動的酒款或飲品')}<select data-layout-field="wine">${options(wines,text('Choose a listing','選擇酒款'))}</select></label>
        <label>${text('Destination category and section','目的分類及小節')}<select data-layout-field="target">${options(targets,text('Choose a destination','選擇目的地'))}</select></label>
        <button type="button" data-layout="move">${text('Move listing','移動酒款')}</button>`}
        <button type="button" data-layout="done">${text('Done editing','完成編輯')}</button>
        <p class="guest-layout-edit-status" role="status"></p>`;
      if(showcaseIds.has(id)){
        const saved=showcases.get(id);
        showcaseDraft=new Map(category.sections.map(section=>[section.name,saved?.get(section.name)?.map(row=>[...row])||
          section.items.filter(item=>item.price).map(item=>[item.layoutSourceKey||itemKey(category,section,item),'',''])]));
        renderShowcase(editor);
      }
      const input=editor.querySelector('[data-feature-photo]');
      if(input)input.onchange=async()=>{
        const file=input.files[0];
        if(!file)return;
        const status=editor.querySelector('.guest-layout-edit-status');
        photoPending=true;input.disabled=true;
        status.textContent=text('Preparing bottle photo…','正在處理酒瓶圖片……');
        try{
          const photo=await preparePhoto(file);
          if(input.isConnected&&dialog.open){updatePhoto(editor,photo);status.textContent='';}
        }catch(error){
          console.warn('Bottle photo could not be prepared:',error);
          status.textContent=text('Could not use that photo. Choose a JPEG, PNG or WebP under 12 MB.','無法使用此圖片。請選擇小於 12 MB 的 JPEG、PNG 或 WebP。');
        }finally{if(input.isConnected){photoPending=false;input.disabled=false;input.value='';}}
      };
      editor.querySelector('input').focus();
      update();
    }
    function stageNames(){
      const original=categories().find(category=>category.id===editing);
      const names=['en','zh'].map(field=>dialog.querySelector(`[data-layout-field="${field}"]`).value.trim());
      if(!names.every(name=>bounded(name,100))){
        dialog.querySelector('.guest-layout-edit-status').textContent=text('Enter both category names.','請輸入中英文分類名稱。');
        return false;
      }
      if(names[0]===original.title&&names[1]===(original.titleZh||original.title))titles.delete(editing);
      else titles.set(editing,names);
      return true;
    }
  function open(){
    if(!isStaff()||dialog.open||busy)return;
    base=published;
    loadDraft(base);baseline=encode();editing=null;
    result='';
    dialog.innerHTML=`<form class="catalogue-dialog-card">
      <header class="catalogue-dialog-heading">
        <h2 id="guest-layout-title">${text('Edit wine list structure','編輯酒單結構')}</h2>
        <button type="button" data-layout="close" aria-label="${text('Close','關閉')}">×</button>
      </header>
      <p>${text('Reorder, rename or remove categories, and move listings between them. Hidden or removed categories can be restored; their wines are not deleted.','可排序、重新命名或移除分類，亦可移動酒款。隱藏或移除分類不會刪除酒款，日後可還原。')}</p>
      <fieldset><legend>${text('Categories in guest order','顧客所見的分類順序')}</legend>
        <ol class="guest-layout-list"></ol>
        <button type="button" data-layout="reset">${text('Restore original layout','還原原有結構')}</button>
        <div class="guest-layout-editor" hidden></div>
      </fieldset>
      <p>${text('Keep at least one category visible. Publish to update guest devices and future PDF downloads.','請保留至少一個可見分類。發佈後，顧客裝置及之後下載的 PDF 將使用新結構。')}</p>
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
        base=published;loadDraft(base);baseline=encode();result='';editing=null;
        dialog.querySelector('.guest-layout-editor').hidden=true;
        dialog.querySelector('.guest-layout-list').hidden=false;
        dialog.querySelector('[data-layout="reset"]').hidden=false;
        renderRows();update();dialog.querySelector('[data-layout="close"]').focus();
        return;
      }
      if(base!==published)return;
      if(action==='reset'){loadDraft('default');result='';renderRows();update();return;}
      const editor=dialog.querySelector('.guest-layout-editor');
      if(editing==='c0'&&action==='clear-photo'&&!photoPending){updatePhoto(editor,'');return;}
      if(editing==='c0'&&action==='restore-feature'&&!photoPending){
        if(!stageNames())return;
        feature=null;editCategory(editing);return;
      }
      if(showcaseDraft&&editing&&action.startsWith('listing-')){handleShowcase(editor,button,action);return;}
      if(action==='done'||action==='move'){
        if(!editing||photoPending||!stageNames())return;
        const status=editor.querySelector('.guest-layout-edit-status');
        if(showcasePick){status.textContent=text('Apply or cancel the open listing editor first.','請先套用或取消目前的酒款編輯。');return;}
        if(editing==='c0'){
          const next=Object.fromEntries(Object.keys(featureFields).map(field=>[field,editor.querySelector(`[data-feature="${field}"]`).value.trim()]));
          if(!Object.entries(featureFields).every(([field,max])=>bounded(next[field],max))){
            status.textContent=text('Fill in the vintage and all bilingual feature fields.','請填寫年份及所有中英文精選欄位。');return;
          }
          next.image=activePhoto;
          const original=categories().find(category=>category.id==='c0').sections.flatMap(section=>section.items).find(item=>item.price);
          feature=original&&Object.keys(next).every(field=>next[field]===(original[field]||'').trim())?null:next;
        }else if(showcaseDraft){
          const normal=project(categories(),titles,moves).find(category=>category.id===editing);
          const changed=new Map([...showcaseDraft].filter(([name,items])=>{
            const original=normal.sections.find(section=>section.name===name).items.filter(item=>item.price);
            return items.length!==original.length||items.some(([key,en,zh],i)=>en||zh||
              key!==(original[i].layoutSourceKey||itemKey(normal,{name},original[i])));
          }));
          if(changed.size)showcases.set(editing,changed);
          else showcases.delete(editing);
        }
        if(action==='move'){
          const wine=dialog.querySelector('[data-layout-field="wine"]').value;
          const target=dialog.querySelector('[data-layout-field="target"]').value;
          if(!wine||!target){
            dialog.querySelector('.guest-layout-edit-status').textContent=text('Choose a listing and its destination.','請選擇酒款和目的地。');return;
          }
          const destination=JSON.parse(target);
          const origin=categories().find(category=>category.sections.some(section=>section.items.some(item=>itemKey(category,section,item)===wine)));
          if(origin?.id===destination[0]&&origin.sections.some(section=>section.name===destination[1]&&section.items.some(item=>itemKey(origin,section,item)===wine)))moves.delete(wine);
          else moves.set(wine,destination);
          editCategory(editing);
          dialog.querySelector('.guest-layout-edit-status').textContent=text('Move staged. Publish to make it live.','移動已加入草稿，發佈後生效。');return;
        }
        const id=editing;editing=null;
        dialog.querySelector('.guest-layout-editor').hidden=true;
        dialog.querySelector('.guest-layout-list').hidden=false;
        dialog.querySelector('[data-layout="reset"]').hidden=false;
        renderRows(id,'edit');update();return;
      }
      const id=button.closest('li')?.dataset.category;
      if(!id)return;
      const index=draft.findIndex(row=>row.id===id);
      if(action==='edit'){editCategory(id);return;}
      if(action==='visibility')draft[index].hidden=!draft[index].hidden;
      else if(action==='remove'){
        draft[index].removed=!draft[index].removed;
        if(!draft[index].removed)draft[index].hidden=false;
      }
      else if(action==='up'||action==='down'){
        const target=index+(action==='up'?-1:1);
        [draft[index],draft[target]]=[draft[target],draft[index]];
      }
      result='';renderRows(id,action);update();
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      const value=encode();
      if(busy||editing||!isStaff()||!canPublish()||!readable||base!==published||value===baseline)return;
      try{decode(value);}
      catch(error){console.error('Invalid layout draft:',error);result=text('The layout is too large or contains an invalid entry.','結構過大或含有無效項目。');update();return;}
      const expected=base;
      busy=true;result='';update();
      try{
        await publish('guestLayout',expected,value);
        base=value;baseline=value;
        result=text('Guest layout published.','已發佈顧客酒單結構。');
      }catch(error){
        console.error('Guest layout publish failed:',error);
        result=text('Layout not published. Check your connection and Firebase permissions, then try again.','未能發佈。請檢查連線及 Firebase 權限後重試。');
      }finally{busy=false;update();}
    };
    renderRows();
    dialog.showModal();
    update();
  }
  return {guestCategories,staffCategories,categoriesForLayout,custom:()=>published!=='default',sync,open,update,close:()=>dialog.close()};
}
