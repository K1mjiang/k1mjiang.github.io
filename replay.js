// One file contains both camera crops from the same source frames.
// View changes only alter the visible rectangle, preserving the exact playback time.
(()=>{
 const panel=document.querySelector('#replay')
 const $=s=>panel.querySelector(s),all=s=>panel.querySelectorAll(s)
 const t=(cn,en)=>document.documentElement.lang==='en'?en:cn
 const stage=$('.camera-pair'),video=$('video'),toggle=$('.replay-run'),bar=$('#replay-time')
 const markers=all('[data-cue]')
 const clock=n=>'0:'+String(Math.floor(n+.0001)).padStart(2,'0')
 let active='sim',cueing=false
 function update(){
  const time=video.currentTime,end=active==='sim'?24:8
  if(!cueing)bar.value=time
  $('#replay-clock').textContent=clock(time)+' / '+clock(end)
  bar.setAttribute('aria-valuetext',clock(time))
  markers.forEach((b,i)=>b.setAttribute('aria-pressed',time>=Number(b.dataset.cue)&&time<Number(markers[i+1]?.dataset.cue||end+1)))
  toggle.textContent=video.ended?t('重播 ↺','Replay ↺'):video.paused?t('播放 ▷','Play ▷'):t('暂停 Ⅱ','Pause Ⅱ')
 }
 function play(){
  video.play().catch(error=>{
   if(error.name==='AbortError')return
   video.controls=true
   angle('both')
   update()
  })
 }
 function angle(value){
  stage.dataset.angle=value
  for(const b of all('button[data-angle]'))b.setAttribute('aria-pressed',b.dataset.angle===value)
  const source=active==='sim'?t('仿真','Simulation'):t('真机测试','Hardware test')
  const view={both:t('左侧正面，右侧腕部','Front left, wrist right'),front:t('正面相机','Front view'),wrist:t('腕部相机','Wrist view')}
  video.setAttribute('aria-label',source+' · '+view[value])
 }
 for(const b of all('button[data-angle]'))b.onclick=()=>angle(b.dataset.angle)
 for(const b of all('[data-feed]'))b.onclick=()=>{
  if(b.dataset.feed===active)return
  active=b.dataset.feed
  const base='media/films/tubes-'+active
  video.pause()
  video.poster=base+'.webp';video.src=base+'.mp4'
  $('.replay-file').href=base+'.mp4'
  bar.max=active==='sim'?24:8
  for(const choice of all('[data-feed]'))choice.setAttribute('aria-pressed',choice===b)
  for(const notes of all('[data-notes]'))notes.hidden=notes.dataset.notes!==active
  angle(stage.dataset.angle);update();play()
 }
 function start(){if(video.paused)play();else video.pause()}
 toggle.onclick=video.onclick=start
 for(const b of markers)b.onclick=()=>{
  video.currentTime=Number(b.dataset.cue);play();update()
 }
 bar.oninput=()=>{cueing=true;video.pause();video.currentTime=Number(bar.value);update();cueing=false}
 for(const evt of ['play','pause','ended','timeupdate','seeked','loadedmetadata'])video.addEventListener(evt,update)
 video.controls=false
 $('.replay-transport').hidden=false
 document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()})
 const observer=new MutationObserver(()=>{if(document.querySelector('dialog[open]'))video.pause()})
 document.querySelectorAll('dialog').forEach(d=>observer.observe(d,{attributeFilter:['open']}))
 update()
})()
