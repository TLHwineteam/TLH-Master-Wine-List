/* On a fresh local app page without Firebase, await runGuestThemeTests(). */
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
