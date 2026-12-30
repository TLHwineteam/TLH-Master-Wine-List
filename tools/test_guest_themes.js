/* On a fresh local app page without Firebase, await runGuestThemeTests(). */
window.runGuestPaletteChecks=()=>{
  const root=document.documentElement;
  const previousTheme=root.dataset.guestTheme;
  const color=(selector,property='backgroundColor')=>getComputedStyle(document.querySelector(selector))[property];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const ivory='rgb(248, 242, 231)',burgundy='rgb(93, 27, 46)',black='rgb(25, 22, 25)';
  const welcome=document.querySelector('.welcome-cover');
  try{
    assert(color('.wotm-guest-page')===ivory,'The featured page uses the ivory reading surface');
    assert(color('.navcat.active')===burgundy&&color('.navcat.active','color')===ivory&&color('.side')===black,
      'Selected categories have ivory text on burgundy and sit within black navigation');
    welcome.click();
    q.value='Cos d’Estournel';render();
    assert(color('.wine')===ivory&&color('.hero')===ivory,'Search results share the feature’s ivory surface');
    q.focus();
    assert(color('.status .search','outlineColor')===burgundy,'Search focus is burgundy against ivory');
    root.classList.add('home-screen');
    assert(color('.status')===black&&color('#home-screen-status')===black,'The installed app toolbar blends into the black safe area');
    assert(color('.status .lang-toggle','color')===ivory,'Installed toolbar controls retain light text');
    assert(color('.status .search','outlineColor')==='rgb(228, 168, 183)','Search focus lightens against the installed toolbar');
    root.classList.remove('home-screen');
    const themedSidebars=['christmas','lunar-new-year'].map(theme=>{
      root.dataset.guestTheme=theme;
      return color('.side');
    });
    assert(new Set([black,...themedSidebars]).size===3,'Both seasonal sidebars retain their own colors');
    root.dataset.guestTheme='default';
    root.classList.add('manager-mode');
    assert(color('.side')!==black,'The default guest palette does not style Manager Mode');
    return 'Guest palette checks passed';
  }finally{
    root.classList.remove('home-screen','manager-mode');
    root.dataset.guestTheme=previousTheme;
    q.blur();q.value='';render();
  }
};

window.runGuestThemeTests=async()=>{
  const checks=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const root=document.documentElement;
  const dialog=document.querySelector('#guest-theme-dialog');
  const previousTheme=root.dataset.guestTheme;
  const previousCache=localStorage.getItem('wineListGuestTheme');
  const previousGreeting=document.querySelector('#sidebar-season').textContent;
  if(dialog.open||guestTheme.preview)throw new Error('Use a regular page with the theme picker closed.');
  const sample=document.createElement('main');
  sample.innerHTML='<section class="hero"><h2>Wine list</h2></section>';
  let allowed=false,writes=[],receive,finish,fail;
  const push=value=>receive({val:()=>value});
  const database={ref:path=>{
    assert(path==='settings/guestTheme','The theme uses a dedicated shared setting');
    return {on:(type,callback)=>{receive=callback;},set:value=>{
      writes.push(value);
      return new Promise((resolve,reject)=>{finish=()=>{push(value);resolve();};fail=reject;});
    }};
  }};
  const manager=createGuestTheme({main:sample,text:en=>en,isStaff:()=>true,canPublish:()=>allowed});
  const option=value=>dialog.querySelector(`[value="${value}"]`);
  const choose=value=>{option(value).checked=true;option(value).dispatchEvent(new Event('change',{bubbles:true}));};
  const publish=()=>dialog.querySelector('.guest-theme-publish');
  const status=()=>dialog.querySelector('.guest-theme-status').textContent;
  try{
    manager.sync(database);
    push(null);
    manager.open();
    assert(option('default').checked,'An unset theme starts as Default');
    choose('christmas');
    assert(new URL(dialog.querySelector('.guest-theme-preview').href).searchParams.get('previewTheme')==='christmas',
      'Choosing a theme updates the preview without publishing');
    assert(publish().disabled&&writes.length===0,'An unauthorised manager cannot publish');
    allowed=true;manager.update();publish().click();
    assert(publish().disabled&&writes.join()==='christmas'&&status().includes('confirmation'),
      'Publishing waits for Firebase acknowledgement');
    fail(new Error('PERMISSION_DENIED'));
    await Promise.resolve();
    assert(status().includes('not published')&&root.dataset.guestTheme==='default','Failed writes leave the active theme unchanged');
    publish().click();finish();await Promise.resolve();
    assert(root.dataset.guestTheme==='christmas'&&status().includes('published'),'The acknowledged theme becomes active');
    assert(!sample.querySelector('.guest-season'),'Seasonal art is absent from Manager Mode');
    push('unsupported-theme');
    assert(root.dataset.guestTheme==='default','Unknown theme values do not change the default appearance');
    const guest=createGuestTheme({main:sample,text:en=>en,isStaff:()=>false,canPublish:()=>false});
    guest.sync(database);
    push('christmas');
    assert(sample.querySelectorAll('.guest-snow i').length===24,'Guest Christmas header renders a bounded snow effect');
    assert(!sample.querySelector('.guest-season button'),'Christmas header has no snow controls');
    push('lunar-new-year');
    assert(!sample.querySelector('.guest-snow')&&sample.querySelector('.guest-season-greeting').textContent.includes('New Year'),
      'Changing the shared theme replaces the Christmas effects');
    push('default');
    assert(!sample.querySelector('.guest-season'),'Returning to Default removes seasonal decorations');
    return {passed:checks.length,checks};
  }finally{
    manager.close();
    root.dataset.guestTheme=previousTheme;
    document.querySelector('#sidebar-season').textContent=previousGreeting;
    if(previousCache===null)localStorage.removeItem('wineListGuestTheme');
    else localStorage.setItem('wineListGuestTheme',previousCache);
  }
};
