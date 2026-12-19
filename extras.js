(()=>{
 const en=document.documentElement.lang==='en',t=(cn,eng)=>en?eng:cn
 const help=document.getElementById('keys'),enabled=document.getElementById('single-keys')
 const setting='kaimeng.shortcuts'
 try{enabled.checked=localStorage.getItem(setting)!=='off'}catch{}
 enabled.onchange=()=>{try{localStorage.setItem(setting,enabled.checked?'on':'off')}catch{}}
 document.querySelector('.key-help').onclick=()=>help.showModal()
 help.onclick=e=>{
  if(e.target!==help)return
  const r=help.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)help.close()
 }
 const lab=document.querySelector('#kin-lab')
 let loading
 async function openLab(){
  if(help.open)help.close()
  if(!window.launchKinematics){
   loading??=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.onload=resolve;script.onerror=reject;script.src=lab.dataset.src;document.head.append(script)
   })
   try{await loading}catch{loading=null;alert(t('加载失败，请重试。','Could not load the lab. Please retry.'));return}
  }
  if(!document.querySelector('dialog[open]'))window.launchKinematics()
 }
 document.querySelector('#try-kin').onclick=openLab
 const questions=document.querySelector('.questions')
 if(questions){
  new IntersectionObserver(([entry],observer)=>{
   if(entry.isIntersecting){questions.classList.add('moving');observer.disconnect()}
  },{threshold:.2}).observe(questions)
  for(const [href,selector] of [['#maze','#maze'],['#job-linear','#job-linear [data-study]']]){
   const ref=document.querySelector('#path a[href="'+href+'"]'),target=document.querySelector(selector)
   if(ref&&target){
    ref.setAttribute('aria-haspopup','dialog')
    ref.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();target.click()}}
   }
  }
 }
 document.addEventListener('keydown',e=>{
  if(!enabled.checked||e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.isContentEditable||e.target.closest('input,select,textarea,video')||document.querySelector('dialog[open]'))return
  if(e.key==='?'){e.preventDefault();help.showModal();return}
  if(e.shiftKey)return
  if(e.key.toLowerCase()==='k'){e.preventDefault();openLab();return}
  if(e.key.toLowerCase()==='g'){e.preventDefault();window.open('https://github.com/K1mjiang','_blank','noopener,noreferrer')}
 })
 const demo=document.querySelector('[data-lab="offset"]')
 if(!demo)return
 const lo=demo.querySelector('#low'),hi=demo.querySelector('#high'),plot=demo.querySelector('.histogram')
 const article=demo.closest('.pr'),diagram=article.querySelector('svg.pr-chart')
 const marks=diagram.querySelector('.offset-points'),templates=[marks.children[0],marks.children[1]]
 function rangeChart(a,b){
  const count=b-a+1
  const unit=article.querySelector('.pr-stat span')
  if(en)unit.textContent=count===1?'possible offset':'possible offsets'
  article.querySelector('.pr-stat strong').textContent='1 → '+count
  diagram.querySelector('.offset-count text').textContent=count
  diagram.querySelector('.offset-lines').style.display=count===1?'none':''
  marks.replaceChildren()
  for(let i=0;i<count;i++){
   const mark=templates[i===0?0:1].cloneNode(true)
   const x=count===1?270:102+336*i/(count-1)
   mark.setAttribute('transform','translate('+x+' 0)')
   const label=mark.querySelector('text')
   label.textContent=a+i
   if(count>12)label.setAttribute('font-size','16')
   marks.append(mark)
  }
  const text=count===1?t('上下限都为 '+a+'，修改前后都只能取到这一个值。','Both bounds equal '+a+', so the result stays the same.'):
    t('配置范围为 ['+a+', '+b+'] 时，原代码只会取到 '+a+'。修复后，'+a+' 到 '+b+' 的每个整数都能被抽到。',
      'With the range set to ['+a+', '+b+'], the sampler always chose '+a+'. It can now select any integer from '+a+' through '+b+'.')
  article.querySelector(':scope > p').textContent=text
  diagram.setAttribute('aria-label',text)
 }
 const N=128
 function sample(e){
  const bound=(v,def)=>Math.max(0,Math.min(15,Math.round(Number.isFinite(v)?v:def)))
  let a=bound(lo.valueAsNumber,2),b=bound(hi.valueAsNumber,9)
  if(a>b){if(e?.target===lo)b=a;else a=b}
  lo.value=a;hi.value=b
  rangeChart(a,b)
  const values=new Array(b-a+1).fill(0)
  for(let j=0;j<N;j++)values[Math.floor(Math.random()*values.length)]++
  const max=Math.max(...values)
  plot.replaceChildren()
  values.forEach((count,i)=>{
    const col=document.createElement('span'),bar=document.createElement('i')
    col.title=(a+i)+' · '+count+'/'+N
    bar.style.height=(42*count/max)+'px'
    col.append(bar,String(a+i));plot.append(col)
  })
  const summary=demo.querySelector('output')
  const unique=values.filter(v=>v>0).length
  summary.textContent=t('模拟 '+N+' 次 · 原版仅取 '+a+'，新版覆盖 '+unique+'/'+values.length+' 个偏移量',N+' simulated draws · Before: only '+a+' · After: '+unique+'/'+values.length+' offsets')
  summary.setAttribute('aria-label',summary.textContent+' · '+values.map((n,i)=>(a+i)+' × '+n).join(', '))
 }
 lo.addEventListener('change',sample);hi.addEventListener('change',sample)
 demo.querySelector('#resample').onclick=sample
 sample()
 const group=document.querySelector('[data-lab="actions"]'),buttons=group.querySelectorAll('.flow-switch button')
 function flow(after){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===+after)))
  const root=group.querySelector('.flow')
  root.classList.toggle('local',after)
  root.replaceChildren()
  for(const d of (after?['GPU',t('动作批次','Batch'),'GPU']:['GPU','CPU','GPU'])){
   const span=document.createElement('span');span.textContent=d;root.append(span)
  }
  group.querySelector('output').textContent=after?t('直接在 GPU 组装 · 0.310 ms / 步','Batch on GPU · 0.310 ms per step'):t('经 CPU 中转 · 0.491 ms / 步','Round trip via CPU · 0.491 ms per step')
 }
 buttons.forEach((b,i)=>b.onclick=()=>flow(i===1))
 flow(true)
})()

// Contact actions work independently of the site's keyboard shortcuts.
;(()=>{
 const en=document.documentElement.lang==='en'
 for(const link of document.querySelectorAll('.contact a[href^="mailto:"]')){
  const address=link.getAttribute('href').slice(7)
  const box=document.createElement('span'),b=document.createElement('button'),status=document.createElement('span')
  box.className='address'
  link.before(box);box.append(link,b,status)
  b.type='button'
  b.title=en?'Copy email address':'复制邮箱地址'
  b.setAttribute('aria-label',b.title)
  b.innerHTML='<svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.45" fill="none" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="1.4"/><path d="M13 5V2H2v11h3"/></svg>'
  status.setAttribute('role','status');status.setAttribute('aria-live','polite')
  let timer
  b.onclick=async()=>{
   clearTimeout(timer)
   try{
    await navigator.clipboard.writeText(address)
    status.textContent=en?'Copied':'已复制'
   }catch{
    const field=document.createElement('input')
    field.readOnly=true;field.value=address
    field.setAttribute('aria-label',en?'Email address':'邮箱地址')
    status.replaceChildren(field);field.select()
    let done=false
    try{done=document.execCommand('copy')}catch{}
    if(done){status.textContent=en?'Copied':'已复制';b.focus({preventScroll:true})}
    else {field.focus();field.select();field.onblur=()=>status.replaceChildren();return}
   }
   timer=setTimeout(()=>status.replaceChildren(),1800)
  }
 }
 if(!document.querySelector('main>.opening'))return
 const links=[...document.querySelectorAll('body>header nav a')]
 const sections=links.map(a=>document.querySelector(a.hash))
 const head=document.querySelector('body>header')
 let queued=false,selected=-2
 const tick=()=>{
  queued=false
  const cut=head.getBoundingClientRect().bottom+Math.min(innerHeight*.18,116)
  let current=-1
  sections.forEach((s,i)=>{if(s&&s.getBoundingClientRect().top<=cut)current=i})
  if(scrollY+innerHeight>=document.documentElement.scrollHeight-3)current=sections.length-1
  if(current===selected)return
  selected=current
  links.forEach((a,i)=>{if(i===current)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})
 }
 const queue=()=>{if(!queued){queued=true;requestAnimationFrame(tick)}}
 window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue)
 new ResizeObserver(queue).observe(document.querySelector('main'))
 tick()
})()
