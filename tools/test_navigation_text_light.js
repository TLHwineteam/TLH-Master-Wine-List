/* Load in the app preview, then await runNavigationTextLightTests(). No database writes. */
window.runNavigationTextLightTests=async()=>{
  const saved={staff:localStorage.getItem(STAFF_SESSION_KEY),current,activeGroup,openCat,lang,
    query:q.value,navigationHidden,scrollY,sidebarScroll:nav.closest('.side').scrollTop};
  const checks=[],assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const featured=CATEGORY_NAV_ORDER.slice(0,5),cycle=NAV_TEXT_LIGHT_CYCLE_MS;
  const buttons=()=>[...nav.querySelectorAll('.nav-featured')];
  const lights=()=>buttons().map(button=>button.querySelector('.nav-title-shine'));
  const tracks=()=>lights().map(light=>light.getAnimations({subtree:true}).find(animation=>animation.animationName==='customerNavTextLight'));
  const normal=()=>{
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    navigationHidden=false;updateNavigationToggle();current=C[0].id;activeGroup=null;openCat='';q.value='';
    navR();render();nav.closest('.side').scrollTop=0;scrollTo({top:0,behavior:'instant'});
  };
  try{
    lang='en';updateLanguageUI();normal();await wait(60);
    assert(!staffUnlocked()&&!document.documentElement.classList.contains('manager-mode'),
      'Text lighting belongs to the normal customer theme');
    assert(buttons().map(button=>button.dataset.cat).join('|')===featured.join('|')
      &&nav.querySelectorAll('.nav-title-shine').length===5,
      'Only the first five categories receive the synchronized text light');
    assert(!nav.querySelector('.nav-capsule-orb,.featured-star,svg'),
      'Normal navigation has no star, glass-orb or monogram-like accent');
    for(const button of buttons()){
      const category=C.find(value=>value.id===button.dataset.cat),light=button.querySelector('.nav-title-shine');
      assert(button.querySelector('.nav-featured-label').textContent===pick(category,'title')
        &&light.getAttribute('aria-hidden')==='true'&&!light.textContent
        &&light.dataset.title===pick(category,'title'),
        `${category.id} retains one readable, accessible title without duplicate spoken text`);
      const label=button.querySelector('.nav-featured-label').getBoundingClientRect(),box=button.getBoundingClientRect();
      assert(label.left>=box.left&&label.right<=box.right&&label.height>0,
        `${category.id} keeps its label inside the existing category button`);
      assert(getComputedStyle(light).pointerEvents==='none'
        &&getComputedStyle(button.querySelector('.nav-title-text')).zIndex==='1',
        `${category.id} keeps the original text above its noninteractive light`);
    }
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const animations=tracks(),delay=Number.parseFloat(getComputedStyle(lights()[0]).getPropertyValue('--nav-text-light-delay'));
      assert(animations.every(animation=>animation&&animation.effect.getTiming().duration===cycle),
        'All five CSS lights share the exact 2.5-second cycle, without a JavaScript animation loop');
      assert(lights().every(light=>Number.parseFloat(getComputedStyle(light).getPropertyValue('--nav-text-light-delay'))===delay),
        'Every category inherits the same light phase instead of a staggered delay');
      animations.forEach(animation=>animation.pause());
      for(const elapsed of [200,500,1000,1500,1800]){
        animations.forEach(animation=>{animation.currentTime=cycle+delay+elapsed;});
        const active=lights().map(light=>Number.parseFloat(getComputedStyle(light,'::before').opacity)>.1);
        assert(active.every(Boolean),`All five categories shine together at ${elapsed}ms`);
        const positions=lights().map(light=>getComputedStyle(light,'::before').maskPosition);
        assert(positions.every(position=>position===positions[0]),
          `All five word-sized light sweeps have the same position at ${elapsed}ms`);
      }
      animations.forEach(animation=>{animation.currentTime=cycle+delay+2250;});
      assert(lights().every(light=>Number.parseFloat(getComputedStyle(light,'::before').opacity)===0),
        'All five lights rest together during the half-second pause');
      navR();await wait(60);
      const before={progress:tracks()[0].effect.getComputedTiming().progress,time:performance.now()};
      current=featured[1];navR();render();await wait(60);
      const after={progress:tracks()[0].effect.getComputedTiming().progress,time:performance.now()};
      const elapsed=((after.time-before.time)/cycle)%1,advance=(after.progress-before.progress+1)%1;
      const difference=Math.abs(advance-elapsed);
      assert(Math.min(difference,1-difference)<.025,
        'Selecting a category preserves the shared light phase instead of restarting the shine');
    }else{
      assert(lights().every(light=>getComputedStyle(light).display==='none'),
        'Reduced Motion leaves all category names static and readable');
    }
    nav.querySelector(`[data-cat="${featured[2]}"]`).click();
    assert(current===featured[2]&&activeGroup===null,
      'Decorative lighting does not change whole-category navigation');
    const grouped=C.find(category=>category.id===featured[1]),child=navChildren(grouped)[0];
    nav.querySelector(`[data-cat="${grouped.id}"]`).click();
    assert(openCat===grouped.id&&nav.querySelector(`[data-cat="${grouped.id}"]`).getAttribute('aria-expanded')==='true',
      'Featured categories retain their existing expandable hierarchy');
    nav.querySelector(`.navsub[data-cat="${grouped.id}"]`).click();
    assert(current===grouped.id&&activeGroup===child.name,
      'Subcategory selection still opens the same wine group');
    lang='zh';updateLanguageUI();navR();render();
    assert(buttons().every(button=>{
      const title=pick(C.find(category=>category.id===button.dataset.cat),'title');
      return button.querySelector('.nav-featured-label').textContent===title
        &&button.querySelector('.nav-title-shine').dataset.title===title;
    }),'Traditional Chinese uses the same text-only effect without changing category names');
    navigationHidden=true;updateNavigationToggle();
    assert(lights().every(light=>getComputedStyle(light).display==='none'),
      'Hiding the sidebar removes the light animation from rendering');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+3600000));updateStaffUI();
    navigationHidden=false;updateNavigationToggle();navR();render();
    assert(nav.querySelectorAll('.nav-capsule-orb').length===5&&!nav.querySelector('.nav-title-shine'),
      'Manager mode keeps its original five glass-star accents with no customer light effect');
    assert(buttons().every(button=>getComputedStyle(button).paddingLeft==='55px'),
      'The manager navigation layout and reserved glass-orb space are unchanged');
    return {passed:checks.length,checks};
  }finally{
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    lang=saved.lang;current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;q.value=saved.query;
    navigationHidden=saved.navigationHidden;updateLanguageUI();updateStaffUI();updateNavigationToggle();navR();render();
    nav.closest('.side').scrollTop=saved.sidebarScroll;scrollTo({top:saved.scrollY,behavior:'instant'});
  }
};
