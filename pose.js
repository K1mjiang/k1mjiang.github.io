// Illustrative geometry, in millimetres. Local origin at the grasper pivot.
// Every image is projected from the same rigid transform; no video or camera access.
(()=>{
 const panel=document.querySelector('#pose')
 if(!panel)return
 const fields=[...panel.querySelectorAll('input[type=range]')]
 const overlay=panel.querySelector('#pose-overlay'),axes=panel.querySelector('#pose-axes')
 const rad=Math.PI/180
 const add=(a,b,s=1)=>a.map((v,i)=>v+s*b[i])
 const sub=(a,b)=>add(a,b,-1)
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const unit=a=>{const m=Math.hypot(...a)||1;return a.map(v=>v/m)}
 const cross=([x,y,z],[i,j,k])=>[y*k-z*j,z*i-x*k,x*j-y*i]
 function orientation(roll,pitch,yaw){
  const [a,b,c]=[roll,pitch,yaw].map(n=>n*rad)
  const [cr,cp,cy]=[a,b,c].map(Math.cos),[sr,sp,sy]=[a,b,c].map(Math.sin)
  // Intrinsic ZYX; columns are the rotated local basis axes.
  return [[cy*cp,sy*cp,-sp],[cy*sp*sr-sy*cr,sy*sp*sr+cy*cr,cp*sr],
          [cy*sp*cr+sy*sr,sy*sp*cr-cy*sr,cp*cr]]
 }
 const mesh=[],points=[]
 const vertex=p=>{points.push(p);return points.length-1}
 const triangle=(a,b,c,m)=>{
  const n=unit(cross(sub(points[b],points[a]),sub(points[c],points[a])))
  mesh.push({a,b,c,n,m})
 }
 const quad=(a,b,c,d,m)=>{triangle(a,b,c,m);triangle(a,c,d,m)}
 const steel=[153,176,205],brushed=[117,144,180],darkSteel=[48,69,98],navy=[27,58,108],rim=[192,207,219]
 // Revolved profiles form the shaft, bearings and machined collars.
 function turn(profile,mat,axle=false){
  let previous
  const count=56
  for(const [x,r] of profile){
   const ring=Array.from({length:count},(_,i)=>{
    const a=i*2*Math.PI/count,y=r*Math.cos(a),z=r*Math.sin(a)
    return vertex(axle?[y,z,x]:[x,y,z])
   })
   if(previous)for(let i=0;i<count;i++){
    const j=(i+1)%count
    quad(previous[i],previous[j],ring[j],ring[i],mat)
   }
   previous=ring
  }
 }
 turn([[-64,0],[-64,5],[-63.3,5.8],[-28,5.8],[-27,5],[-27,0]],brushed)
 turn([[-62,5.75],[-61.6,6.1],[-60,6.1],[-59.7,5.75]],rim)
 turn([[-39,5.7],[-38.4,6.3],[-32,6.3],[-31.4,5.7]],navy)
 for(const x of [-37,-35,-33])turn([[x-.28,6.25],[x,6.5],[x+.28,6.25]],steel)
 turn([[-30,5.7],[-29,7],[-17,7],[-16,5.6]],steel)
 for(const x of [-28,-19])turn([[x,6.9],[x+.3,7.12],[x+1.1,7.12],[x+1.4,6.9]],darkSteel)
 turn([[-16.5,0],[-16.5,5.7],[-14,5.7],[-13.5,5],[-13.5,0]],darkSteel)
 function prism(shape,front,back,mat,edge=mat){
  const n=shape.length
  const faces=[front,back].map(z=>shape.map(([x,y])=>vertex([x,y,z])))
  for(const face of faces)for(let j=1;j<n-1;j++)triangle(face[0],face[j],face[j+1],mat)
  for(let j=0;j<n;j++){
   const k=(j+1)%n
   quad(faces[0][j],faces[0][k],faces[1][k],faces[1][j],edge)
  }
 }
 // Opposing curved, serrated jaws, with a chamfer following each edge.
 for(const side of [-1,1]){
  const bands=[]
  for(let i=0;i<=28;i++){
   const t=i/28,x=3+43*t
   const y=side*(2.8+10*t+2.1*t*t)
   const u=(3.35-1.8*t)*(i===28?.35:1),v=2.8-1.4*t
   const section=[[1,.62],[.74,1],[-.74,1],[-1,.62],[-1,-.62],[-.74,-1],[.74,-1],[1,-.62]]
   const ring=section.map(([a,b])=>vertex([x,y+a*u,v*b]))
   const past=bands.at(-1)
   if(past)for(let j=0;j<8;j++){
    const k=(j+1)%8
    quad(past[j],past[k],ring[k],ring[j],j===1||j===5?steel:j%2?brushed:rim)
   }
   if(i===28)for(let j=1;j<7;j++)triangle(ring[0],ring[j],ring[j+1],brushed)
   if(i>6&&i<28&&i%2===1){
    const h=y-side*(u-.6)
    prism([[x-1.27,h-side*.36],[x+.1,h-side*1.8],[x+1.27,h+side*.36]],v*.75,-v*.75,brushed,darkSteel)
   }
   bands.push(ring)
  }
  prism([[-15,-4.8],[-8,-5],[0,-6.5],[4,-4.6],[5.4,0],[4,4.6],[0,6.5],[-8,5],[-15,4.8]],side*3.2,side*4.5,steel,brushed)
  prism([[-12,-1.6],[-6,-1.6],[-5,0],[-6,1.6],[-12,1.6],[-13,0]],side*4.5,side*4.61,darkSteel)
 }
 turn([[-5.2,0],[-5.2,3.8],[-4.8,4.4],[4.8,4.4],[5.2,3.8],[5.2,0]],darkSteel,true)
 turn([[-5.55,0],[-5.55,2.45],[-5.1,3],[5.1,3],[5.55,2.45],[5.55,0]],rim,true)
 prism([[-1.8,-.4],[1.8,-.4],[1.8,.4],[-1.8,.4]],-5.6,5.6,navy)
 const views=[...panel.querySelectorAll('canvas')].map((canvas,i)=>{
  const centre=[-9,0,0]
  const eye=add(centre,[[0,0,310],[4,173,227],[141,-124,221]][i])
  const forward=unit(sub(centre,eye)),right=unit(cross(forward,[0,1,0])),up=cross(right,forward)
  return {canvas,ctx:canvas.getContext('2d'),eye,forward,right,up,index:i}
 })
 const light=unit([-.32,.76,.57])
 const keyLight=unit([-.16,.51,.85])
 const ribbon=unit([.28,-.56,.78])
 // Render opaque triangles with an inverse-depth buffer. This also gives the
 // projected silhouette in each optical view, independent of face order.
 function draw(view,world,basis,origin,dark){
  const {canvas,ctx,eye,forward,right,up,index}=view
  const box=canvas.getBoundingClientRect()
  if(!box.width||!box.height)return
  const scale=Math.min(2,Math.max(1.5,devicePixelRatio||1))
  const w=Math.round(box.width*scale),h=Math.round(box.height*scale)
  if(w!==canvas.width||h!==canvas.height){
   canvas.width=w;canvas.height=h
   view.frame=ctx.createImageData(w,h)
   view.depth=new Float32Array(w*h)
  }
  const focal=(index===0?2.16:1.87)*w
  function project(p){
   const d=sub(p,eye),z=1/dot(d,forward)
   return [w*.5+focal*dot(d,right)*z,h*.52-focal*dot(d,up)*z,z]
  }
  const pts=world.map(project),zbuf=view.depth
  zbuf.fill(0)
  const buf=view.frame.data
  buf.fill(0)
  for(const {a,b,c,n,m} of mesh){
   const [x0,y0,z0]=pts[a],[x1,y1,z1]=pts[b],[x2,y2,z2]=pts[c]
   const ax=x1-x0,ay=y1-y0,bx=x2-x0,by=y2-y0,det=ax*by-bx*ay
   if(Math.abs(det)<.0001)continue
   const l=Math.max(0,Math.floor(Math.min(x0,x1,x2))),r=Math.min(w-1,Math.ceil(Math.max(x0,x1,x2)))
   const t=Math.max(0,Math.floor(Math.min(y0,y1,y2))),bott=Math.min(h-1,Math.ceil(Math.max(y0,y1,y2)))
   if(l>r||t>bott)continue
   const N=[0,1,2].map(k=>basis[0][k]*n[0]+basis[1][k]*n[1]+basis[2][k]*n[2])
   const normal=[dot(N,right),dot(N,up),-dot(N,forward)]
   if(normal[2]<0)for(let j=0;j<3;j++)normal[j]*=-1
   const diffuse=.44+.46*Math.max(0,dot(normal,light))+.14*Math.max(0,normal[2])
   const shine=110*Math.pow(Math.max(0,dot(normal,keyLight)),18)+85*Math.pow(Math.max(0,dot(normal,ribbon)),21)
   const rgb=m.map(v=>v*diffuse+shine+(dark?8:0))
   for(let y=t;y<=bott;y++){
    let u=((l+.5-x0)*by-(y+.5-y0)*bx)/det
    let v=((y+.5-y0)*ax-(l+.5-x0)*ay)/det
    for(let x=l,k=y*w+l;x<=r;x++,k++,u+=by/det,v-=ay/det){
     if(u<0||v<0||u+v>1)continue
     const z=z0+(z1-z0)*u+(z2-z0)*v
     if(z<=zbuf[k])continue
     zbuf[k]=z
     const p=4*k
     buf[p]=rgb[0];buf[p+1]=rgb[1];buf[p+2]=rgb[2];buf[p+3]=255
    }
   }
  }
  ctx.putImageData(view.frame,0,0)
  ctx.globalCompositeOperation='destination-over'
  ctx.fillStyle=dark?'#acbed135':'#37517840'
  const step=w/(index?14:24)
  for(let i=step;i<w;i+=step)for(let j=step;j<h;j+=step)ctx.fillRect(i,j,scale,scale)
  ctx.globalCompositeOperation='source-over'
  if(index&&overlay.checked){
   ctx.fillStyle=dark?'#82d8f0':'#1155ae'
   const size=scale*1.2
   for(let k=0;k<zbuf.length;k++)if(zbuf[k]&&(!zbuf[k-1]||!zbuf[k+1]||!zbuf[k-w]||!zbuf[k+w]))ctx.fillRect(k%w-size/2,Math.floor(k/w)-size/2,size,size)
  }
  const [ox,oy]=project(origin)
  if(axes.checked){
   const colors=dark?['#ff9460','#77dcba','#9ebfff']:['#be4415','#007657','#153e9e']
   const length=index?17:21
   for(let i=2;i>=0;i--){
    const [x,y]=project(add(origin,basis[i],length))
    if(Math.hypot(x-ox,y-oy)<3)continue
    const angle=Math.atan2(y-oy,x-ox)
    ctx.save();ctx.translate(x,y);ctx.rotate(angle)
    ctx.beginPath();ctx.moveTo(-Math.hypot(x-ox,y-oy),0);ctx.lineTo(0,0)
    ctx.lineWidth=scale*(index?1.2:1.8);ctx.strokeStyle=colors[i];ctx.stroke()
    ctx.fillStyle=colors[i];ctx.beginPath();ctx.moveTo(scale*2,0);ctx.lineTo(-scale*5,-scale*3);ctx.lineTo(-scale*5,scale*3);ctx.closePath();ctx.fill()
    ctx.restore()
    if(!index){
     ctx.font='600 '+(scale*13)+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
     const tx=x+scale*12*Math.cos(angle),ty=y+scale*12*Math.sin(angle)
     ctx.strokeStyle=dark?'#14171c':'#f8f7f2';ctx.lineWidth=scale*2.6;ctx.strokeText('XYZ'[i],tx,ty)
     ctx.fillStyle=colors[i];ctx.fillText('XYZ'[i],tx,ty)
    }
   }
   ctx.fillStyle=dark?'#14171c':'white';ctx.beginPath();ctx.arc(ox,oy,scale*(index?2:3.4),0,2*Math.PI);ctx.fill()
  }
 }
 let frame=0
 function render(){
  frame=0
  fields.forEach(el=>{
   const v=el.value+el.dataset.unit
   el.nextElementSibling.value=v;el.setAttribute('aria-valuetext',v)
  })
  const [x,y,z,roll,pitch,yaw]=fields.map(el=>el.valueAsNumber)
  const origin=[x,y,z],basis=orientation(roll,pitch,yaw)
  const world=points.map(([u,v,w])=>add(add(add(origin,basis[0],u),basis[1],v),basis[2],w))
  const dark=document.documentElement.dataset.theme==='dark'
  for(const view of views)draw(view,world,basis,origin,dark)
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(render)}
 const model=views[0].canvas
 let drag
 model.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  drag=[e.clientX,e.clientY,fields[4].valueAsNumber,fields[5].valueAsNumber]
  model.setPointerCapture(e.pointerId)
 }
 model.onpointermove=e=>{
  if(!drag||!model.hasPointerCapture(e.pointerId))return
  fields[4].value=drag[2]+(e.clientX-drag[0])*.28
  fields[5].value=drag[3]-(e.clientY-drag[1])*.3
  schedule()
 }
 model.onlostpointercapture=()=>{drag=null}
 panel.addEventListener('input',schedule)
 panel.querySelector('#pose-reset').onclick=()=>{
  fields.forEach(el=>el.value=el.defaultValue);axes.checked=overlay.checked=true;schedule()
 }
 new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 new ResizeObserver(schedule).observe(panel.querySelector('.views'))
 render()
})()
