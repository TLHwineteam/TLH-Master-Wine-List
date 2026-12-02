/* Load in the app preview, then await runNavigationTextLightTests(). No database writes. */
window.runNavigationTextLightTests=async()=>{
  const saved={staff:localStorage.getItem(STAFF_SESSION_KEY),current,activeGroup,openCat,lang,
    query:q.value,navigationHidden,scrollY,sidebarScroll:nav.closest('.side').scrollTop};
  const checks=[],assert=(condition,message)=>{if(!condition)throw new Error(message);checks.push(message);};
  const featured=CATEGORY_NAV_ORDER.slice(0,5);
  const buttons=()=>[...nav.querySelectorAll('.nav-featured')];
  const normal=()=>{
    localStorage.removeItem(STAFF_SESSION_KEY);updateStaffUI();
    navigationHidden=false;updateNavigationToggle();current=C[0].id;activeGroup=null;openCat='';q.value='';
    navR();render();nav.closest('.side').scrollTop=0;scrollTo({top:0,behavior:'instant'});
  };
  try{
    lang='en';updateLanguageUI();normal();
    assert(!staffUnlocked()&&!document.documentElement.classList.contains('manager-mode'),
      'Guest navigation uses the customer theme');
    assert(buttons().map(button=>button.dataset.cat).join('|')===featured.join('|')
      &&!nav.querySelector('.nav-title-shine')
      &&!nav.getAnimations({subtree:true}).some(animation=>animation.animationName==='customerNavTextLight'),
      'The first five categories remain featured without guest text shine');
    assert(!nav.querySelector('.nav-capsule-orb,.featured-star,svg'),
      'Normal navigation has no star, glass-orb or monogram-like accent');
    for(const button of buttons()){
      const category=C.find(value=>value.id===button.dataset.cat);
      assert(button.firstElementChild.textContent===pick(category,'title'),
        `${category.id} retains its readable title`);
      const label=button.firstElementChild.getBoundingClientRect(),box=button.getBoundingClientRect();
      assert(label.left>=box.left&&label.right<=box.right&&label.height>0,
        `${category.id} keeps its label inside the existing category button`);
    }
    nav.querySelector(`[data-cat="${featured[2]}"]`).click();
    assert(current===featured[2]&&activeGroup===null,
      'Whole-category navigation still selects the same category');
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
      return button.firstElementChild.textContent===title;
    }),'Traditional Chinese retains the same static category layout');
    localStorage.setItem(STAFF_SESSION_KEY,String(Date.now()+3600000));updateStaffUI();
    navigationHidden=false;updateNavigationToggle();navR();render();
    assert(!nav.querySelector('.nav-capsule-orb,.nav-title-shine,[data-cat="animation-library"]'),
      'Manager navigation contains no legacy glass-star, shine or animation library');
    return {passed:checks.length,checks};
  }finally{
    if(saved.staff===null)localStorage.removeItem(STAFF_SESSION_KEY);else localStorage.setItem(STAFF_SESSION_KEY,saved.staff);
    lang=saved.lang;current=saved.current;activeGroup=saved.activeGroup;openCat=saved.openCat;q.value=saved.query;
    navigationHidden=saved.navigationHidden;updateLanguageUI();updateStaffUI();updateNavigationToggle();navR();render();
    nav.closest('.side').scrollTop=saved.sidebarScroll;scrollTo({top:saved.scrollY,behavior:'instant'});
  }
};
