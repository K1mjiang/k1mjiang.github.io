(()=>{
const en=document.documentElement.lang==='en'
const say=(cn,eng)=>en?eng:cn
const sjtu=say('上海交通大学','Shanghai Jiao Tong University'),nus=say('新加坡国立大学','National University of Singapore')
const films={
 probe:['探针取点','Probing',9,sjtu,'2026.07'],
 planes:['截骨平面','Resection planes',9,sjtu,'2026.07'],
 track:['移动跟踪','Tracking',12,sjtu,'2026.07'],
 pao:['骨盆术前规划','Preoperative pelvic planning',11,sjtu,'2026.10'],
 hands:['双臂遥操作','Bimanual teleoperation',13,sjtu,'2026.05'],
 maze:['移动机器人导航','Mobile robot navigation',14,nus,'2024.01–07'],
 uav:['无人机避障','Drone obstacle avoidance',10,nus,'2024.01–07'],
 gait:['外骨骼步态采集','Exoskeleton gait recording',13,say('重庆大学','Chongqing University'),'2023']
}
const list=document.querySelector('#films'),modal=document.querySelector('#film-dialog'),player=modal.querySelector('video')
const title=k=>films[k][en?1:0]
const date=k=>films[k][3]+' · '+(films[k][3]===sjtu?say('录于 ','Recorded '):films[k][3]===nus?say('项目周期 ','Project '):'')+films[k][4]
const base='media/films/', ortho=['probe','planes','track']
const catalogue=Array.from(document.querySelectorAll('#films button[data-key]'),b=>b.dataset.key)
const ratios={probe:'16/9',planes:'1040/540',track:'1040/540',pao:'902/486',hands:'600/464',maze:'870/604',uav:'1060/546',gait:'626/468'}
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
 player.poster=base+key+'.webp'
 player.src=base+key+'.mp4'
 player.style.aspectRatio=ratios[key]
 controls.hidden=queue.length<2
 document.getElementById('title').textContent=(ortho.includes(key)?'OrthoReg · ':'')+title(key)
 modal.querySelector('p').textContent=date(key)
 controls.querySelector('span').textContent=(current+1)+' / '+queue.length
 chapters.hidden=!(list&&ortho.includes(key))
 ;[...chapters.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(ortho[i]===key)))
 const project=key==='gait'?'gait':ortho.includes(key)?'orthoreg':''
 story.hidden=!list||!project
 if(!story.hidden){
  story.href=project+(en?'':'-zh')+'.html'
  story.textContent=say('项目详情 →','Read project →')
 }else story.removeAttribute('href')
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
