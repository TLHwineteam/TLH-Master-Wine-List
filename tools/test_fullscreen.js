/* Load in the app preview, then await runFullscreenTests(). No native fullscreen or DB writes. */
window.runFullscreenTests=async()=>{
  if(fullscreenElement()||fullscreenBusy)throw new Error('Exit fullscreen and wait for any transition before testing.');
  const saved=[],checks=[],originalLang=lang,originalAlert=window.alert,originalError=console.error;
  const root=document.documentElement;
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const replace=(object,key,value)=>{
    saved.push([object,key,Object.getOwnPropertyDescriptor(object,key)]);
    Object.defineProperty(object,key,{configurable:true,value});
  };
  const click=async()=>{
    fullscreenButton.click();
    for(let i=0;i<6;i++)await Promise.resolve();
  };
  const event=name=>document.dispatchEvent(new Event(name));
  let active=null,options=null,enters=0,exits=0,alerts=[],errors=[];
  window.alert=message=>alerts.push(message);
  console.error=(...args)=>errors.push(args);
  try{
    replace(document,'fullscreenElement',null);
    replace(document,'webkitFullscreenElement',null);
    replace(document,'fullscreenEnabled',true);
    replace(document,'webkitFullscreenEnabled',true);
    Object.defineProperty(document,'fullscreenElement',{configurable:true,get:()=>active});
    replace(root,'requestFullscreen',function(value){
      assert(this===root,'Fullscreen is requested on the entire document');
      options=value;enters++;active=root;event('fullscreenchange');return Promise.resolve();
    });
    replace(document,'exitFullscreen',()=>{exits++;active=null;event('fullscreenchange');return Promise.resolve();});
    replace(root,'webkitRequestFullscreen',undefined);
    replace(document,'webkitExitFullscreen',undefined);
    lang='en';updateLanguageUI();
    assert(!fullscreenButton.hidden&&!fullscreenButton.disabled,'Supported browsers expose the fullscreen button');
    assert(enters===0,'Page initialization and language updates do not auto-enter fullscreen');
    await click();
    assert(options.navigationUI==='hide'&&enters===1,'A tap asks the standard API to hide navigation UI');
    assert(fullscreenButton.getAttribute('aria-pressed')==='true'
      &&fullscreenButton.title==='Exit fullscreen','Successful entry updates the accessible exit control');
    await click();
    assert(exits===1&&!active&&fullscreenButton.getAttribute('aria-pressed')==='false','A second tap exits fullscreen');
    await click();active=null;event('fullscreenchange');
    assert(fullscreenButton.title==='Enter fullscreen','External exit or Escape resets the control');
    lang='zh';updateLanguageUI();
    assert(fullscreenButton.getAttribute('aria-label')==='進入全螢幕','Enter label follows Traditional Chinese');
    await click();
    assert(fullscreenButton.getAttribute('aria-label')==='退出全螢幕','Exit label follows Traditional Chinese');
    await click();
    Object.defineProperty(root,'requestFullscreen',{configurable:true,value:()=>Promise.reject(new Error('Permission denied'))});
    await click();
    assert(alerts.length===1&&errors.length===1&&alerts[0].includes('Safari'),'Denied requests are logged and explained to the user');
    assert(!fullscreenBusy&&!fullscreenButton.disabled&&fullscreenButton.getAttribute('aria-pressed')==='false',
      'Rejected entry does not pretend to succeed or leave the button busy');
    let finish;
    Object.defineProperty(root,'requestFullscreen',{configurable:true,value:()=>{
      enters++;return new Promise(resolve=>{finish=()=>{active=root;event('fullscreenchange');resolve();};});
    }});
    const before=enters;
    fullscreenButton.click();fullscreenButton.click();
    assert(fullscreenBusy&&fullscreenButton.disabled&&enters===before+1,'A pending transition blocks repeated taps');
    finish();for(let i=0;i<6;i++)await Promise.resolve();
    assert(!fullscreenBusy&&!fullscreenButton.disabled,'Confirmed completion re-enables the exit control');
    await click();
    Object.defineProperty(root,'requestFullscreen',{configurable:true,value:undefined});
    Object.defineProperty(document,'exitFullscreen',{configurable:true,value:undefined});
    Object.defineProperty(document,'fullscreenElement',{configurable:true,value:null});
    Object.defineProperty(document,'webkitFullscreenElement',{configurable:true,get:()=>active});
    Object.defineProperty(root,'webkitRequestFullscreen',{configurable:true,value:()=>{
      enters++;queueMicrotask(()=>{active=root;event('webkitfullscreenchange');});
    }});
    Object.defineProperty(document,'webkitExitFullscreen',{configurable:true,value:()=>{
      exits++;queueMicrotask(()=>{active=null;event('webkitfullscreenchange');});
    }});
    updateFullscreenUI();await click();
    assert(active===root&&!fullscreenBusy&&fullscreenButton.getAttribute('aria-pressed')==='true',
      'Legacy WebKit entry waits for its event even without a returned promise');
    await click();
    assert(!active&&!fullscreenBusy,'Legacy WebKit exit works without a returned promise');
    Object.defineProperty(root,'webkitRequestFullscreen',{configurable:true,value:()=>{
      queueMicrotask(()=>event('webkitfullscreenerror'));
    }});
    await click();
    assert(alerts.length===2&&errors.length===2&&!fullscreenBusy,'Event-only WebKit failure is reported and releases the button');
    const timeout=window.setTimeout.bind(window);
    replace(window,'setTimeout',(callback,delay,...args)=>timeout(callback,delay===10000?0:delay,...args));
    Object.defineProperty(root,'webkitRequestFullscreen',{configurable:true,value:()=>undefined});
    fullscreenButton.click();await new Promise(resolve=>timeout(resolve,30));
    assert(alerts.length===3&&errors.length===3&&!fullscreenBusy&&!active
      &&fullscreenButton.getAttribute('aria-pressed')==='false','Missing transition confirmation times out explicitly without claiming success');
    Object.defineProperty(document,'webkitFullscreenEnabled',{configurable:true,value:false});
    updateFullscreenUI();
    assert(fullscreenButton.hidden&&!fullscreenButton.closest('.status').classList.contains('fullscreen-available'),
      'A restricted fullscreen policy hides the control without reserving header space');
    Object.defineProperty(document,'webkitFullscreenEnabled',{configurable:true,value:true});
    Object.defineProperty(root,'webkitRequestFullscreen',{configurable:true,value:undefined});
    updateFullscreenUI();
    assert(fullscreenButton.hidden,'Browsers with no fullscreen API hide the control');
    assert(!document.documentElement.classList.contains('fullscreen'),'No fake fullscreen class is used to claim system UI was hidden');
    return {passed:checks.length,checks};
  }finally{
    for(const [object,key,descriptor] of saved.reverse()){
      if(descriptor)Object.defineProperty(object,key,descriptor);else delete object[key];
    }
    window.alert=originalAlert;console.error=originalError;
    lang=originalLang;fullscreenBusy=false;updateLanguageUI();updateFullscreenUI();
  }
};

/* Exercises Home Screen detection and real backdrops, not native iPad UI. */
window.runHomeScreenTests=async()=>{
  const root=document.documentElement,checks=[];
  const saved={staff:localStorage.getItem(STAFF_SESSION_KEY),navigationHidden,current,activeGroup,openCat,
    query:q.value,x:scrollX,y:scrollY,inset:root.style.getPropertyValue('--home-screen-top'),
    priority:root.style.getPropertyPriority('--home-screen-top'),
    native:Object.getOwnPropertyDescriptor(navigator,'standalone'),
    media:Object.getOwnPropertyDescriptor(homeScreenDisplay,'matches')};
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const status=document.querySelector('.status'),side=document.querySelector('.side');
  const backdrop=document.querySelector('#home-screen-status');
  const override=(object,key,value)=>Object.defineProperty(object,key,{configurable:true,value});
  const restore=(object,key,descriptor)=>descriptor?Object.defineProperty(object,key,descriptor):delete object[key];
  const pause=(ms=50)=>new Promise(resolve=>setTimeout(resolve,ms));
  try{
    assert(document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content==='yes',
      'Home Screen launches are explicitly configured as web apps');
    assert(document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content==='black',
      'Apple launch metadata requests an opaque black status bar rather than translucency');
    const manifestLink=document.querySelector('link[rel="manifest"]');
    const manifestResponse=await fetch(manifestLink.href);
    assert(manifestResponse.ok,'The linked app manifest is served');
    const manifest=await manifestResponse.json();
    const siteRoot=new URL('./',location.href).href;
    assert(new URL(manifest.start_url,manifestLink.href).href===siteRoot
      &&new URL(manifest.scope,manifestLink.href).href===siteRoot&&manifest.display==='standalone',
      'The manifest starts within the site root even when it is served from a subfolder');
    assert(backdrop?.getAttribute('aria-hidden')==='true',
      'A real status-area element is present and excluded from assistive navigation');
    override(navigator,'standalone',false);override(homeScreenDisplay,'matches',false);updateHomeScreenDisplay();
    assert(!root.classList.contains('home-screen')&&getComputedStyle(backdrop).display==='none',
      'Normal browser tabs have no status-area backdrop or Home Screen layout');
    override(homeScreenDisplay,'matches',true);homeScreenDisplay.dispatchEvent(new Event('change'));
    assert(root.classList.contains('home-screen'),
      'The standard installed-app media query activates the Home Screen layout');
    override(homeScreenDisplay,'matches',false);override(navigator,'standalone',true);updateHomeScreenDisplay();
    assert(root.classList.contains('home-screen')&&getComputedStyle(backdrop).display==='block',
      'Apple standalone mode works even when the CSS display-mode query does not match');
    root.classList.remove('home-screen');window.dispatchEvent(new Event('pageshow'));
    assert(root.classList.contains('home-screen'),'Returning to a cached page refreshes its Home Screen detection');
    root.style.setProperty('--home-screen-top','24px');
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    navigationHidden=false;updateNavigationToggle();current='c0';activeGroup=null;q.value='';render();
    window.scrollTo({top:0,left:0,behavior:'instant'});await pause();
    const band=getComputedStyle(backdrop);
    assert(band.height==='24px'&&band.position==='fixed'&&band.pointerEvents==='none',
      'Only the actual safe area is painted, without intercepting touches');
    assert(band.backgroundColor==='rgb(23, 20, 17)'&&band.animationName==='none',
      'Customer status area matches the dark sidebar without added animation');
    assert(getComputedStyle(document.body).paddingTop==='24px'
      &&getComputedStyle(document.querySelector('.app')).paddingTop==='0px',
      'The body reserves the safe area exactly once, before the app background starts');
    assert(getComputedStyle(root).backgroundColor===band.backgroundColor
      &&getComputedStyle(document.body).backgroundColor===band.backgroundColor
      &&getComputedStyle(document.querySelector('.app')).backgroundColor==='rgb(243, 240, 233)',
      'Root and body provide a dark fallback while the customer catalogue keeps its paper colour');
    assert(getComputedStyle(status).backgroundColor===band.backgroundColor
      &&getComputedStyle(status).backgroundImage==='none'&&getComputedStyle(status).backdropFilter==='none',
      'Customer toolbar and system backdrop form a continuous opaque charcoal surface');
    assert(getComputedStyle(document.querySelector('.pdf-link')).backgroundColor==='rgb(41, 36, 31)'
      &&getComputedStyle(document.querySelector('.pdf-link')).color==='rgb(230, 196, 119)'
      &&getComputedStyle(q).backgroundColor===getComputedStyle(document.querySelector('.pdf-link')).backgroundColor
      &&getComputedStyle(meta).color==='rgb(212, 198, 175)',
      'Toolbar buttons and search share the dark palette with readable gold and cream text');
    const compact=document.documentElement.classList.contains('phone-compact-text');
    assert((!compact||!phoneFontButton.hidden)&&(!tabletDevice||phoneFontButton.hidden)
      &&parseFloat(getComputedStyle(document.body).fontSize)===(compact?16:20),
      'Phones have a text-size switch; other devices keep the large reading size');
    assert(getComputedStyle(status).paddingTop==='0px'&&getComputedStyle(status).minHeight==='57px',
      'Customer header does not count the safe area twice');
    assert(document.querySelector('.brand').getBoundingClientRect().top>=24,
      'Sidebar branding is also kept clear of the system icons');
    window.scrollTo({top:status.getBoundingClientRect().top+scrollY+350,left:0,behavior:'instant'});await pause();
    assert(Math.abs(status.getBoundingClientRect().top-24)<1,
      'Customer controls remain below the system icons after scrolling');
    navigationHidden=true;updateNavigationToggle();await pause(300);
    assert(Math.abs(status.getBoundingClientRect().top-24)<1&&getComputedStyle(side).visibility==='hidden',
      'Collapsing navigation preserves the same safe-area alignment');
    if(innerWidth<=600)assert(status.getBoundingClientRect().width>=innerWidth-1
      &&main.getBoundingClientRect().width>=innerWidth-1,
      'On narrow screens the toolbar and wine list retain the full column after hiding navigation');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();await pause();
    assert(getComputedStyle(backdrop).backgroundColor==='rgb(11, 19, 14)',
      'The strip follows the manager palette when manager mode is unlocked');
    assert(getComputedStyle(status).backgroundColor===getComputedStyle(backdrop).backgroundColor
      &&getComputedStyle(status).backgroundImage==='none',
      'The manager toolbar is an opaque terminal surface');
    assert(status.getBoundingClientRect().top>=24&&getComputedStyle(status).paddingTop!=='24px',
      'Manager controls stay below the strip without extra internal safe-area padding');
    root.style.setProperty('--home-screen-top','0px');
    assert(getComputedStyle(backdrop).height==='0px'
      &&getComputedStyle(document.body).paddingTop==='0px',
      'A zero safe area adds no artificial headspace');
    override(navigator,'standalone',false);updateHomeScreenDisplay();root.style.removeProperty('--home-screen-top');
    assert(getComputedStyle(backdrop).display==='none'&&getComputedStyle(document.body).paddingTop==='0px',
      'Leaving Home Screen mode removes both backdrop and reserved space');
    return {passed:checks.length,checks,physicalIPadVerified:false};
  }finally{
    restore(navigator,'standalone',saved.native);restore(homeScreenDisplay,'matches',saved.media);
    updateHomeScreenDisplay();
    if(saved.inset)root.style.setProperty('--home-screen-top',saved.inset,saved.priority);
    else root.style.removeProperty('--home-screen-top');
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    navigationHidden=saved.navigationHidden;current=saved.current;activeGroup=saved.activeGroup;
    openCat=saved.openCat;q.value=saved.query;updateStaffUI();updateNavigationToggle();navR();render();
    window.scrollTo({top:saved.y,left:saved.x,behavior:'instant'});
  }
};
