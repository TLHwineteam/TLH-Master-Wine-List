function createGuestTheme({main,text,isStaff,canPublish}){
  const themes={
    default:{name:['Default','預設'],detail:['The original gold and ivory wine list.','原有金色與象牙白酒單。']},
    christmas:{name:['Christmas','聖誕節'],detail:['Evergreen, champagne gold and softly falling snow.','常青松枝、香檳金與飄雪。'],
      greeting:['Christmas at Tin Lung Heen','天龍軒 · 聖誕佳節']},
    'lunar-new-year':{name:['Chinese New Year','農曆新年'],detail:['Lacquer red, gold lanterns and warm ivory.','漆紅、金色燈籠與暖象牙白。'],
      greeting:['Lunar New Year at Tin Lung Heen','天龍軒 · 恭賀新禧']}
  };
  const valid=value=>Object.hasOwn(themes,value);
  const cacheKey='wineListGuestTheme';
  const requested=new URLSearchParams(location.search).get('previewTheme');
  const preview=valid(requested)?requested:null;
  const root=document.documentElement;
  const dialog=document.querySelector('#guest-theme-dialog');
  const sidebarGreeting=document.querySelector('#sidebar-season');
  let published='default',draft='default',ref=null,readable=false,readError=false,busy=false,result=null,snowPaused=false;
  try{
    const cached=localStorage.getItem(cacheKey);
    if(valid(cached))published=cached;
  }catch(error){console.warn('Guest theme cache unavailable:',error);}

  function apply(){
    const theme=preview||published;
    root.dataset.guestTheme=theme;
    if(preview)root.dataset.guestThemePreview='';
    if(isStaff())return;
    const greeting=themes[theme].greeting;
    sidebarGreeting.textContent=greeting?text(...greeting):'';
    const hero=main.querySelector('.hero');
    if(!hero)return;
    const previous=hero.querySelector('.guest-season');
    if(previous?.dataset.theme===theme)return;
    previous?.remove();
    if(!greeting)return;
    const season=document.createElement('div');
    season.className='guest-season';
    season.dataset.theme=theme;
    const label=document.createElement('div');
    label.className='guest-season-greeting';
    label.textContent=text(...greeting);
    season.append(label);
    if(theme==='christmas'){
      const flakes=document.createElement('div');
      flakes.className='guest-snow';
      flakes.setAttribute('aria-hidden','true');
      for(let i=0;i<24;i++){
        const flake=document.createElement('i');
        flake.style.cssText=`--x:${(i*41+5)%100}%;--fall:${8+i%7*1.25}s;--phase:${-(i*17%29)/2}s;--size:${2+i*3%5}px;--drift:${(i*13%9-4)*9}px`;
        flakes.append(flake);
      }
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='guest-snow-toggle';
      const update=()=>{
        flakes.hidden=snowPaused;
        toggle.textContent=snowPaused?text('Resume snow','恢復飄雪'):text('Stop snow','停止飄雪');
      };
      toggle.onclick=()=>{snowPaused=!snowPaused;update();};
      update();
      season.append(flakes,toggle);
    }
    hero.prepend(season);
  }

  function sync(database){
    ref=database.ref('settings/guestTheme');
    ref.on('value',snapshot=>{
      readable=true;
      readError=false;
      const value=snapshot.val();
      published=valid(value)?value:'default';
      try{localStorage.setItem(cacheKey,published);}
      catch(error){console.warn('Guest theme cache could not be updated:',error);}
      apply();
      update();
    },error=>{
      readable=false;
      readError=true;
      console.error('Shared guest theme unavailable:',error);
      update();
    });
  }

  function update(){
    if(!dialog.open)return;
    if(!isStaff()){dialog.close();return;}
    const ready=readable&&canPublish();
    dialog.querySelector('.guest-theme-current').textContent=
      `${readable?text('Shared theme','共用主題'):text('Last known theme','上次已知主題')}: ${text(...themes[published].name)}`;
    dialog.querySelector('.guest-theme-publish').disabled=busy||!ready||draft===published;
    dialog.querySelector('fieldset').disabled=busy;
    const status=dialog.querySelector('.guest-theme-status');
    status.textContent=busy?text('Waiting for Firebase confirmation…','正在等待 Firebase 確認…')
      :result?result
      :readError?text('Firebase could not read the theme setting. Check the guest-theme database rules.','無法讀取主題設定，請檢查 Firebase 主題規則。')
      :!ready?text('Preview works without publishing. To publish, connect and sign in with an authorised manager account.','可先預覽。發佈須連線並登入已獲授權的管理員帳戶。'):'';
    const url=new URL(location.href);
    url.search='';
    url.hash='';
    url.searchParams.set('previewTheme',draft);
    dialog.querySelector('.guest-theme-preview').href=url.href;
  }

  function open(){
    if(!isStaff()||dialog.open)return;
    draft=published;
    result=null;
    dialog.innerHTML=`<form class="catalogue-dialog-card">
      <header class="catalogue-dialog-heading"><div><p class="guest-theme-eyebrow">${text('Guest presentation','顧客介面')}</p>
        <h2 id="guest-theme-title">${text('Change theme','更換主題')}</h2></div>
        <button type="button" class="guest-theme-close" aria-label="${text('Close','關閉')}">×</button></header>
      <p class="guest-theme-current"></p>
      <fieldset><legend class="guest-theme-eyebrow">${text('Choose a guest theme','選擇顧客主題')}</legend>
        ${Object.entries(themes).map(([id,{name,detail}])=>`<label class="guest-theme-option">
          <input type="radio" name="theme" value="${id}"${id===draft?' checked':''}>
          <span class="guest-theme-swatch guest-theme-swatch-${id}" aria-hidden="true"></span>
          <span><strong>${text(...name)}</strong><small>${text(...detail)}</small></span></label>`).join('')}
      </fieldset>
      <p>${text('Preview opens in a new tab and does not change what guests see. Publishing changes the theme on all connected guest devices.','預覽會在新分頁開啟，不會影響顧客介面。發佈後，所有已連線的顧客裝置將套用新主題。')}</p>
      <div class="catalogue-dialog-actions">
        <a class="guest-theme-preview" target="_blank" rel="noopener">${text('Preview guest view','預覽顧客介面')}</a>
        <button class="guest-theme-publish" type="submit">${text('Publish to guests','發佈至顧客裝置')}</button>
      </div>
      <p class="guest-theme-status" role="status"></p></form>`;
    const form=dialog.querySelector('form');
    dialog.querySelector('.guest-theme-close').onclick=()=>dialog.close();
    form.onchange=event=>{
      if(event.target.name!=='theme'||!valid(event.target.value))return;
      draft=event.target.value;result=null;update();
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if(!isStaff()||!canPublish()||!readable||busy||draft===published)return;
      const choice=draft;
      busy=true;result=null;update();
      try{
        await ref.set(choice);
        result=text('Theme published.','已發佈主題。');
      }catch(error){
        console.error('Guest theme publish failed:',error);
        result=text('Theme not published. Check your connection and Firebase permissions, then try again.','主題未能發佈。請檢查連線及 Firebase 權限後重試。');
      }finally{busy=false;update();}
    };
    dialog.showModal();
    update();
  }
  return {preview,apply,sync,update,open,close:()=>dialog.close()};
}
