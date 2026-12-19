// Resolve the palette before the browser paints the page.
(()=>{
 const root=document.documentElement
 const key='kaimeng.theme'
 const read=()=>{try{return localStorage.getItem(key)}catch{return null}}
 const initial=new URLSearchParams(location.search).get('theme')
 const manual=initial==='dark'||initial==='light'
 let mode=manual?initial:read()==='dark'?'dark':'light'
 root.dataset.theme=mode
 document.addEventListener('DOMContentLoaded',()=>{
   const button=document.querySelector('#theme-toggle')
   const figure=document.querySelector('#opensource figcaption a')
   const en=root.lang==='en'
   const meta=document.querySelector('meta[name="theme-color"]')
   let carry=manual||location.protocol==='file:'
   const links=[...document.querySelectorAll('a[href]')].filter(a=>/^[\w-]+\.html(?:[?#]|$)/.test(a.getAttribute('href')))
   function apply(next){
     mode=next
     const dark=next==='dark'
     root.dataset.theme=mode
     meta.content=getComputedStyle(root).getPropertyValue('--sheet').trim()
     const action=dark?(en?'Switch to light mode':'切换到浅色模式'):(en?'Switch to dark mode':'切换到深色模式')
     button.setAttribute('aria-label',action)
     button.title=action
     if(figure)figure.href=dark?figure.dataset.dark:figure.dataset.light
     if(carry)for(const link of links){
       const dest=new URL(link.href)
       dest.searchParams.set('theme',mode)
       link.href=dest.href
     }
   }
   apply(mode)
   button.addEventListener('click',()=>{
     const next=mode==='dark'?'light':'dark'
     try{localStorage.setItem(key,next)}catch{carry=true}
     apply(next)
     if(carry){
       const here=new URL(location.href)
       here.searchParams.set('theme',mode)
       try{history.replaceState(history.state,'',here)}catch{}
     }
   })
   window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue==='dark'?'dark':'light')})
   window.addEventListener('pageshow',e=>{
     if(e.persisted&&read())apply(read()==='dark'?'dark':'light')
   })
 })
})()
