(()=>{
 const panel=document.querySelector('#stride')
 const $=s=>panel.querySelector(s),t=(c,e)=>document.documentElement.lang==='en'?e:c
 const walk=$('#walker'),chart=$('#flexion'),cycle=$('#cycle'),shift=$('#shift')
 const pi=Math.PI,radians=pi/180,turn=x=>x-Math.floor(x),lerp=(a,b,x)=>a+(b-a)*x
 const norm=(x,min,max)=>Math.max(0,Math.min(1,(x-min)/(max-min)))
 const smooth=x=>x*x*(3-2*x)
 const floor=271,limb=98,period=1200,takeoff=.60,horizon=180/period
 // Fixed stance velocity. During swing the heel lifts, then passes the opposite ankle.
 // Solve the two equal-length segments from the hip and ankle, keeping the knee forward.
 function leg(time){
  const p=turn(time),s=norm(p,takeoff,1),heel=norm(p,.475,.6)
  const hip=[141,65.6+3.6*Math.cos(4*pi*(p-.077))]
  const x=p<takeoff?54-p*205:-69+123*smooth(s)-13*Math.sin(2*pi*s)
  const pitch=(-10*(1-smooth(norm(p,0,.09)))+35*smooth(heel)*(1-smooth(norm(s,.08,.69)))-10*smooth(norm(s,.65,1)))*radians
  const y=floor-14*Math.cos(pitch)-Math.max(35*Math.sin(pitch),-13*Math.sin(pitch))-18*Math.sin(pi*s)**2-5*Math.sin(pi*norm(s,.65,1))
  const dy=y-hip[1],d=Math.hypot(x,dy),bend=Math.acos(Math.min(1,d/(2*limb))),h=limb*Math.sin(bend)/d
  return {hip,knee:[hip[0]+x/2+dy*h,hip[1]+dy/2-x*h],ankle:[hip[0]+x,y],pitch,angle:bend*2/radians}
 }
 const pt=a=>a.map(x=>x.toFixed(2)).join(' ')
 const dot=(p,r,extra='')=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'" '+extra+'/>'
 function skeleton({hip:H,knee:K,ankle:A,pitch},front){
  const angle=([x,y],[u,v])=>Math.atan2(v-y,u-x)/radians-90
  const bone=(p,q,calf)=>'<g transform="translate('+pt(p)+') rotate('+angle(p,q)+')">'+
   '<path fill="currentColor" fill-opacity=".12" d="'+(calf?'M-11 0Q-21 14-12 45L-6 97H6L11 35Q15 12 11 0Z':'M-16 -1Q-21 21-12 64L-9 98H9Q16 58 17 29T16 -1Z')+'"/>'+
   (front?'<path d="M0 1V98" stroke-width="8"/><path d="M-1 12V84" stroke="var(--sheet)" stroke-opacity=".7" stroke-width="2"/><path d="M-11 23H12V33H-11Z M-9 63H10V73H-9Z" fill="var(--sheet)" stroke-width="2"/>':'<path d="M0 0V98" stroke-dasharray="3 4"/>')+'</g>'
  return '<g stroke="currentColor" color="var(--'+(front?'blue':'muted')+')" opacity="'+(front?1:.54)+'" fill="var(--sheet)" stroke-width="1.5">'+bone(H,K,false)+bone(K,A,true)+
    '<g transform="translate('+pt(A)+') rotate('+(pitch/radians)+')"><path d="M-9-6Q-15 1-13 14H35Q40 5 24 4L7-5Z"/><path d="M-12 10H34" stroke-width="2"/></g>'+
    [H,K,A].map((p,i)=>dot(p,[11,10,6][i])+dot(p,i===2?2:4,'fill="currentColor"')).join('')+'</g>'
 }
 const x=p=>34+338*p,y=a=>166-1.85*a
 function series(begin,end,offset=0){
  const n=Math.ceil((end-begin)*240)
  return Array.from({length:n+1},(_,i)=>{let u=lerp(begin,end,i/(n||1));return (i?'L':'M')+pt([x(u-offset),y(leg(u).angle)])}).join('')
 }
 chart.innerHTML='<g color="var(--muted)" fill="currentColor" font-size="13">'+[0,20,40,60,80].map(a=>'<path d="M34 '+y(a)+'H372" stroke="var(--line)"/><text x="24" text-anchor="end" y="'+(y(a)+4)+'">'+a+'°</text>').join('')+
 [0,.2,.4,.6,.8,1].map(u=>'<text x="'+x(u)+'" y="189" text-anchor="middle">'+Math.round(u*100)+'%</text>').join('')+
 '<text x="'+x(.60)+'" y="13" text-anchor="middle">'+t('右脚离地','Toe-off')+'</text></g><path d="M'+x(.6)+' 18V166" stroke="var(--muted)" stroke-dasharray="2 4"/>'+
 '<path d="'+series(0,1)+'" fill="none" stroke="var(--blue)" stroke-opacity=".18" stroke-width="2.5"/><g id="active"></g>'
 let p=takeoff-horizon,playing=false,visible=false,frame=0,last=0
 function draw(){
  let offset=Number(shift.value),center=takeoff+offset/period,a=leg(p),b=leg(p+.5)
  const force=Math.max(0,1-Math.abs(p-center)/.075),start=center-.075
  const [kx,ky]=a.knee
  const arrow=force>0?'<g stroke="var(--orange)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate('+(kx+20)+' '+(ky+7)+')"><path d="M0 8 Q22 1 25 '+(-10-27*force)+'l-9 8m9-8 6 10"/>'+dot([0,8],3,'fill="var(--orange)"')+'</g>':''
  const marks=Array.from({length:9},(_,i)=>'M'+(i*40-(p*205%40))+' 272l-4 5').join('')
  walk.innerHTML='<path d="M14 271H286'+marks+'" stroke="var(--muted)" opacity=".55"/><path d="M141 25 V270" stroke="var(--line)" stroke-dasharray="3 6"/>'+
   skeleton(b,false)+'<g transform="translate('+pt(a.hip)+')" fill="var(--sheet)" stroke="var(--blue)" stroke-width="1.6"><path d="M-22 -61 Q-17 -42 -24 -17 Q-36 22 3 22 Q19 17 24-13 L31 -61" fill-opacity=".8"/><path d="M-24 -27L25 -22L24 -10L-25 -15Z" fill="var(--blue)" fill-opacity=".16"/><path d="M-20 -15L0 0L17 -10" fill="none" stroke-width="5"/></g>'+
   skeleton(a,true)+arrow+'<path d="M207 34h36l-7-6m7 6-7 6" fill="none" stroke="var(--muted)" stroke-width="1.5"/>'
  const forecast=series(p,Math.min(1,p+horizon))+(p+horizon>1?series(1,p+horizon,1):'')
  $('#active').innerHTML='<rect x="'+x(start)+'" y="18" width="'+(338*.15)+'" height="148" fill="var(--orange)" opacity=".16"/><path d="M'+x(center)+' 18V166" stroke="var(--orange)"/>'+
   '<g stroke="var(--blue)" stroke-width="3" stroke-linejoin="round" fill="none"><path d="'+series(0,p)+'"/><path d="'+forecast+'" stroke-dasharray="5 4"/><path d="M'+x(p)+' 18V166" stroke-width="1"/>'+dot([x(turn(p+horizon+1e-10)),y(leg(p+horizon).angle)],2.8,'fill="var(--blue)" stroke-width="1"')+dot([x(p),y(a.angle)],4,'fill="var(--sheet)"')+'</g>'
  $('#phase').textContent=Math.abs(p-takeoff)<.005?t('右脚离地','Toe-off'):p<.1||p===1?t('着地承重','Loading'):p<.4?t('单腿支撑','Single support'):p<.6?t('蹬地','Push-off'):p<.8?t('摆动前期','Early swing'):t('摆动后期','Late swing')
  $('#degrees').textContent=a.angle.toFixed(1)+'°'
  cycle.value=p*100
  $('output[for=cycle]').textContent=(p*100).toFixed(1)+'%'
  $('output[for=shift]').textContent=(offset>0?'+':'')+offset+' ms'
  $('#when').textContent=(offset?t('助力峰值在离地'+(offset<0?'前':'后')+Math.abs(offset)+' 毫秒','Peak assist '+Math.abs(offset)+' ms '+(offset<0?'before':'after')+' toe-off'):t('助力峰值与离地时刻对齐','Peak assist at toe-off'))
  for(const btn of panel.querySelectorAll('[data-ms]'))btn.setAttribute('aria-pressed',Number(btn.dataset.ms)===offset)
 }
 function tick(now){
  if(last)p=turn(p+Math.min(now-last,70)/3000)
  last=now;draw();frame=requestAnimationFrame(tick)
 }
 function play(on){
  cancelAnimationFrame(frame);playing=on;last=0
  $('.run').textContent=playing?t('暂停','Pause')+' Ⅱ':t('播放','Play')+' ▷'
  if(on&&visible&&!document.querySelector('dialog[open]'))frame=requestAnimationFrame(tick)
 }
 cycle.oninput=()=>{play(false);p=Number(cycle.value)/100;draw()}
 shift.oninput=()=>{play(false);p=takeoff+Number(shift.value)/period;draw()}
 for(const b of panel.querySelectorAll('[data-ms]'))b.onclick=()=>{shift.value=b.dataset.ms;shift.oninput()}
 $('.run').onclick=()=>play(!playing)
 $('.zero').onclick=()=>{play(false);shift.value=0;p=takeoff-horizon;draw()}
 const monitor=new MutationObserver(()=>play(playing))
 document.querySelectorAll('dialog').forEach(d=>monitor.observe(d,{attributeFilter:['open']}))
 new IntersectionObserver(([item])=>{visible=item.isIntersecting;play(playing)}).observe(panel)
 play(!matchMedia('(prefers-reduced-motion: reduce)').matches)
 draw()
})()
