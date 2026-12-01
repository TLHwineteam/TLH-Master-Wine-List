/* Load in the local app, then await runAnimationLibraryTests('touch' or 'mouse'). No database writes. */
window.runAnimationLibraryTests=async(pointerType='touch')=>{
  const library=animationLibrary,id=AnimationLibrary.category.id;
  const saved={staff:localStorage.getItem(STAFF_SESSION_KEY),current,activeGroup,openCat,query:q.value,lang,
    navigationHidden,scrollY,hidden:Object.getOwnPropertyDescriptor(document,'hidden'),
    motion:Object.getOwnPropertyDescriptor(library.motion,'matches'),siteEnabled,remoteLockEnabled,
    avatarState:library.avatarState,selectAvatar:library.selectAvatar};
  const checks=[],captures=[];
  const assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const restore=(object,key,descriptor)=>descriptor?Object.defineProperty(object,key,descriptor):delete object[key];
  const send=(type,target,point,pointerId=411)=>target.dispatchEvent(new PointerEvent(type,{
    bubbles:true,cancelable:true,isPrimary:true,button:0,pointerId,pointerType,clientX:point.x,clientY:point.y
  }));
  const open=async kind=>{
    library.close(false);
    const card=main.querySelector(`[data-animation="${kind}"]`);
    await library.open(kind,card);
    assert(library.dialog.open&&library.ready,`${kind} opens a ready, modal animation studio`);
    const target=library.target;
    captures.push([target,target.setPointerCapture,target.releasePointerCapture,target.hasPointerCapture]);
    target.setPointerCapture=()=>{};target.releasePointerCapture=()=>{};target.hasPointerCapture=()=>false;
    const box=target.getBoundingClientRect(),point={x:box.left+box.width/2,y:box.top+box.height/2};
    assert(document.elementFromPoint(point.x,point.y)?.closest('.animation-target')===target,
      `${kind} has a reachable artwork target above all decorative layers`);
    return {target,point,card};
  };
  const seek=elapsed=>{library.effect.startedAt=performance.now()-elapsed;library.start();};
  const prepare=()=>{
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+3600000));
    updateStaffUI();current=id;activeGroup=null;openCat='';q.value='';navR();render();
  };
  try{
    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    Object.defineProperty(library.motion,'matches',{configurable:true,value:false});
    siteEnabled=true;remoteLockEnabled=false;applySiteEnabled();applyRemoteLock();
    lang='en';navigationHidden=true;
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();updateLanguageUI();navR();render();
    const count=totalSelections;
    assert(!pageCategories().some(category=>category.id===id)&&!navigationCategories().some(category=>category.id===id),
      'Customer sidebar, page bar and swipe source exclude the animation library');
    navigateToCategory(AnimationLibrary.category);
    assert(current!==id&&!main.querySelector('.animation-library'),'Customer navigation rejects the private category');
    await library.open('dragon',null);
    assert(!library.dialog.open,'Customer mode cannot open an animation popup through its API');
    prepare();
    const pages=pageCategories(),categories=navigationCategories(),sake=pages.findIndex(category=>category.id==='c25');
    assert(pages[sake+1]?.id===id&&categories[categories.findIndex(category=>category.id==='c25')+1]?.id===id,
      'The manager library is immediately after Sake in both navigation orders');
    assert(pageStrip.querySelectorAll('.page-thumb').length===C.length+1
      &&pageStrip.querySelector(`[data-category="${id}"]`)?.getAttribute('aria-haspopup')===null,
      'The manager page bar includes the collection without wine subcategories');
    assert(C.every(category=>category.id!==id)&&window.WINE_DATA.every(category=>category.id!==id)
      &&count===totalSelections&&!catalogue.getData().some(category=>category.id===id),
      'The library is presentation-only: not in the wine data, shared catalogue, exports or selection count');
    assert(!catalogue.exportSource().includes('"id": "animation-library"'),
      'The actual wines.js exporter contains no animation-library category');
    assert(main.querySelectorAll('.animation-card').length===3&&main.querySelectorAll('.library-slot').length===6,
      'The cabinet contains three avatar cards and three noninteractive collection slots');
    assert([...main.querySelectorAll('figcaption')].map(caption=>caption.textContent).join('|')==='The Ice Dragon|The Cosmic Wheel|The Cyber Wolf',
      'All three card names appear beneath their artwork');
    let avatarSnapshot={ready:true,selected:'wolf',name:'Marco'};
    let chosenAvatar=null;
    library.avatarState=()=>avatarSnapshot;
    library.selectAvatar=async kind=>{chosenAvatar=kind;};
    library.refreshAvatars();
    assert(main.querySelector('[data-avatar-owner="wolf"]').textContent==='Marco’s avatar'
      &&main.querySelector('[data-avatar-select="wolf"]').getAttribute('aria-pressed')==='true',
      'The assigned wolf is explicitly labelled Marco’s avatar');
    assert(!main.querySelector('[data-avatar-select="dragon"]').disabled
      &&!main.querySelector('[data-avatar-select="wheel"]').disabled,
      'Every avatar card is freely selectable without ownership restrictions');
    main.querySelector('[data-avatar-select="wheel"]').click();await wait(0);
    assert(chosenAvatar==='wheel'&&!library.dialog.open,'Clicking the artwork selects an avatar without opening a popup');
    avatarSnapshot={...avatarSnapshot,ready:false};library.refreshAvatars();
    assert(main.querySelector('[data-avatar-select="wheel"]').disabled,'Unavailable manager mode disables avatar changes');
    avatarSnapshot={...avatarSnapshot,ready:true,name:'<img src=x onerror=alert(1)>'};
    library.refreshAvatars();
    assert(main.querySelector('[data-avatar-owner="wolf"]').textContent.includes('<img')
      &&!main.querySelector('[data-avatar-owner="wolf"] img'),'Avatar owner names render as text, never executable markup');
    library.avatarState=saved.avatarState;library.selectAvatar=saved.selectAvatar;library.refreshAvatars();
    main.querySelector('[data-avatar-preview="wolf"]').click();await wait(100);
    assert(library.dialog.open&&library.kind==='wolf','A separate in-library preview opens the selected animation');
    library.close(false);
    assert(!main.querySelector('.wine,.wotm-feature,.legal,.catalogue-manage')&&catalogueToolbar.hidden,
      'The collection is not rendered as wines, with no prices, wine disclaimer or catalogue editor');
    assert(main.querySelectorAll('[data-bone]').length===15&&main.querySelectorAll('[data-surface]').length===70,
      'The static dragon card preserves the premium fifteen-bone, seventy-triangle anatomy');
    q.value='The Ice Dragon';render();renderPageStrip();
    assert(!main.querySelector('.animation-library,.animation-card')&&pageStrip.hidden,
      'Wine search never mixes private animation cards with wine results');
    prepare();navigateToCategory(C.find(category=>category.id==='c25'));turnCategoryBy(1);
    assert(current===id,'Manager page turning from Sake enters the collection');
    turnCategoryBy(1);assert(current===C[0].id,'Page turning wraps from the collection to the first wine page');
    turnCategoryBy(-1);assert(current===id,'Reverse page turning reaches the manager collection');
    navigationHidden=false;updateNavigationToggle();navR();
    nav.querySelector('[data-cat="c25"]').click();nav.querySelector(`[data-cat="${id}"]`).click();
    assert(current===id&&!!main.querySelector('.animation-library'),'Sidebar selection opens the same collection');
    navigationHidden=true;updateNavigationToggle();
    let {target,point,card}=await open('dragon');
    assert(library.dialog.querySelector('h2').textContent==='The Ice Dragon'
      &&!library.stage.querySelector('.navigation-wheel,.library-wheel'),
      'The Ice Dragon popup contains no wheel or object for the fire to hit');
    assert(library.dialog.getAttribute('aria-labelledby')==='animation-title'
      &&library.dialog.getAttribute('aria-describedby')==='animation-instructions'
      &&document.body.classList.contains('animation-player-open'),
      'The player has a named/described native modal and prevents background scrolling');
    const bounds=library.dialog.getBoundingClientRect(),stage=library.stage.getBoundingClientRect(),art=target.getBoundingClientRect();
    assert(bounds.left>=7&&bounds.right<=innerWidth-7&&bounds.top>=7&&bounds.bottom<=innerHeight-7,
      'The popup fits the current viewport');
    assert(art.left>=stage.left&&art.right<=stage.right&&art.top>=stage.top&&art.bottom<=stage.bottom,
      'The grounded dragon fits entirely inside its independent stage');
    send('pointerdown',target,point);send('pointerup',target,point);
    target.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
    await wait(AnimationLibrary.holdMs+30);
    assert(!library.effect&&!library.holdTimer,'A quick artwork tap is inert rather than accidentally playing');
    for(const action of ['move','cancel','second-pointer','blur']){
      send('pointerdown',target,point);
      if(action==='move')send('pointermove',target,{x:point.x+24,y:point.y});
      if(action==='cancel')send('pointercancel',target,point);
      if(action==='second-pointer')send('pointerdown',library.dialog,point,412);
      if(action==='blur')window.dispatchEvent(new Event('blur'));
      await wait(AnimationLibrary.holdMs+30);
      assert(!library.effect&&!library.holdTimer&&!library.gesture,`${action} cancels pending animation activation`);
    }
    send('pointerdown',target,point);await wait(AnimationLibrary.holdMs+80);
    assert(library.effect?.kind==='dragon'&&library.gesture?.held&&target.getAttribute('aria-busy')==='true',
      'A 450ms primary-pointer hold starts only the dragon effect');
    const started=library.effect.startedAt;
    library.play();assert(library.effect.startedAt===started,'Busy playback cannot be restarted by repeated activation');
    send('pointerup',target,point);
    assert(library.effect&&!library.holdTimer&&!library.gesture,'Releasing after activation lets the dragon finish');
    seek(AnimationLibrary.chargeMs+250);
    const breath=AnimationLibrary.frame('dragon',AnimationLibrary.chargeMs+250),pose=library.dragonPose(breath,2000);
    assert(breath.phase==='breathing'&&pose.fire===1&&pose.stage===2,'Standing and bracing precede the full-strength independent fire breath');
    const expected=CosmicDragonRig.point(pose.rig.bones.head,169*.65,17);
    assert(Math.hypot(expected.x-pose.rig.mouth.x,expected.y-pose.rig.mouth.y)<.00001
      &&pose.mouthX>0&&pose.mouthX<800&&pose.mouthY>0&&pose.mouthY<library.geometry.stageHeight,
      'The flame starts at the animated mouth and stays in the local studio geometry');
    const context=library.context,originalRotate=context.rotate,originalTranslate=context.translate;
    const rotations=[],translations=[];
    context.rotate=function(angle){rotations.push(angle);return originalRotate.call(this,angle);};
    context.translate=function(x,y){translations.push([x,y]);return originalTranslate.call(this,x,y);};
    try{drawCosmicDragonFire(context,breath,library.phone,pose);}
    finally{context.rotate=originalRotate;context.translate=originalTranslate;}
    assert(Math.abs(rotations[0]-pose.mouthAngle)<.000001
      &&translations[0][0]===pose.mouthX&&translations[0][1]===pose.mouthY,
      'Fire follows the head direction into open air, not a fixed wheel-centre target');
    for(let index=0;index<=200;index++){
      const sample=CosmicDragonRig.pose(index/100,2.4,.7);
      assert(Object.values(sample.bones).every(matrix=>matrix.every(Number.isFinite)),`Rig transforms stay finite at stage ${index/100}`);
      const rear=CosmicDragonRig.point(sample.bones.shin,160*110/Math.hypot(160,230),230*110/Math.hypot(160,230));
      assert(Math.hypot(rear.x-368,rear.y-575)<.001,`The hind foot remains planted at stage ${index/100}`);
    }
    for(let index=0;index<=100;index++){
      const elapsed=AnimationLibrary.chargeMs+AnimationLibrary.breathMs+AnimationLibrary.fireTailMs+AnimationLibrary.settleMs*index/100;
      const sample=library.dragonPose(AnimationLibrary.frame('dragon',Math.min(elapsed,5315.999)),2000);
      assert(sample.rig.hip.y>=437&&sample.rig.claw.y>=563,
        `Direct recovery avoids another standing or raised-claw action at ${index}%`);
    }
    const phaseNames=new Set(Array.from({length:540},(_,index)=>AnimationLibrary.frame('dragon',index*10).phase));
    assert(!phaseNames.has('impact')&&!phaseNames.has('burst')&&!phaseNames.has('reforming'),
      'Dragon playback never triggers wheel contact, destruction or re-formation');
    seek(5317);assert(!library.effect&&library.stage.dataset.state==='idle','The dragon finishes directly in its idle sitting pose');
    target.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    assert(library.effect?.kind==='dragon','Enter activates the focused artwork without a pointer hold');
    library.dialog.querySelector('.animation-reset').click();
    assert(!library.effect&&!target.hasAttribute('aria-busy')&&!animationCloudSprites,
      'Reset restores the sitting dragon and releases prepared effect textures');
    target.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true,repeat:true}));
    assert(!library.effect,'Repeating a held keyboard key cannot start another cycle');
    library.dialog.querySelector('.animation-close').click();await wait(30);
    assert(!library.dialog.open&&document.activeElement===card&&!document.body.classList.contains('animation-player-open'),
      'Close restores focus to the original collection card and unlocks scrolling');
    ({target,point,card}=await open('wheel'));
    assert(!library.stage.querySelector('.dragon-rig')&&library.stage.querySelectorAll('.navigation-wheel').length===1,
      'The Cosmic Wheel has its own popup without a dragon');
    const origin={...library.geometry};
    send('pointerdown',target,point);await wait(AnimationLibrary.holdMs+80);send('pointerup',target,point);
    assert(library.effect?.kind==='wheel','Holding the wheel independently starts its own cinematic');
    const a=AnimationLibrary.frame('wheel',1800),b=AnimationLibrary.frame('wheel',2700),c=AnimationLibrary.frame('wheel',3599);
    assert(a.spin>0&&b.spin-a.spin>a.spin&&c.meshScale<.081&&a.meshScale>b.meshScale,
      'The wheel increasingly accelerates while contracting to its compact pre-bang core');
    seek(4000);
    assert(library.stage.dataset.state==='burst'&&library.target.querySelector('.library-wheel-art').style.opacity==='0',
      'The contracted wheel disappears into the existing big-bang effect');
    assert(library.geometry.x===origin.x&&library.geometry.y===origin.y&&current===id,
      'The big bang stays anchored inside the card studio and never scrolls or changes the wine page');
    seek(6200);
    assert(library.stage.dataset.state==='reforming'
      &&Number(library.target.querySelector('.library-wheel-art').style.opacity)>0,
      'The wheel reforms independently at the same local origin');
    const startingAngle=library.effect.startAngle;
    seek(9201);
    assert(!library.effect&&library.stage.dataset.state==='idle'&&!target.hasAttribute('aria-busy'),
      'The entire wheel cycle finishes once and restores a playable idle wheel');
    assert(Math.abs(library.wheelAngle(performance.now())-startingAngle)<.05,
      'Re-formation resumes idle rotation without an angle jump');
    assert(Math.max(library.canvas.width,library.canvas.height)<=(library.phone?1024:2048),
      'The studio canvas obeys the phone/desktop maximum backing dimensions');
    library.play();send('pointercancel',target,point);
    library.reset();
    window.dispatchEvent(new Event('resize'));
    assert(!library.effect&&library.dialog.open&&library.raf!==0,'Resizing preserves the popup while safely resetting and remeasuring playback');
    Object.defineProperty(library.motion,'matches',{configurable:true,value:true});
    library.motion.dispatchEvent(new Event('change'));library.play();
    assert(library.effect&&library.stage.dataset.state==='calm'&&library.raf===0&&!animationCloudSprites,
      'Reduced Motion uses a static glow with no fire, spin, burst or animation loop');
    const staticContext=library.context,originalClear=staticContext.clearRect;
    let staticPaints=0;
    staticContext.clearRect=function(...args){staticPaints++;return originalClear.apply(this,args);};
    try{
      const still=staticContext.getImageData(0,0,library.canvas.width,library.canvas.height).data;
      await wait(80);
      const later=staticContext.getImageData(0,0,library.canvas.width,library.canvas.height).data;
      // GPU-to-CPU readback can round channels by one; a static scene must never repaint.
      assert(staticPaints===0&&still.every((value,index)=>Math.abs(value-later[index])<=1),
        'Reduced Motion keeps the rendered frame unchanged without repainting');
    }finally{staticContext.clearRect=originalClear;}
    await wait(1200);
    assert(!library.effect&&library.calmTimer===0,'Reduced Motion keyboard/Play feedback clears itself');
    Object.defineProperty(library.motion,'matches',{configurable:true,value:false});library.motion.dispatchEvent(new Event('change'));
    library.play();Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));
    assert(!library.effect&&library.raf===0&&library.canvas.width===1&&!animationCloudSprites
      &&library.target.querySelector('.wheel-core canvas').width===1,'Hiding the tab cancels playback and releases all stage/corona/core backings');
    Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));
    assert(library.raf!==0&&library.canvas.width>1,'Returning to the open popup resumes only its idle scene');
    library.dialog.dispatchEvent(new Event('cancel',{cancelable:true}));
    assert(!library.dialog.open&&library.raf===0&&library.canvas.width===1,'Native Escape/cancel closes the modal and releases its renderer');
    ({target,point,card}=await open('wolf'));
    assert(library.stage.querySelectorAll('[data-wolf-bone]').length===20
      &&!library.stage.querySelector('.dragon-rig,.navigation-wheel'),
      'The full wolf studio includes independently articulated hands without a portrait, dragon or wheel');
    assert(!library.stage.querySelector('.wolf-portrait')
      &&library.target.querySelector('.wolf-rig').dataset.form==='wolf',
      'Idle displays the actual four-legged wolf, never the old square portrait');
    send('pointerdown',target,point);await wait(AnimationLibrary.holdMs+60);send('pointerup',target,point);
    assert(library.effect?.kind==='wolf'&&!animationCloudSprites,'The wolf hold starts an independent texture-bounded cinematic');
    const wolfPhases=new Set();
    for(let elapsed=0;elapsed<CyberWolfRig.duration;elapsed+=25){
      const sample=CyberWolfRig.frame(elapsed);
      wolfPhases.add(sample.phase);
      const pose=CyberWolfRig.pose(sample,elapsed);
      assert(Object.values(pose.bones).every(matrix=>matrix.every(Number.isFinite)),
        `All wolf bone transforms are finite at ${elapsed}ms`);
    }
    assert([...wolfPhases].filter(phase=>phase.endsWith('-strike')).join('|')==='first-strike|second-strike',
      'Exactly two independent claw attacks follow the transformation');
    const wolfPose=CyberWolfRig.pose(null,0,true),werewolfPose=CyberWolfRig.pose(CyberWolfRig.frame(3100),0,true);
    assert(werewolfPose.root.y<wolfPose.root.y&&wolfPose.opacity.body===0&&werewolfPose.opacity.body===1,
      'The quadruped rises into a fully opaque upright body before attacking');
    const anchor=(matrix,x,y)=>({x:matrix[0]*x+matrix[2]*y+matrix[4],y:matrix[1]*x+matrix[3]*y+matrix[5]});
    const crouched=CyberWolfRig.pose(CyberWolfRig.frame(1150),0,true);
    assert(crouched.root.y-wolfPose.root.y>20&&crouched.shoulder.y>wolfPose.shoulder.y,
      'The wolf visibly loads its legs and lowers its shoulders before rising');
    const loaded=CyberWolfRig.pose(CyberWolfRig.frame(3550),0,true);
    const followThrough=CyberWolfRig.pose(CyberWolfRig.frame(3900),0,true);
    assert(followThrough.root.x-loaded.root.x>45
      &&followThrough.shoulder.x-loaded.shoulder.x>60,
      'The first slash drives through the hips and chest rather than moving an isolated arm');
    const handSpeed=(start,end)=>{
      const a=CyberWolfRig.pose(CyberWolfRig.frame(start),0,true).tips.claw;
      const b=CyberWolfRig.pose(CyberWolfRig.frame(end),0,true).tips.claw;
      return Math.hypot(a.x-b.x,a.y-b.y)/(end-start);
    };
    assert(handSpeed(3670,3820)>handSpeed(3000,3500)*2,
      'The claw accelerates sharply out of its slower anticipation');
    for(const [start,length,tip] of [[3550,500,'claw'],[4550,550,'far-claw']]){
      for(let elapsed=start;elapsed<=start+length;elapsed+=25){
        const movement=CyberWolfRig.pose(CyberWolfRig.frame(elapsed),0,true);
        assert(movement.tips[tip].x>movement.shoulder.x+80,
          `The ${tip==='claw'?'first':'second'} attacking hand stays in front of the muzzle-facing chest, not by the tail, at ${elapsed}ms`);
      }
      const points=[],context=document.createElement('canvas').getContext('2d');
      for(const method of ['moveTo','lineTo']){
        const original=context[method].bind(context);
        context[method]=(x,y)=>{points.push({x,y});original(x,y);};
      }
      const elapsed=start+length*.65,sample=CyberWolfRig.frame(elapsed);
      CyberWolfRig.draw(context,sample,{x:0,y:0,width:800,height:600},0,pointerType==='touch',false);
      const movement=CyberWolfRig.pose(sample,0,true);
      assert(points.length>0&&points.every(point=>point.x>movement.shoulder.x+30),
        `All three rendered ${tip==='claw'?'first':'second'} claw ribbons stay ahead of the wolf instead of wrapping behind its tail`);
    }
    const counterLoaded=CyberWolfRig.pose(CyberWolfRig.frame(4550),0,true);
    const counterFollowThrough=CyberWolfRig.pose(CyberWolfRig.frame(4950),0,true);
    assert(counterFollowThrough.root.x-counterLoaded.root.x>30
      &&counterFollowThrough.shoulder.x-counterLoaded.shoulder.x>40,
      'The counterattack drives the hips and chest forward again instead of lunging backward');
    const planted=['','far-'].map(prefix=>anchor(loaded.bones[prefix+'shin'],229,332));
    let maximumStep=0,maximumStepAt='',previous=null;
    for(let elapsed=0;elapsed<=CyberWolfRig.duration;elapsed+=10){
      const movement=CyberWolfRig.pose(CyberWolfRig.frame(elapsed),0,true);
      if(previous){
        for(const name of Object.keys(movement.bones)){
          if(movement.opacity[name]<.05||previous.opacity[name]<.05)continue;
          const a=anchor(previous.bones[name],192,192),b=anchor(movement.bones[name],192,192);
          const distance=Math.hypot(a.x-b.x,a.y-b.y);
          if(distance>maximumStep){maximumStep=distance;maximumStepAt=`${name} at ${elapsed}ms`;}
        }
      }
      previous=movement;
    }
    assert(maximumStep<32,`The visible rig has no single-frame pose snaps (${maximumStep.toFixed(2)} stage pixels per 10ms, ${maximumStepAt})`);
    for(let elapsed=3550;elapsed<=5800;elapsed+=50){
      const movement=CyberWolfRig.pose(CyberWolfRig.frame(elapsed),0,true);
      assert(['','far-'].every((prefix,index)=>{
        const toe=anchor(movement.bones[prefix+'shin'],229,332);
        return Math.hypot(toe.x-planted[index].x,toe.y-planted[index].y)<.001;
      }),`Both hind paws remain grounded during weight transfer at ${elapsed}ms`);
      assert(['','far-'].every(prefix=>{
        const hip=anchor(movement.bones[prefix+'thigh'],191,65);
        const knee=anchor(movement.bones[prefix+'thigh'],220,332);
        const ankle=anchor(movement.bones[prefix+'shin'],229,332);
        return Math.abs(Math.hypot(knee.x-hip.x,knee.y-hip.y)-101)<.001
          &&Math.abs(Math.hypot(ankle.x-knee.x,ankle.y-knee.y)-104)<.001;
      }),`Weight shifts bend the knees without stretching the hind legs at ${elapsed}ms`);
    }
    const settled=CyberWolfRig.pose(CyberWolfRig.frame(CyberWolfRig.duration-.01),0,true);
    assert(Object.entries(wolfPose.bones).every(([name,matrix])=>
      matrix.every((value,index)=>Math.abs(value-settled.bones[name][index])<.001)),
      'Head, tail and body finish settling before the player returns to idle');
    for(const boundary of [1000,2900,3550,4050,4550,5100,5800,7200]){
      const before=CyberWolfRig.pose(CyberWolfRig.frame(boundary-.1),0,true);
      const after=CyberWolfRig.pose(CyberWolfRig.frame(boundary+.1),0,true);
      assert(Object.keys(before.bones).every(name=>{
        const a=anchor(before.bones[name],192,192),b=anchor(after.bones[name],192,192);
        return Math.hypot(a.x-b.x,a.y-b.y)<1;
      }),`Wolf anatomical layers remain continuous across the ${boundary}ms phase boundary`);
    }
    for(let elapsed=0;elapsed<CyberWolfRig.duration;elapsed+=125){
      const pose=CyberWolfRig.pose(CyberWolfRig.frame(elapsed),0,true);
      for(const [prefix,sign] of [['',1],['far-',-1]]){
        const shoulder=anchor(pose.bones[prefix+'arm'],146,96),elbow=anchor(pose.bones[prefix+'arm'],237,319);
        const forearm=anchor(pose.bones[prefix+'claw'],111,82),wrist=anchor(pose.bones[prefix+'claw'],174,153);
        const hand=anchor(pose.bones[prefix+'hand'],174,153),tip=anchor(pose.bones[prefix+'hand'],236,330);
        assert(Math.hypot(elbow.x-forearm.x,elbow.y-forearm.y)<.001
          &&Math.hypot(wrist.x-hand.x,wrist.y-hand.y)<.001,
          `Actual painted elbow and wrist joints remain connected at ${elapsed}ms (${prefix||'near'})`);
        const upper={x:elbow.x-shoulder.x,y:elbow.y-shoulder.y};
        const lower={x:wrist.x-elbow.x,y:wrist.y-elbow.y};
        const fingers={x:tip.x-wrist.x,y:tip.y-wrist.y};
        const bend=-Math.atan2(upper.x*lower.y-upper.y*lower.x,upper.x*lower.x+upper.y*lower.y);
        const wristBend=Math.atan2(lower.x*fingers.y-lower.y*fingers.x,lower.x*fingers.x+lower.y*fingers.y);
        const lift=Math.atan2(upper.x,upper.y);
        assert(bend>=0&&bend<2.4&&lift>-.7&&lift<1.6&&Math.abs(wristBend)<.22,
          `Shoulder, elbow and wrist keep natural bend directions throughout the rise and attacks at ${elapsed}ms (${prefix||'near'})`);
        assert(Math.abs(Math.hypot(upper.x,upper.y)-90)<.001
          &&Math.abs(Math.hypot(lower.x,lower.y)-76)<.001&&Math.abs(Math.hypot(fingers.x,fingers.y)-68)<.001,
          `Arm motion does not stretch the upper arm, forearm or hand at ${elapsed}ms (${prefix||'near'})`);
        assert(['arm','claw','hand'].every(name=>{
          const m=pose.bones[prefix+name];
          return (name==='arm'?sign:1)*(m[0]*m[3]-m[1]*m[2])>0;
        }),`Shoulder handedness and pronated forearms remain stable without turning inside out at ${elapsed}ms (${prefix||'near'})`);
        assert(Math.hypot(tip.x-pose.tips[prefix+'claw'].x,tip.y-pose.tips[prefix+'claw'].y)<.001,
          `Claw trails follow the independently articulated fingertips at ${elapsed}ms (${prefix||'near'})`);
        if(pose.reveal===1){
          const socket=anchor(pose.bones.body,sign<0?92:292,118);
          assert(Math.hypot(shoulder.x-socket.x,shoulder.y-socket.y)<.001,
            `The shoulder follows its painted torso socket during weight shifts at ${elapsed}ms (${prefix||'near'})`);
        }
      }
    }
    for(let elapsed=4550;elapsed<=5100;elapsed+=25){
      const pose=CyberWolfRig.pose(CyberWolfRig.frame(elapsed),0,true);
      const hand=pose.bones['far-hand'],thumb=anchor(hand,153,233),knuckles=anchor(hand,218,209);
      assert(thumb.y>knuckles.y,
        `The second striking hand keeps its palm side down beneath the knuckle armour at ${elapsed}ms`);
      if(elapsed>=4675){
        const talon=anchor(hand,247,330),finger=anchor(hand,263,222);
        assert(talon.y>finger.y,
          `The second attack's claws rake down rather than curling upward at ${elapsed}ms`);
      }
    }
    for(const [elapsed,phase] of [[450,'awakening'],[1800,'transforming'],[3200,'first-windup'],
      [3780,'first-strike'],[4300,'second-windup'],[4800,'second-strike'],[5400,'recovering'],[6500,'reverting']]){
      seek(elapsed);
      assert(library.stage.dataset.state===phase&&library.dialog.open,`Wolf stage renders ${phase} within the same modal`);
    }
    seek(CyberWolfRig.duration+1);
    assert(!library.effect&&library.stage.dataset.state==='idle'
      &&target.querySelector('.wolf-rig').dataset.form==='wolf'
      &&target.querySelector('.wolf-rig').style.opacity==='1','The completed werewolf returns to the full-bodied wolf');
    Object.defineProperty(library.motion,'matches',{configurable:true,value:true});
    library.motion.dispatchEvent(new Event('change'));library.play();
    assert(library.stage.dataset.state==='calm'&&library.raf===0
      &&target.querySelector('.wolf-rig').dataset.form==='wolf','Reduced Motion keeps the full wolf still without transformation or claw flashes');
    library.reset();Object.defineProperty(library.motion,'matches',{configurable:true,value:false});
    library.motion.dispatchEvent(new Event('change'));
    library.play();library.dialog.querySelector('.animation-reset').click();
    assert(!library.effect&&!target.hasAttribute('aria-busy'),'Wolf Reset cancels every pending strike and restores its avatar');
    library.close(false);
    for(const method of ['prepareTextures','drawFire','drawCore']){
      await open(method==='drawCore'?'wheel':'dragon');
      const original=library[method];
      try{
        library[method]=()=>{throw new Error(`Expected ${method} failure`);};
        if(method==='prepareTextures')library.play();else library.start();
        assert(library.stage.dataset.state==='error'&&!library.ready
          &&library.target.disabled&&library.playButton.disabled,
          `${method} failure visibly stops playback and disables unavailable artwork`);
        assert(!library.dialog.querySelector('.animation-error').hidden
          &&library.dialog.querySelector('.animation-error').textContent.includes(method),
          `${method} failure reports the actual drawing/texture error`);
        await wait(50);
        assert(!library.effect&&library.raf===0&&library.canvas.width===1&&!animationCloudSprites,
          `${method} failure releases backing/textures and cannot resume its idle loop`);
      }finally{library[method]=original;library.close(false);}
    }
    const decode=HTMLImageElement.prototype.decode;
    try{
      HTMLImageElement.prototype.decode=()=>Promise.reject(new Error('Expected artwork decode failure'));
      await library.open('dragon',main.querySelector('[data-animation="dragon"]'));
      assert(library.stage.dataset.state==='error'&&!library.ready&&library.playButton.disabled
        &&!library.dialog.querySelector('.animation-error').hidden&&library.raf===0,
        'Failed artwork decoding leaves an accessible error, not a playable broken studio');
    }finally{HTMLImageElement.prototype.decode=decode;library.close(false);}
    await open('wheel');library.play();
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()-1));await wait(50);
    assert(!library.dialog.open&&!library.effect&&library.raf===0,
      'An expired manager session cannot leave private playback visible between UI timer ticks');
    prepare();
    await open('dragon');library.play();render();
    assert(!library.dialog.open&&!library.effect&&library.raf===0,'Wine/category rendering cannot leave an orphaned playing popup');
    lang='zh';updateLanguageUI();navR();render();
    assert(main.querySelector('#library-title').textContent==='動畫收藏館'
      &&main.querySelector('figcaption').textContent==='The Ice Dragon','Chinese UI localizes the library while retaining the requested card names');
    library.avatarState=()=>({ready:true,selected:'wolf',name:'Marco'});
    library.refreshAvatars();
    assert(main.querySelector('[data-avatar-owner="wolf"]').textContent==='Marco 的頭像',
      'Avatar ownership captions are localized in Chinese');
    library.avatarState=saved.avatarState;library.refreshAvatars();
    await open('wheel');
    assert(library.dialog.querySelector('#animation-instructions').textContent.includes('長按')
      &&library.target.getAttribute('aria-label').includes('加速旋轉'),'Popup instructions and artwork activation labels are bilingual');
    remoteLockEnabled=true;applyRemoteLock();
    assert(!library.dialog.open&&!library.effect,'Service locking closes private playback before the lock overlay');
    remoteLockEnabled=false;applyRemoteLock();await open('dragon');siteEnabled=false;applySiteEnabled();
    assert(!library.dialog.open&&!library.effect,'Disabling the installation also closes private playback');
    siteEnabled=true;applySiteEnabled();await open('wheel');lockStaffMode();
    assert(!library.dialog.open&&!library.effect&&library.raf===0&&current==='c25'
      &&!main.querySelector('.animation-library')&&!pageCategories().some(category=>category.id===id),
      'Locking manager mode closes the player, removes the category and safely returns to Sake');
    navigateToCategory(C[0]);
    assert(!main.querySelector('.heading-sphere,.cosmic-dragon,.navigation-wheel'),'Wine headings no longer contain animation controls in customer mode');
    prepare();navigateToCategory(C[0]);
    assert(!main.querySelector('.heading-sphere,.cosmic-dragon,.navigation-wheel'),'Wine headings also remain animation-free in manager mode');
    return {pointerType,passed:checks.length,checks};
  }finally{
    library.close(false);
    library.avatarState=saved.avatarState;library.selectAvatar=saved.selectAvatar;
    for(const [target,set,release,has] of captures){target.setPointerCapture=set;target.releasePointerCapture=release;target.hasPointerCapture=has;}
    restore(document,'hidden',saved.hidden);restore(library.motion,'matches',saved.motion);
    siteEnabled=saved.siteEnabled;remoteLockEnabled=saved.remoteLockEnabled;applySiteEnabled();applyRemoteLock();
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;q.value=saved.query;lang=saved.lang;
    navigationHidden=saved.navigationHidden;updateLanguageUI();updateStaffUI();navR();render();
    scrollTo({top:saved.scrollY,behavior:'instant'});
  }
};
