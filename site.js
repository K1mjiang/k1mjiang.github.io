(()=>{
 const en=document.documentElement.lang==='en'
 const header=document.querySelector('body>header')
 const readingTop=()=>header.offsetHeight
 function align(){document.documentElement.style.setProperty('--reading-top',readingTop()+'px')}
 align()
 new ResizeObserver(align).observe(header)
 window.addEventListener('load',()=>requestAnimationFrame(()=>document.documentElement.classList.add('ready')))
 const params=new URLSearchParams(location.search)
 const toggle=document.querySelector('.lang')
 const fromJob=params.get('from')==='history'
 if(params.get('from')==='top'){
   for(const back of document.querySelectorAll('a.back')){
     back.hash='top'
     back.textContent=en?'← Back to home':'← 返回首页'
   }
   toggle.search='?from=top'
 }
 if(params.get('from')==='projects'){
   for(const back of document.querySelectorAll('a.back')){
     back.hash='work'
     back.textContent=en?'← Back to projects':'← 返回项目选录'
   }
   toggle.search='?from=projects'
 }
 if(fromJob){
   for(const back of document.querySelectorAll('a.back')){
     if(!back.hash.startsWith('#job-'))back.hash='job-'+back.hash.slice(1)
     back.textContent=en?'← Back to experience':'← 返回工作经历'
   }
   toggle.search='?from=history'
 }

 // Map the current reading position to the corresponding block in the other language.
 const blocks=()=>[...document.querySelectorAll('main>section,main>article,.featured,.job,.project,.mainproject,.pr,.school,#films button,.pose,.registration,.essay>.skills>dt,.essay>h3')]
 toggle.addEventListener('click',()=>{
   const all=blocks()
   const chosen=all.filter(el=>el.getBoundingClientRect().top<=readingTop()+5).pop()
   toggle.hash=''
   if(scrollY<8||!chosen)return
   const end=scrollY+innerHeight>=document.documentElement.scrollHeight-3
   const offset=chosen.getBoundingClientRect().top-readingTop()
   const ratio=Math.round(-offset/Math.max(1,chosen.offsetHeight)*10000)
   toggle.hash=end?'end':'read-'+all.indexOf(chosen)+'-'+ratio
 })
 const match=location.hash.match(/^#read-(\d+)-(-?\d+)$/)
 if(match||location.hash==='#end'){
   const block=match?blocks()[Number(match[1])]:document.querySelector('footer')
   if(block)window.addEventListener('load',()=>requestAnimationFrame(()=>{
     const top=block.getBoundingClientRect().top+scrollY-readingTop()+(match?Number(match[2])*block.offsetHeight/10000:0)
     scrollTo({top,behavior:'instant'})
     history.replaceState(null,'',location.pathname+location.search+(block.id?'#'+block.id:''))
   }),{once:true})
 }

 // Re-apply the requested fragment after local fonts and media have settled.
 else if(location.hash&&performance.getEntriesByType('navigation')[0]?.type!=='back_forward'){
   const target=document.getElementById(location.hash.slice(1))||document.getElementById('job-'+location.hash.slice(1))
   if(target)window.addEventListener('load',()=>requestAnimationFrame(()=>{
     target.scrollIntoView({behavior:'instant'})
   }),{once:true})
 }
 for(const button of document.querySelectorAll('[data-study]')){
   const dialog=document.getElementById(button.getAttribute('aria-controls'))
   const choices=[...dialog.querySelectorAll('.study-choices button')]
   const views=[...dialog.querySelectorAll('.study-view figure')]
   let active=0, start
   const select=(i,focus=false)=>{
     active=(i+views.length)%views.length
     views.forEach((v,j)=>v.hidden=j!==active)
     const img=views[active].querySelector('img[data-full]')
     if(img&&img.getAttribute('src')!==img.dataset.full){img.loading='eager';img.src=img.dataset.full}
     choices.forEach((c,j)=>c.setAttribute('aria-pressed',String(j===active)))
     if(focus)choices[active]?.focus({preventScroll:true})
   }
   choices.forEach((c,i)=>c.onclick=()=>select(i))
   if(choices.length>1){
     dialog.addEventListener('keydown',e=>{
       if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
         e.preventDefault()
         select(active+(e.key==='ArrowRight'?1:-1),true)
       }
     })
     const area=dialog.querySelector('.study-view')
     area.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true})
     area.addEventListener('touchend',e=>{
       if(!start)return
       const end=e.changedTouches[0],dx=start.clientX-end.clientX
       if(Math.abs(dx)>46&&Math.abs(dx)>1.6*Math.abs(start.clientY-end.clientY))select(active+Math.sign(dx))
       start=null
     },{passive:true})
   }
   button.onclick=()=>{select(0);dialog.showModal();dialog.scrollTop=0}
   dialog.onclick=e=>{
     if(e.target!==dialog)return
     const r=dialog.getBoundingClientRect()
     if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
   }
 }
 const label=document.querySelector('#pr-count')
 if(!label)return
 const cacheKey='K1mjiang/IsaacLab/merged'
 let updated=0
 function show(count){
   for(const counter of document.querySelectorAll('.merged-count'))counter.textContent=en?count+' merged PRs':'已合并 '+count+' 个 PR'
 }
 const minimum=document.querySelectorAll('.pr-pair .pr').length
 try{
   const cached=JSON.parse(localStorage.getItem(cacheKey))
   if(cached&&Number.isInteger(cached.count)&&cached.count>=minimum){
     show(cached.count)
     updated=cached.time
   }
 }catch{}
 async function refresh(){
   if(document.hidden||Date.now()-updated<86400000||navigator.onLine===false)return
   const url='https://api.github.com/search/issues?q=repo%3Aisaac-sim%2FIsaacLab%20author%3AK1mjiang%20is%3Apr%20is%3Amerged&per_page=1'
   updated=Date.now()
   try{
     const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
     if(!response.ok)return
     const {total_count:count,incomplete_results}=await response.json()
     if(incomplete_results||!Number.isInteger(count)||count<minimum)return
     show(count)
     localStorage.setItem(cacheKey,JSON.stringify({count,time:updated}))
   }catch{} // Static verified count or last successful result remains available.
 }
 refresh()
 document.addEventListener('visibilitychange',refresh)
 setInterval(refresh,3600000)
})()
