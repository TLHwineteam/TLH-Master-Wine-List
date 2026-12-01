/* Load in the app preview, then await runManagerVisualTests(). No database writes. */
window.runManagerVisualTests=async()=>{
  const saved={phone:Object.getOwnPropertyDescriptor(phoneLayout,'matches'),
    reduced:Object.getOwnPropertyDescriptor(headingSphereMotion,'matches'),
    hidden:Object.getOwnPropertyDescriptor(document,'hidden'),
    ratio:Object.getOwnPropertyDescriptor(window,'devicePixelRatio'),
    width:Object.getOwnPropertyDescriptor(window,'innerWidth'),height:Object.getOwnPropertyDescriptor(window,'innerHeight'),
    matchMedia:window.matchMedia,
    staff:localStorage.getItem(STAFF_SESSION_KEY),avatar:localStorage.getItem(MANAGER_AVATAR_KEY),
    current,activeGroup,query:q.value,scrollY};
  const checks=[],root=document.documentElement;
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const override=(object,key,value)=>Object.defineProperty(object,key,{configurable:true,value});
  const restore=(object,key,descriptor)=>descriptor?Object.defineProperty(object,key,descriptor):delete object[key];
  let coarse=false;
  const rules=[...document.styleSheets].filter(sheet=>sheet.href?.includes('style.css'))
    .flatMap(sheet=>[...sheet.cssRules]);
  const style=document.createElement('style');document.head.appendChild(style);
  const touchCSS=rules.filter(rule=>rule.conditionText==='(any-pointer: coarse)')
    .map(rule=>[...rule.cssRules].map(child=>child.cssText).join('\n')).join('\n');
  const phoneRules=rules.filter(rule=>rule.conditionText?.includes('any-pointer: coarse')
    &&rule.conditionText.includes('max-width: 600px'));
  const phoneCSS=reduced=>phoneRules.filter(rule=>!reduced||!rule.conditionText.includes('no-preference'))
    .map(rule=>[...rule.cssRules].map(child=>child.cssText).join('\n')).join('\n');
  const reducedCSS=rules.filter(rule=>rule.conditionText?.includes('prefers-reduced-motion: reduce'))
    .map(rule=>[...rule.cssRules].map(child=>child.cssText).join('\n')).join('\n');
  const measure=()=>{
    const context=managerDataContext,original={arc:context.arc,drawImage:context.drawImage,stroke:context.stroke,
      strokeRect:context.strokeRect,lineTo:context.lineTo};
    const counts={dots:0,images:0,strokes:0,rectangles:0,lines:0};
    context.arc=function(...args){counts.dots++;return original.arc.apply(this,args);};
    context.drawImage=function(...args){counts.images++;return original.drawImage.apply(this,args);};
    context.stroke=function(...args){counts.strokes++;return original.stroke.apply(this,args);};
    context.strokeRect=function(...args){counts.rectangles++;return original.strokeRect.apply(this,args);};
    context.lineTo=function(...args){counts.lines++;return original.lineTo.apply(this,args);};
    try{managerDataScene=null;startManagerDataFlow();return counts;}
    finally{Object.assign(context,original);}
  };
  try{
    window.matchMedia=query=>query==='(any-pointer:coarse)'?{matches:coarse}:saved.matchMedia.call(window,query);
    override(phoneLayout,'matches',false);override(headingSphereMotion,'matches',false);
    override(document,'hidden',false);
    animationLibrary.close(false);
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));
    localStorage.setItem(MANAGER_AVATAR_KEY,'wolf');
    current='c0';activeGroup=null;q.value='';updateStaffUI();render();
    const wolf=staffButton.querySelector('.manager-badge-wolf');
    await wolf.decode();
    assert(wolf.naturalWidth===256&&wolf.getAttribute('src').includes('manager-wolf-avatar.webp')
      &&staffButton.textContent==='Marco'&&!staffButton.textContent.includes('🔓'),
      'Manager mode displays the new full-wolf thumbnail beside Marco, without a lock emoji');
    assert(staffButton.getAttribute('aria-label').includes('Press to lock')||staffButton.getAttribute('aria-label').includes('按此鎖定'),
      'The wolf badge preserves the accessible lock action');
    const badgeBounds=staffButton.getBoundingClientRect(),wolfBounds=wolf.getBoundingClientRect();
    assert(wolfBounds.left-badgeBounds.left>=8&&wolfBounds.top-badgeBounds.top>=8
      &&badgeBounds.bottom-wolfBounds.bottom>=8&&getComputedStyle(wolf).objectFit==='contain',
      'Wolf artwork has breathing room inside the badge without cropping');
    const badgeStyle=getComputedStyle(staffButton);
    const toolbar=staffButton.closest('.status'),toolbarWidth=toolbar.style.width;
    try{
      toolbar.style.width='fit-content';
      const outer=toolbar.getBoundingClientRect(),badge=staffButton.getBoundingClientRect();
      assert(outer.right-badge.right>=22&&badge.top-outer.top>=10&&outer.bottom-badge.bottom>=10,
        'The whole manager badge stays clear of a tightly fitted toolbar edge, not just its thumbnail');
    }finally{toolbar.style.width=toolbarWidth;}
    const toolbarControls=[...document.querySelectorAll('.status :is(.pdf-link,.fullscreen-toggle,.lang-toggle,.font-controls)')];
    assert(toolbarControls.every(control=>{
      const css=getComputedStyle(control);
      return css.borderTopLeftRadius==='24px'&&css.backgroundImage!==badgeStyle.backgroundImage;
    }),'Nearby manager controls retain their original rounded glass styling rather than the neon badge theme');
    assert(!toolbar.querySelector('.font-controls,.font-btn'),'The manager toolbar has no retired text-size control');
    main.querySelector('.hero').scrollIntoView({block:'start',behavior:'instant'});await wait(700);
    const hero=main.querySelector('.hero');
    hero.classList.add('manager-effect-visible');startManagerDataFlow();
    assert(!hero.querySelector('.heading-sphere,.cosmic-dragon')&&!document.querySelector('.navigation-wheel'),
      'Wine headings no longer allocate the library dragon, sphere or wheel');
    assert(!!managerDataContext&&!!managerDataScene,'The full manager background scene starts');
    const desktop=measure();
    assert(desktop.dots===2048&&desktop.images===12&&!desktop.strokes&&!desktop.rectangles&&!desktop.lines,
      'Mac retains 2,048 mesh dots and twelve bubbles without tunnel, grid, chip or circuit lines');
    assert(getComputedStyle(document.body,'::after').display==='none'
      &&!getComputedStyle(managerLightField,'::after').backgroundImage.includes('linear-gradient'),
      'CSS floor grids and straight background accent lines are absent');
    for(const [width,height,ratio,touch] of [[1440,900,2,false],[1024,1366,2,true],[3840,2160,3,false],[1366,1024,2,true]]){
      coarse=touch;override(window,'innerWidth',width);override(window,'innerHeight',height);
      override(window,'devicePixelRatio',ratio);startManagerDataFlow();
      const expected=Math.min(ratio,2,(touch?2048:2560)/Math.max(width,height),Math.sqrt(3000000/(width*height)));
      assert(managerDataCanvas.width===Math.floor(width*expected)&&managerDataCanvas.height===Math.floor(height*expected)
        &&managerDataCanvas.width*managerDataCanvas.height<=3000000,
        `${touch?'iPad':'Mac'} ${width}x${height} uses a sharp backing within its edge and three-megapixel limits`);
      assert(Math.abs(managerDataContext.getTransform().a-managerDataCanvas.width/width)<.00001,
        `${width}x${height} retains CSS-pixel geometry rather than enlarging the scene with backing density`);
    }
    const tabletContext=managerDataContext,tabletClear=tabletContext.clearRect,tabletRAF=window.requestAnimationFrame;
    let tabletPaints=0,tabletCallback;
    tabletContext.clearRect=function(...args){tabletPaints++;return tabletClear.apply(this,args);};
    window.requestAnimationFrame=draw=>{tabletCallback=draw;return 0;};
    try{
      managerDataScene=null;startManagerDataFlow();
      const first=tabletPaints,time=performance.now();tabletCallback(time+1);
      assert(first===1&&tabletPaints===first,'iPad skips background paints inside its 30fps budget');
      tabletCallback(time+40);
      assert(tabletPaints===first*2,'iPad repaints its sharp particle scene when the next frame is due');
    }finally{tabletContext.clearRect=tabletClear;window.requestAnimationFrame=tabletRAF;}
    coarse=false;restore(window,'innerWidth',saved.width);restore(window,'innerHeight',saved.height);
    restore(window,'devicePixelRatio',saved.ratio);
    override(phoneLayout,'matches',true);style.textContent=touchCSS+'\n'+phoneCSS(false);
    const phone=measure();
    let scene=managerDataScene;
    startManagerDataFlow();
    assert(managerDataScene===scene,'Repeated phone starts reuse the cached scene and textures');
    assert(phone.dots===512&&phone.images===6+3&&!phone.strokes&&!phone.rectangles&&!phone.lines,
      'Phone retains 512 mesh dots, six bubbles and three cloud planes without circuit lines');
    assert(Math.max(managerDataCanvas.width,managerDataCanvas.height)<=600,
      'Phone background backing is capped at 600px in either orientation');
    override(window,'devicePixelRatio',3);
    assert(animationLibrary.raf===0&&!animationLibrary.dialog.open,
      'The closed animation library allocates no phone playback loop');
    assert([...document.querySelectorAll('.light-ribbon,.nebula-layer,.celestial-bloom,.light-depth-field,.depth-star')]
      .filter(element=>!element.matches('.depth-star'))
      .every(element=>getComputedStyle(element).display==='none'),'Phone hides the expensive CSS cloud, ribbon, bloom and depth layers');
    assert([...document.querySelectorAll('.hero,.wine,.wotm-feature,.navcat,.navigation-wheel,.search-capsule')]
      .every(element=>getComputedStyle(element).backdropFilter==='none'&&getComputedStyle(element).filter==='none'),
      'Phone glass surfaces have no stacked filters or backdrop blur');
    const animations=document.getAnimations().filter(animation=>animation.playState==='running');
    assert(animations.length===0,'Wine pages have no continuously animated CSS wheel or dragon');
    const backgroundContext=managerDataContext,originalClear=backgroundContext.clearRect;
    const backgroundRAF=window.requestAnimationFrame;
    let paints=0,backgroundCallback;
    backgroundContext.clearRect=function(...args){paints++;return originalClear.apply(this,args);};
    const elapsed=1100;
    window.requestAnimationFrame=draw=>{backgroundCallback=draw;return 0;};
    try{
      managerDataScene=null;startManagerDataFlow();const start=performance.now();
      for(let offset=1;offset<=elapsed;offset++)backgroundCallback(start+offset);
      assert(paints>=20&&paints*1000/elapsed<=25,'Phone background paints within its 24fps ceiling under simulated high-frequency frame requests');
    }finally{
      backgroundContext.clearRect=originalClear;window.requestAnimationFrame=backgroundRAF;
      managerDataScene=null;startManagerDataFlow();scene=managerDataScene;
    }
    window.dispatchEvent(new Event('scroll'));
    assert(managerScrollPaused&&managerDataFrame===0,
      'Phone scrolling pauses the remaining wine-page canvas loop');
    await wait(300);
    assert(!managerScrollPaused&&managerDataFrame!==0&&managerDataScene===scene,
      'Idle scrolling resumes movement using the same cached background scene');
    let sustained=true;
    for(let i=0;i<12;i++){
      showManagerImpact(hero);
      window.dispatchEvent(new Event('scroll'));
      sustained=sustained&&managerDataFrame===0&&managerImpacts.size===0;
    }
    await wait(300);
    assert(sustained&&!managerScrollPaused&&managerDataScene===scene,
      'Repeated phone interaction pauses cleanly without accumulating impacts or rebuilding textures');
    showManagerImpact(hero);showManagerImpact(main.querySelector('.wotm-feature'));
    assert(managerImpacts.size===1&&document.querySelectorAll('.manager-impact-phone').length===1
      &&document.querySelector('.manager-impact-phone').offsetWidth===96&&!document.querySelector('.impact-streak'),
      'Phone touch feedback is limited to one 96px pulse without ring/streak layers');
    await wait(650);
    assert(managerImpacts.size===0&&!document.querySelector('.manager-impact'),'Phone pulse cleans up its node and timer');
    override(headingSphereMotion,'matches',true);style.textContent=touchCSS+'\n'+phoneCSS(true)+'\n'+reducedCSS;
    startManagerDataFlow();
    assert(managerDataFrame===0&&animationLibrary.raf===0,'Reduced Motion still uses a static wine-page background');
    showManagerImpact(hero);
    assert(managerImpacts.size===0,'Reduced Motion suppresses phone touch pulses');
    override(document,'hidden',true);document.dispatchEvent(new Event('visibilitychange'));
    assert(managerDataCanvas.width===1&&!managerDataScene&&managerDataFrame===0&&animationLibrary.raf===0,
      'Hidden tabs release the background backing and prepared scene');
    override(document,'hidden',false);updateStaffUI();showManagerImpact(hero);
    staffButton.querySelector('.manager-badge-wolf').click();
    assert(!root.classList.contains('manager-mode')&&managerDataCanvas.width===1
      &&managerDataFrame===0&&animationLibrary.raf===0&&managerImpacts.size===0,
      'Clicking the wolf badge restores customer mode and releases manager frames and impacts');
    assert(staffButton.textContent==='🔒'&&!staffButton.querySelector('.manager-badge-wolf'),
      'Customer mode restores the original lock button rather than showing the manager badge');
    assert(!welcomeCover.isConnected,'The manager welcome-cover hard stop remains intact');
    for(let i=0;i<8;i++){
      localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
      override(document,'hidden',true);document.dispatchEvent(new Event('visibilitychange'));
      assert(managerDataFrame===0&&animationLibrary.raf===0&&managerDataScene===null&&managerDataCanvas.width===1,
        `Hidden/reopen cycle ${i+1} releases the background scene and frames`);
      override(document,'hidden',false);updateStaffUI();
    }
    override(headingSphereMotion,'matches',false);
    for(const [width,height] of [[430,932],[932,430]]){
      override(window,'innerWidth',width);override(window,'innerHeight',height);startManagerDataFlow();
      assert(managerDataCanvas.width===Math.round(width*600/932)&&managerDataCanvas.height===Math.round(height*600/932),
        `Phone ${width}x${height} rotation keeps the 600px backing limit`);
    }
    restore(window,'innerWidth',saved.width);restore(window,'innerHeight',saved.height);
    window.matchMedia=saved.matchMedia;
    override(phoneLayout,'matches',false);override(headingSphereMotion,'matches',false);
    style.textContent='';localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+60000));updateStaffUI();
    main.querySelector('.hero').classList.add('manager-effect-visible');startManagerDataFlow();
    assert(managerDataCanvas.width>1&&!main.querySelector('.heading-sphere'),
      'Mac retains its sharp background without restoring retired heading controls');
    return {passed:checks.length,checks,desktop,phone,phoneBackgroundPaintsPerSecond:paints*1000/elapsed};
  }finally{
    clearTimeout(managerScrollTimer);managerScrollPaused=false;root.classList.remove('manager-scrolling');
    finishManagerImpacts();
    restore(phoneLayout,'matches',saved.phone);restore(headingSphereMotion,'matches',saved.reduced);
    restore(document,'hidden',saved.hidden);restore(window,'devicePixelRatio',saved.ratio);style.remove();
    restore(window,'innerWidth',saved.width);restore(window,'innerHeight',saved.height);
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    if(saved.avatar===null)localStorage.removeItem(MANAGER_AVATAR_KEY);else localStorage.setItem(MANAGER_AVATAR_KEY,saved.avatar);
    current=saved.current;activeGroup=saved.activeGroup;q.value=saved.query;updateStaffUI();render();
    window.scrollTo(0,saved.scrollY);
  }
};
