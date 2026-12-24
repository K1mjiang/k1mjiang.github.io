(()=>{
const en=document.documentElement.lang==='en'
const say=(cn,eng)=>en?eng:cn
const sjtu=say('上海交通大学','Shanghai Jiao Tong University'),nus=say('新加坡国立大学','National University of Singapore')
const films={
 tubes:['GR00T 试管抓取与入架','Test tube handling with GR00T',24,'NVIDIA Isaac · Sim2Real','2026.10'],
 probe:['探针取点','Probing',9,sjtu,'2026.07'],
 planes:['截骨平面','Resection planes',9,sjtu,'2026.07'],
 track:['移动跟踪','Tracking',12,sjtu,'2026.07'],
 pao:['骨盆术前规划','Preoperative pelvic planning',11,sjtu,'2026.10'],
 hands:['双臂遥操作','Bimanual teleoperation',13,sjtu,'2026.05'],
 maze:['移动机器人导航','Mobile robot navigation',14,nus,'2024.01–07'],
 uav:['无人机避障','Drone obstacle avoidance',10,nus,'2024.01–07'],
 gait:['助力外骨骼步态分析','Gait analysis for exoskeleton assistance',13,say('重庆大学','Chongqing University'),'2023']
}
const techniques={
 tubes:say('仿真回放 · 我用遥操作示范训练 GR00T，让 SO-101 夹起试管、转正并放入架孔。','Simulation · I trained GR00T on teleoperated demonstrations to guide the SO-101 from pickup to placement.'),
 pao:say('混合现实 · 在骨盆模型上叠加术前规划轨迹','Mixed reality · Overlaying the planned trajectory on a pelvic model'),
 probe:say('点配准 · 用跟踪探针采集骨模型表面点','Point registration · Sampling the bone surface with a tracked probe'),
 planes:say('混合现实导航 · 在配准后的骨模型上显示截骨平面','Mixed reality · Projecting resection planes onto a registered bone model'),
 track:say('相对位姿跟踪 · 骨模型移动时同步更新截骨平面','Relative pose tracking · Keeping the planes aligned as the model moves'),
 hands:say('双手跟踪 · 用手部动作同步控制两条仿真机械臂','Hand tracking · Driving both simulated arms with coordinated hand motions'),
 maze:say('移动机器人导航 · 对照俯视画面与地图观察小车的行驶路线','Mobile navigation · Comparing the robot’s route with an overhead view of the maze'),
 uav:say('无人机避障 · 对照林地仿真和导航视图观察飞行路径','Obstacle avoidance · Following the flight path in the forest simulation and navigation view'),
 gait:say('分析腿部运动，目标是预测下一个步态阶段何时开始，让外骨骼适时助力。','We recorded leg motion to study how to predict the next gait phase and time exoskeleton assistance.')
}
const list=document.querySelector('#films'),modal=document.querySelector('#film-dialog'),player=modal.querySelector('video')
const title=k=>films[k][en?1:0]
const date=k=>films[k][3]+' · '+(films[k][3]===sjtu||k==='tubes'?say('录于 ','Recorded '):films[k][3]===nus?say('项目周期 ','Project '):'')+films[k][4]
const base='media/films/', ortho=['probe','planes','track']
const catalogue=Array.from(document.querySelectorAll('#films button[data-key]'),b=>b.dataset.key)
const ratios={tubes:'666/498',probe:'16/9',planes:'1040/540',track:'1040/540',pao:'902/486',hands:'600/464',maze:'870/604',uav:'1060/546',gait:'626/468'}
const controls=modal.querySelector('.film-controls')
let pending,preview,queue=[],current=0
function stopPreview(){
 clearTimeout(pending)
 if(!preview)return
 const v=preview
 preview=null
 v.pause()
 v.removeAttribute('src')
 v.load()
 v.remove()
}
function previewFilm(button){
 stopPreview()
 if(modal.open||navigator.connection?.saveData||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 pending=setTimeout(()=>{
   if(modal.open||document.hidden)return
   const v=preview=document.createElement('video')
   v.muted=true;v.playsInline=true;v.tabIndex=-1
   v.className='preview';v.setAttribute('aria-hidden','true')
   v.onplaying=()=>v.classList.add('ready')
   v.src=base+button.dataset.key+'.preview.mp4'
   const target=button.querySelector('.thumb')||button.closest('.movie')?.querySelector('.poster')||button
   target.append(v)
   v.play().catch(()=>{if(v===preview)stopPreview()})
 },180)
}
const story=modal.querySelector('.film-story'),chapters=modal.querySelector('.film-chapters')
// Returning from a demo should restore the film list with the player closed.
story.addEventListener('click',e=>{
 if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)modal.close()
})
for(const key of ortho){
 const b=document.createElement('button')
 b.textContent=title(key);b.type='button'
 b.onclick=()=>play(current,key)
 chapters.append(b)
}
function play(index,override){
 current=(index+queue.length)%queue.length
 const key=override||queue[current]
 stopPreview()
 player.pause()
 const cover=document.querySelector('#films [data-key="'+key+'"] .thumb img')
 player.poster=cover?.src||base+key+'.webp'
 player.src=base+key+'.mp4'
 player.style.aspectRatio=ratios[key]
 controls.hidden=queue.length<2
 document.getElementById('title').textContent=(ortho.includes(key)?'OrthoReg · ':'')+title(key)
 modal.querySelector('p').textContent=date(key)
 modal.querySelector('.film-tech').textContent=techniques[key]
 player.setAttribute('aria-label',title(key))
 controls.querySelector('span').textContent=(current+1)+' / '+queue.length
 chapters.hidden=!(list&&ortho.includes(key))
 ;[...chapters.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(ortho[i]===key)))
 // Use the row's link for every chapter, including all three OrthoReg clips.
 const action=list?.querySelector('[data-key="'+queue[current]+'"] + .demo-link')
 story.hidden=!action
 if(action){
  story.href=action.href
  story.replaceChildren(...Array.from(action.children,node=>node.cloneNode(true)))
 }else{
  story.removeAttribute('href')
  story.replaceChildren()
 }
 if(!modal.open)modal.showModal()
 player.play().catch(()=>{})
}
function step(dir){if(queue.length>1)play(current+dir)}
for(const b of document.querySelectorAll('button[data-key]')){
 b.setAttribute('aria-haspopup','dialog')
 if(b.querySelector('img')||b.closest('.movie')){
  b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')previewFilm(b)})
  b.addEventListener('pointerleave',stopPreview)
 }
 b.addEventListener('click',()=>{
  const k=b.dataset.key
  queue=list?catalogue:ortho.includes(k)?ortho:[k]
  play(queue.indexOf(k))
 })
}
for(const arrow of controls.querySelectorAll('button'))arrow.onclick=()=>step(Number(arrow.dataset.dir))
modal.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.target===player)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault()
  step(e.key==='ArrowRight'?1:-1)
 }
})
let start
player.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true})
player.addEventListener('touchend',e=>{
 if(!start)return
 const end=e.changedTouches[0],dx=start.clientX-end.clientX
 if(start.clientY<player.getBoundingClientRect().bottom-48&&Math.abs(dx)>55&&Math.abs(dx)>Math.abs(start.clientY-end.clientY)*1.5)step(Math.sign(dx))
 start=null
},{passive:true})
modal.querySelector('.close').onclick=()=>modal.close()
modal.onclose=()=>{queue=[];player.pause();player.removeAttribute('src');player.removeAttribute('poster');player.load()}
modal.onclick=e=>{if(e.target!==modal)return;const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreview()})
})()
