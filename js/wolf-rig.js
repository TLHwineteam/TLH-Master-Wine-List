/* One coherent character: articulated quadruped, continuous rise, then two claw strikes. */
const CyberWolfRig=(()=>{
  const asset='images/cyber-wolf-rig.webp?v=full-wolf-20261117-2';
  const avatar='images/manager-wolf-avatar.webp?v=full-wolf-20261117-2';
  const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const cache=new WeakMap();
  let instance=0;
  const durations=[1000,1900,650,500,500,550,700,1400];
  const phases=['awakening','transforming','first-windup','first-strike','second-windup','second-strike','recovering','reverting'];
  const duration=durations.reduce((sum,value)=>sum+value,0);
  const parts=[
    ['tail',3],['far-thigh',6],['far-shin',7],
    ['far-front',4],['far-paw',5],
    ['quad-body',1],['quad-hip',2],['thigh',6],['shin',7],['pelvis',9],['body',8],
    ['front',4],['paw',5],['arm',10],['claw',11],['hand',11],
    ['far-arm',10],['far-claw',11],['far-hand',11],['head',0]
  ];
  const restingArms={leftLift:-.12,leftFlex:.25,leftWrist:0,rightLift:.12,rightFlex:.25,rightWrist:0};
  // Whole-body keys share one clock so hips lead the chest, hands and delayed tail.
  const motionKeys=[
    [0,{}],
    [550,{crouch:12,headPitch:.09,tailSweep:-.12}],
    [1000,{shift:-12,crouch:22,lean:.06,headPitch:.14,tailSweep:-.2}],
    [1300,{shift:-18,crouch:28,lean:.1,headPitch:.12,tailSweep:-.24}],
    [1900,{shift:-5,crouch:10,headPitch:-.13,tailSweep:.12,leftLift:.2,leftFlex:.65,rightLift:.2,rightFlex:.7}],
    [2500,{shift:7,crouch:3,headPitch:-.16,tailSweep:.26,leftLift:.35,leftFlex:1.3,rightLift:.38,rightFlex:1.2}],
    [2900,{crouch:7,headPitch:-.04,tailSweep:.08,leftLift:.35,leftFlex:1.3,rightLift:.35,rightFlex:1.1}],
    [3250,{shift:-9,crouch:10,lean:-.1,headPitch:.02,tailSweep:-.12,leftLift:.25,leftFlex:1.2,rightLift:1.1,rightFlex:1.3,rightWrist:-.12}],
    [3550,{shift:-17,crouch:12,lean:-.18,headPitch:.05,tailSweep:-.26,leftLift:.2,leftFlex:1.15,rightLift:1.5,rightFlex:1.1,rightWrist:-.18}],
    [3595,{shift:-17,crouch:13,lean:-.19,headPitch:.04,tailSweep:-.27,leftLift:.2,leftFlex:1.15,rightLift:1.5,rightFlex:1.1,rightWrist:-.18}],
    [3660,{shift:-5,crouch:7,lean:-.08,headPitch:-.06,tailSweep:-.22,leftLift:.2,leftFlex:1.15,rightLift:1.2,rightFlex:.8,rightWrist:-.08}],
    [3750,{shift:24,crouch:2,lean:.16,headPitch:-.09,tailSweep:-.08,leftLift:.2,leftFlex:1.2,rightLift:.9,rightFlex:.45,rightWrist:.08}],
    [3860,{shift:34,crouch:6,lean:.22,headPitch:.02,tailSweep:.18,leftLift:.25,leftFlex:1.2,rightLift:.55,rightFlex:.2,rightWrist:.1}],
    [4050,{shift:26,crouch:9,lean:.16,headPitch:.04,tailSweep:.3,leftLift:.3,leftFlex:1.2,rightLift:.3,rightFlex:.6}],
    [4300,{shift:10,crouch:12,lean:-.04,headPitch:.02,tailSweep:.1,leftLift:.95,leftFlex:1.2,leftWrist:-.12,rightLift:.12,rightFlex:.35}],
    [4550,{shift:5,crouch:13,lean:-.12,headPitch:.03,tailSweep:-.22,leftLift:1.35,leftFlex:1.1,leftWrist:-.18,rightLift:.05,rightFlex:.3}],
    [4595,{shift:5,crouch:14,lean:-.13,headPitch:.03,tailSweep:-.23,leftLift:1.35,leftFlex:1.1,leftWrist:-.18,rightLift:.05,rightFlex:.3}],
    [4670,{shift:17,crouch:6,lean:-.02,headPitch:-.06,tailSweep:-.18,leftLift:1.15,leftFlex:.75,leftWrist:-.08,rightLift:.05,rightFlex:.3}],
    [4780,{shift:37,crouch:3,lean:.18,headPitch:-.08,tailSweep:.02,leftLift:1,leftFlex:.4,leftWrist:.08,rightLift:.08,rightFlex:.3}],
    [4920,{shift:45,crouch:8,lean:.25,headPitch:.03,tailSweep:.2,leftLift:.85,leftFlex:.2,leftWrist:.1,rightLift:.12,rightFlex:.35}],
    [5100,{shift:32,crouch:12,lean:.15,headPitch:.06,tailSweep:.3,leftLift:.7,leftFlex:.45,rightLift:.2,rightFlex:.5}],
    [5400,{shift:8,crouch:15,lean:.03,headPitch:.08,tailSweep:.12,leftLift:.25,leftFlex:.75,rightLift:.2,rightFlex:.65}],
    [5800,{crouch:6,headPitch:-.02,tailSweep:.13}],
    [6250,{shift:8,crouch:20,lean:.05,headPitch:.13,tailSweep:.2}],
    [6680,{shift:2,crouch:10,headPitch:.07,tailSweep:-.08}],
    [6980,{}],
    [7200,{}]
  ];
  const restingMotion={shift:0,crouch:0,lean:0,headPitch:0,tailSweep:0,...restingArms};
  const motionFrames=motionKeys.map(([time,values])=>({time,values:{...restingMotion,...values},velocity:{}}));
  motionFrames.forEach((key,index)=>{
    for(const channel of Object.keys(restingMotion)){
      const before=motionFrames[index-1],after=motionFrames[index+1];
      const incoming=before?(key.values[channel]-before.values[channel])/(key.time-before.time):0;
      const outgoing=after?(after.values[channel]-key.values[channel])/(after.time-key.time):0;
      // Monotone tangents carry momentum through a swing without overshooting an extremum.
      key.velocity[channel]=incoming*outgoing>0?2*incoming*outgoing/(incoming+outgoing):0;
    }
  });
  function motion(sample,delay=0){
    const index=phases.indexOf(sample?.phase);
    if(index<0)return restingMotion;
    const elapsed=Math.max(0,durations.slice(0,index).reduce((sum,value)=>sum+value,0)
      +clamp(sample.progress||0)*durations[index]-delay);
    let before=motionFrames[0],after=motionFrames[motionFrames.length-1];
    for(let i=1;i<motionFrames.length;i++){
      if(elapsed<=motionFrames[i].time){before=motionFrames[i-1];after=motionFrames[i];break;}
    }
    const span=after.time-before.time,t=clamp((elapsed-before.time)/span),t2=t*t,t3=t2*t;
    const result={};
    for(const channel of Object.keys(restingMotion)){
      result[channel]=(2*t3-3*t2+1)*before.values[channel]+(t3-2*t2+t)*span*before.velocity[channel]
        +(-2*t3+3*t2)*after.values[channel]+(t3-t2)*span*after.velocity[channel];
    }
    return result;
  }
  function frame(elapsed,reduced=false){
    if(reduced)return {phase:'calm',progress:0,werewolf:0,avatar:1,energy:0};
    elapsed=Math.max(0,elapsed);
    let start=0;
    for(let i=0;i<phases.length;i++){
      if(elapsed<start+durations[i]){
        const progress=(elapsed-start)/durations[i],phase=phases[i];
        const werewolf=phase==='awakening'?0:phase==='transforming'?ease((progress-.1)/.76):
          phase==='reverting'?1-ease((progress-.08)/.8):1;
        return {phase,progress,werewolf,avatar:1-werewolf,energy:elapsed/1000};
      }
      start+=durations[i];
    }
    return {phase:'done'};
  }
  function markup(){
    const id=`wolf-wrist-${++instance}`;
    return `<svg class="wolf-rig" viewBox="0 0 800 600" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="${id}-forearm"><path d="M0 0H384V130L208 142 138 176 0 195Z"/></clipPath>
        <clipPath id="${id}-hand"><path d="M0 177L135 154 207 129 384 107V384H0Z"/></clipPath>
      </defs>
      ${parts.map(([name,cell])=>`<g data-wolf-bone="${name}"><g${name.endsWith('claw')?
        ` clip-path="url(#${id}-forearm)"`:name.endsWith('hand')?` clip-path="url(#${id}-hand)"`:''}>
        <svg width="384" height="384"
          viewBox="${cell%3*384} ${Math.floor(cell/3)*384} 384 384" preserveAspectRatio="none" overflow="hidden">
          <image href="${asset}" width="1152" height="1536"/>
        </svg></g></g>`).join('')}</svg>`;
  }
  function pose(sample,time,still=false){
    const action=motion(sample),follow=motion(sample,95),tail=motion(sample,160);
    const breath=still?0:Math.sin(time/1000*2.15);
    const reveal=sample?.werewolf??0;
    const lean=follow.lean,shift=action.shift;
    const root={x:mix(322,400,reveal)+shift,y:mix(386,340,reveal)+action.crouch+breath*.45};
    const shoulder={x:mix(503,400,reveal)+shift+lean*65,
      y:mix(345,220,reveal)+follow.crouch+breath*1.5};
    const bones={},opacity={};
    const point=(a,b)=>({x:mix(a.x,b.x,reveal),y:mix(a.y,b.y,reveal)});
    const set=(name,x,y,angle,sx,sy,px=192,py=192)=>{
      const c=Math.cos(angle),s=Math.sin(angle),a=c*sx,b=s*sx,cc=-s*sy,d=c*sy;
      bones[name]=[a,b,cc,d,x-a*px-cc*py,y-b*px-d*py];
    };
    const segment=(name,from,to,start,end,thickness=1)=>{
      const dx=end.x-start.x,dy=end.y-start.y,tx=to.x-from.x,ty=to.y-from.y;
      const scale=Math.hypot(tx,ty)/Math.hypot(dx,dy);
      const angle=Math.atan2(ty,tx)-Math.atan2(dy,dx);
      // Landmarks preserve fur/armour proportions while keeping shared joint anchors coincident.
      const c=Math.cos(angle),s=Math.sin(angle);
      const ux=dx/Math.hypot(dx,dy),uy=dy/Math.hypot(dx,dy);
      const xx=uy*uy*thickness+ux*ux,yy=ux*ux*thickness+uy*uy,xy=ux*uy*(1-thickness);
      const a=scale*(c*xx-s*xy),b=scale*(s*xx+c*xy);
      const cc=scale*(c*xy-s*yy),d=scale*(s*xy+c*yy);
      bones[name]=[a,b,cc,d,from.x-a*start.x-cc*start.y,from.y-b*start.x-d*start.y];
    };
    set('tail',root.x-40,root.y-18,.65+reveal*.2+tail.tailSweep+breath*.045,-.58,.58,110,60);
    const bodyCenter=point({x:417+shift,y:346+follow.crouch},{x:root.x,y:300+follow.crouch});
    set('quad-body',bodyCenter.x,bodyCenter.y,-reveal*1.2+lean*.35,-mix(.96,.58,reveal),mix(.76,.87,reveal));
    set('quad-hip',root.x-8,root.y-3,0,-.58,.58);
    set('pelvis',root.x,root.y,action.lean*.32,.56,.45,192,145);
    // Connect the waist to the moving collar instead of sliding a rigid chest over the hips.
    segment('body',{x:root.x,y:root.y+4},{x:shoulder.x,y:shoulder.y-10},
      {x:192,y:280},{x:192,y:80},1.02);
    set('head',shoulder.x+mix(28,6,reveal)-follow.headPitch*18,shoulder.y-mix(2,27,reveal),
      -.06+lean*.3+follow.headPitch+breath*.006,mix(.55,.53,reveal),mix(.55,.53,reveal),178,320);
    const material=ease(clamp((reveal-.25)/.55));
    const canineSkin=clamp((1-material)*2),uprightSkin=clamp(material*2);
    opacity['quad-body']=opacity['quad-hip']=canineSkin;
    opacity.body=opacity.pelvis=uprightSkin;
    const tips={};
    const bodyPoint=(x,y)=>{
      const [a,b,c,d,tx,ty]=bones.body;
      return {x:a*x+c*y+tx,y:b*x+d*y+ty};
    };
    const extend=(from,angle,length)=>({x:from.x+Math.sin(angle)*length,y:from.y+Math.cos(angle)*length});
    for(const [prefix,sign] of [['far-',-1],['',1]]){
      const origin=point({x:503+sign*16+shift,y:354+follow.crouch},
        bodyPoint(sign<0?92:292,118));
      const side=sign===1?'right':'left';
      // Joint-angle choreography cannot flip the elbow through an IK branch when a slash crosses the chest.
      // Handedness mirrors the artwork, not the attack: both arms reach toward the muzzle, away from the tail.
      const upperAngle=action[side+'Lift'];
      const forearmAngle=upperAngle+action[side+'Flex'];
      const handAngle=forearmAngle+action[side+'Wrist'];
      const uprightElbow=extend(origin,upperAngle,90);
      const uprightWrist=extend(uprightElbow,forearmAngle,76);
      const uprightTip=extend(uprightWrist,handAngle,68);
      const knee=point({x:492+sign*17+shift*.5,y:435+action.crouch*.4},{x:uprightElbow.x,y:uprightElbow.y});
      const tip=point({x:513+sign*20,y:545},{x:uprightTip.x,y:uprightTip.y});
      segment(prefix+'front',origin,knee,{x:190,y:62},{x:202,y:325},1.06);
      segment(prefix+'paw',knee,tip,{x:174,y:48},{x:230,y:329});
      // Mirror the shoulder armour, but pronate both forearms and hands for palm-down rakes.
      segment(prefix+'arm',origin,uprightElbow,{x:146,y:96},{x:237,y:319},1.16*sign);
      segment(prefix+'claw',uprightElbow,uprightWrist,{x:111,y:82},{x:174,y:153},.52);
      segment(prefix+'hand',uprightWrist,uprightTip,{x:174,y:153},{x:236,y:330},1.12);
      opacity[prefix+'front']=opacity[prefix+'paw']=canineSkin;
      opacity[prefix+'arm']=opacity[prefix+'claw']=opacity[prefix+'hand']=uprightSkin;
      tips[prefix+'claw']=uprightTip;
    }
    for(const [prefix,sign] of [['far-',-1],['',1]]){
      const hip={x:root.x+sign*mix(13,36,reveal),y:root.y+mix(0,20,reveal)};
      const step=ease(clamp(sign===1?(reveal-.3)/.7:reveal/.65));
      const ankle={x:mix(300+sign*24,400+sign*76,step),y:545-Math.sin(step*Math.PI)*30};
      const dx=ankle.x-hip.x,dy=ankle.y-hip.y,distance=Math.max(1,Math.hypot(dx,dy));
      const along=(101*101-104*104+distance*distance)/(2*distance);
      const across=Math.sqrt(Math.max(0,101*101-along*along));
      const knee=point({x:275+sign*20+shift*.4,y:464+action.crouch*.2},
        {x:hip.x+dx/distance*along+sign*dy/distance*across,
          y:hip.y+dy/distance*along-sign*dx/distance*across});
      segment(prefix+'thigh',hip,knee,{x:191,y:65},{x:220,y:332},mix(1,1.25,reveal));
      segment(prefix+'shin',knee,ankle,{x:175,y:55},{x:229,y:332},mix(1,1.12,reveal));
    }
    for(const [name] of parts)opacity[name]=(opacity[name]??1)*(name.startsWith('far-')?.84:1);
    return {bones,opacity,root,shoulder,reveal,tips};
  }
  function render(target,sample,time,still=false){
    let refs=cache.get(target);
    if(!refs){
      refs={bones:[...target.querySelectorAll('[data-wolf-bone]')],rig:target.querySelector('.wolf-rig')};
      cache.set(target,refs);
    }
    const movement=pose(sample,time,still),reveal=sample?.werewolf??0;
    for(const bone of refs.bones){
      const name=bone.dataset.wolfBone;
      bone.setAttribute('transform',`matrix(${movement.bones[name].join(' ')})`);
      bone.setAttribute('opacity',String(movement.opacity[name]));
    }
    if(refs.rig){
      refs.rig.style.opacity='1';
      refs.rig.dataset.form=reveal===0?'wolf':reveal===1?'werewolf':'transforming';
    }
    return movement;
  }
  function draw(context,sample,geometry,time,phone=false,reduced=false){
    const toX=x=>geometry.x+x/800*geometry.width,toY=y=>geometry.y+y/600*geometry.height;
    const unit=geometry.width/800,cx=toX(400),cy=toY(310);
    const phase=sample?.phase||'idle',p=sample?.progress||0;
    context.save();
    const glow=context.createRadialGradient(cx,cy,0,cx,cy,190*unit);
    glow.addColorStop(0,`rgba(99,28,150,${sample?.werewolf ? .13 : .07})`);
    glow.addColorStop(.6,'rgba(23,171,210,.05)');glow.addColorStop(1,'rgba(20,50,100,0)');
    context.fillStyle=glow;context.fillRect(cx-200*unit,cy-200*unit,400*unit,400*unit);
    context.fillStyle='rgba(0,3,14,.55)';
    context.beginPath();context.ellipse(cx,toY(552),mix(172,105,sample?.werewolf??0)*unit,10*unit,0,0,Math.PI*2);context.fill();
    if(reduced){context.restore();return;}
    context.globalCompositeOperation='lighter';
    const transforming=phase==='transforming'||phase==='reverting';
    if(phase==='awakening'||transforming){
      const strength=phase==='awakening'?ease(p):Math.sin(p*Math.PI);
      const radius=(phase==='awakening'?100+28*p:128+80*p)*unit;
      for(let ring=0;ring<3;ring++){
        context.strokeStyle=`rgba(${ring%2?'242,95,255':'93,231,255'},${strength*(.5-ring*.1)})`;
        context.lineWidth=(ring===0?1.8:.7)*unit;
        context.beginPath();context.ellipse(cx,cy,radius+ring*13*unit,(radius+ring*13*unit)*.8,time*.00015*(ring%2?-1:1),.2+ring,5.6+ring);context.stroke();
      }
      const count=phone?25:50;
      for(let i=0;i<count;i++){
        const angle=i*2.39996+time*.00015;
        const distance=(60+(i%11)*12+strength*35)*unit;
        const x=cx+Math.cos(angle)*distance,y=cy+Math.sin(angle)*distance*.82;
        context.fillStyle=`rgba(${i%3?'107,227,255':'251,111,255'},${strength*.7})`;
        context.beginPath();context.moveTo(x,y-3*unit);context.lineTo(x+2*unit,y+3*unit);context.lineTo(x-2*unit,y+unit);context.closePath();context.fill();
      }
      if(transforming){
        const lineY=toY(85+440*(phase==='reverting'?1-p:p));
        const beam=context.createLinearGradient(toX(200),0,toX(600),0);
        beam.addColorStop(0,'rgba(74,204,255,0)');beam.addColorStop(.5,`rgba(176,243,255,${strength*.6})`);beam.addColorStop(1,'rgba(236,109,255,0)');
        context.fillStyle=beam;context.fillRect(toX(200),lineY,400*unit,1.3*unit);
      }
    }
    if(phase==='first-strike'||phase==='second-strike'){
      const second=phase==='second-strike',steps=phone?16:26;
      const alpha=clamp((1-p)/.3)*clamp(p/.12);
      const end=Math.min(p,.75),start=Math.min(end,Math.max(.09,p-.46));
      const samples=Array.from({length:steps+1},(_,index)=>
        pose({phase,progress:mix(start,end,index/steps),werewolf:1},time).tips[second?'far-claw':'claw']);
      for(let claw=0;claw<3;claw++){
        const offset=(claw-1)*15;
        const points=samples.map((point,index)=>{
          const before=samples[Math.max(0,index-1)],after=samples[Math.min(steps,index+1)];
          const dx=after.x-before.x,dy=after.y-before.y,length=Math.max(1,Math.hypot(dx,dy));
          return {x:point.x-dy/length*offset,y:point.y+dx/length*offset,nx:-dy/length,ny:dx/length};
        });
        const path=width=>{
          const sides=[[],[]];
          for(let index=0;index<=steps;index++){
            const fraction=index/steps,{x,y,nx,ny}=points[index];
            const taper=Math.sin(fraction*Math.PI)**.65*width/2;
            sides[0].push([toX(x+nx*taper),toY(y+ny*taper)]);
            sides[1].push([toX(x-nx*taper),toY(y-ny*taper)]);
          }
          context.beginPath();
          [...sides[0],...sides[1].reverse()].forEach(([x,y],index)=>index?context.lineTo(x,y):context.moveTo(x,y));
          context.closePath();
        };
        for(const [width,color] of [[28,'124,34,255'],[15,'181,44,255'],[7,'243,90,255'],[2.2,'232,255,255']]){
          context.fillStyle=`rgba(${color},${alpha*(width>15?.13:width>7?.3:.9)})`;
          path(width);context.fill();
        }
        const count=phone?6:11;
        for(let i=0;i<count;i++){
          const tip=points[Math.max(0,steps-i)];
          const x=toX(tip.x)+(Math.sin(i*7+claw)*16*unit)*p;
          const y=toY(tip.y)+(Math.cos(i*13+claw)*16*unit)*p;
          context.fillStyle=`rgba(166,220,255,${alpha*(1-i/count)})`;
          context.fillRect(x,y,1.5*unit,1.5*unit);
        }
      }
    }
    context.restore();
  }
  return {asset,avatar,markup,frame,duration,pose,render,draw};
})();
