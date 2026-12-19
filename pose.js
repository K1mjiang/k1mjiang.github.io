(()=>{
// Two calibrated cameras, six physical landmarks and a fixed jaw opening.
// The image matcher uses reference patches from separate renders, never the
// test pose or points from a neighbouring frame.
const [W,H]=stereoCalibration.size
const landmarks=stereoCalibration.points, cameras=stereoCalibration.cameras
const radians=Math.PI/180
const strides=[3,4,5].map(step=>{
 const samples=[]
 for(let v=-8;v<=8;v++)for(let u=-8;u<=8;u++)samples.push(step*(v*W+u))
 return Int32Array.from(samples)
})
const templates=stereoCalibration.bank.map(cam=>cam.map(entry=>entry.map(([dx,dy,data])=>{
 const patch=Float32Array.from(atob(data),v=>v.charCodeAt(0))
 const mean=patch.reduce((a,v)=>a+v,0)/patch.length
 const norm=Math.sqrt(patch.reduce((a,v)=>a+(v-mean)**2,0))
 return {dx,dy,filter:patch.map(v=>(v-mean)/norm)}
})))
// Sparse normalized cross-correlation and local, subpixel peak interpolation.
function correlate(pixels,pattern,index,delta){
 let sum=0,sum2=0,dot=0
 for(let i=0;i<289;i++){
  const v=pixels[index+delta[i]]
  sum+=v;sum2+=v*v;dot+=pattern[i]*v
 }
 return dot/Math.sqrt(Math.max(1,sum2-sum*sum/289))
}
function search(im,bank,number,origin,radius,prior=false){
 const delta=strides[number===4?2:number===5?1:0]
 const hit={score:-2}
 function compare(filter,x,y){
  const score=correlate(im,filter,x+y*W,delta)-(prior ? .001*((x-origin[0])**2+(y-origin[1])**2):0)
  if(score>hit.score){hit.score=score;hit.x=x;hit.y=y;hit.filter=filter}
 }
 for(const example of bank){
  const {dx,dy,filter}=example[number]
  const cx=Math.round(origin[0]+(prior?0:dx)),cy=Math.round(origin[1]+(prior?0:dy))
  const bottom=Math.min(H-42,cy+radius),right=Math.min(W-42,cx+radius)
  const step=prior?2:4
  for(let y=Math.max(42,cy-radius);y<=bottom;y+=step)
   for(let x=Math.max(42,cx-radius);x<=right;x+=step)compare(filter,x,y)
 }
 const {x,y,filter}=hit
 for(let v=y-3;v<=y+3;v++)for(let u=x-3;u<=x+3;u++)compare(filter,u,v)
 const center=hit.x+W*hit.y
 function refine(step){
  const a=correlate(im,filter,center-step,delta),b=correlate(im,filter,center+step,delta)
  return Math.max(-.5,Math.min(.5,(b-a)/Math.max(.00001,2*(2*hit.score-a-b))))
 }
 return [hit.x+.5+refine(1),hit.y+.5+refine(W)]
}
function detect(pixels,view){
 const bank=templates[view]
 const pivot=search(pixels,bank.slice(0,7),4,[W/2,H/2],76)
 return landmarks.map((_,i)=>i===4?pivot:search(pixels,bank,i,pivot,i<2?24:12))
}
function project(pose,view,point){
 const [tx,ty,tz,a,b,c]=pose
 const ca=Math.cos(a),cb=Math.cos(b),cc=Math.cos(c),sa=Math.sin(a),sb=Math.sin(b),sc=Math.sin(c)
 const [x,y,z]=point
 const y1=ca*y-sa*z,z1=sa*y+ca*z,x1=cb*x+sb*z1
 const {R,eye,f}=cameras[view]
 const u=cc*x1-sc*y1+tx-eye[0],v=sc*x1+cc*y1+ty-eye[1],w=cb*z1-sb*x+tz-eye[2]
 const dot=r=>r[0]*u+r[1]*v+r[2]*w
 const k=-f/dot(R[2])
 return [W*.5+k*dot(R[0]),H*.5-k*dot(R[1])]
}
function solveSystem(a){
 for(let j=0;j<6;j++){
  let pivot=j
  for(let i=j+1;i<6;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i
  const tmp=a[pivot];a[pivot]=a[j];a[j]=tmp
  const diag=a[j][j]
  for(let k=j;k<7;k++)a[j][k]/=diag
  for(let i=0;i<6;i++)if(i!==j){
   const d=a[i][j]
   for(let k=j;k<7;k++)a[i][k]-=d*a[j][k]
  }
 }
 return a.map(row=>row[6])
}
// Fit a single rigid transform by minimizing reprojection error in both views.
function estimate(views){
 const pose=[0,0,0,0,0,0]
 const projections=p=>cameras.map((_,v)=>landmarks.map(pt=>project(p,v,pt)))
 const target=views.flat(2)
 for(let n=0;n<12;n++){
  const predicted=projections(pose).flat(2)
  const diff=target.map((v,i)=>v-predicted[i])
  const J=pose.map((_,j)=>{
   const shifted=pose.slice();shifted[j]+=.00001
   return projections(shifted).flat(2).map((v,k)=>(v-predicted[k])*1e5)
  })
  const normal=J.map((axis,i)=>[...J,diff].map((column,j)=>axis.reduce((a,v,k)=>a+v*column[k],i===j ? .0001 : 0)))
  const update=solveSystem(normal)
  for(let i=0;i<6;i++)pose[i]+=update[i]
  if(Math.hypot(...update)<1e-7)break
 }
 const projected=projections(pose)
 const rms=Math.sqrt(projected.flat(2).reduce((s,v,i)=>s+(v-target[i])**2,0)/(views.length*landmarks.length))
 return {pose,projected,rms}
}

// A geometric consistency pass narrows the search for ambiguous local features.
// Results are still image matches, not points projected from the fitted pose.
function locate(pixels){
 const matches=pixels.map(detect)
 const {projected}=estimate(matches)
 return matches.map((points,c)=>points.map((p,i)=>{
  const [x,y]=projected[c][i]
  return Math.hypot(p[0]-x,p[1]-y)>2.8
    ?search(pixels[c],templates[c],i,[x,y],6,true):p
 }))
}
const panel=document.querySelector('#pose')
const element=sel=>panel.querySelector(sel)
const all=sel=>Array.from(panel.querySelectorAll(sel))
const en=document.documentElement.lang==='en',t=(zh,english)=>en?english:zh
const stages=all('.pose-stages button'),screens=all('.optical canvas')
const play=element('#track-play'),timeline=element('#pose-frame'),fault=element('#perturb')
const note=element('.pose-message'),readout=element('.pose-readout'),picker=element('.point-picker')
const names=t(['上钳尖','下钳尖','上钳口开孔','下钳口开孔','钳口转轴','腕部转轴'],['Upper jaw tip','Lower jaw tip','Upper jaw window','Lower jaw window','Jaw pivot','Wrist pivot'])
const marks=all('.estimate b'),rmsText=element('#pose-error')
const memory=new Map()
const sample=document.createElement('canvas')
sample.width=W;sample.height=H
const sampler=sample.getContext('2d',{willReadFrequently:true})
let current,frame=0,step=2,selected=0,hover=-1,playing=false,changed=false
let loading,stamp=0,drag=null,clock,viewPoints,solution
const limit=(n,a,b)=>Math.min(Math.max(n,a),b)
const pad=value=>String(value).padStart(2,'0')
async function decode(data){
 const image=new Image()
 image.src='data:image/webp;base64,'+data.replaceAll('-','+').replaceAll('_','/')
 await image.decode()
 if(image.naturalWidth!==W||image.naturalHeight!==H)throw Error('Unexpected image size')
 sampler.drawImage(image,0,0)
 const rgba=sampler.getImageData(0,0,W,H).data,gray=new Uint8Array(W*H)
 for(let i=0,j=0;i<gray.length;i++,j+=4)gray[i]=Math.round(.299*rgba[j]+.587*rgba[j+1]+.114*rgba[j+2])
 return {image,gray}
}
// Load the remaining stereo pairs only on first playback or scrubbing.
function sequence(){
 if(!loading)loading=new Promise((ok,fail)=>{
  const script=document.createElement('script')
  script.src=panel.dataset.sequence
  script.onload=()=>ok(stereoMotion)
  script.onerror=()=>{loading=null;fail(Error('Sequence not available'))}
  document.head.append(script)
 })
 return loading
}
async function measure(n){
 if(memory.has(n))return memory.get(n)
 const pair=n?(await sequence())[n-1]:stereoCalibration.pair
 const views=await Promise.all(pair.map(decode))
 const measured=locate(views.map(item=>item.gray))
 const result={images:views.map(item=>item.image),measured,fit:estimate(measured)}
 memory.set(n,result)
 if(memory.size>8)memory.delete(memory.keys().next().value)
 return result
}
function line(ctx,from,to,color,width=3){
 ctx.strokeStyle=color;ctx.lineWidth=width
 ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.stroke()
}
function ring(ctx,p,r,color,width,fill){
 ctx.beginPath();ctx.arc(p[0],p[1],r,0,2*Math.PI)
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
}
function label(ctx,str,x,y,color){
 ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='600 26px -apple-system,Arial,sans-serif'
 ctx.lineWidth=5;ctx.strokeStyle='#0c2539';ctx.strokeText(str,x,y)
 ctx.fillStyle=color;ctx.fillText(str,x,y)
}
function axes(ctx,cam){
 const origin=project(solution.pose,cam,[0,0,0])
 const colors=['#ff8966','#72ffb4','#85c9ff']
 // Local tool triad, projected through the same camera as the landmarks.
 for(let i=2;i>=0;i--){
  const axis=[0,0,0];axis[i]=8.6
  const end=project(solution.pose,cam,axis)
  const a=Math.atan2(end[1]-origin[1],end[0]-origin[0])
  const x=Math.cos(a),y=Math.sin(a)
  const at=(u,v)=>[end[0]+x*u-y*v,end[1]+y*u+x*v]
  const hue=colors[i]
  for(const [color,width] of [['#051927db',9],[hue,4.6]]){
   line(ctx,origin,end,color,width)
   line(ctx,end,at(-13,6),color,width);line(ctx,end,at(-13,-6),color,width)
  }
  label(ctx,'XYZ'[i],...at(21,0),hue)
 }
 ring(ctx,origin,5,'#0d2938',3,'white')
}
function paint(){
 if(!current)return
 for(const [c,canvas] of screens.entries()){
  const ctx=canvas.getContext('2d')
  ctx.drawImage(current.images[c],0,0)
  ctx.lineCap='round'
  if(!step)continue
  const active=hover>=0?hover:step===1?selected:-1
  if(step===2)axes(ctx,c)
  viewPoints[c].forEach((p,i)=>{
   const base=current.measured[c][i]
   const moved=Math.hypot(base[0]-p[0],base[1]-p[1])>.01
   const yellow=moved?'#ff8269':'#ffda54'
   if(changed&&step===2){
    const projected=solution.projected[c][i]
    line(ctx,projected,p,'#fff',2.5)
    ring(ctx,projected,11,'#0c2130',6);ring(ctx,projected,11,'#bafaff',3.5)
   }
   if(i===active){
    ring(ctx,p,19,'#091b26aa',6)
    ring(ctx,p,19,'white',3)
   }
   ring(ctx,p,8,'#0a1b24',4,yellow)
  })
  if(active>=0){
   const p=viewPoints[c][active],x=active<4?W-160:163,y=active<2?125:385
   const offset=active<4?-1:1
   const anchor=[x+offset*68,y+17]
   const angle=Math.atan2(anchor[1]-p[1],anchor[0]-p[0])
   const start=[p[0]+21*Math.cos(angle),p[1]+21*Math.sin(angle)]
   line(ctx,start,anchor,'#172837bf',4);line(ctx,start,anchor,'#fff',2)
   label(ctx,names[active],x,y,'white')
   if(step===1){
    ctx.textAlign='left';ctx.font='25px ui-monospace,monospace';ctx.fillStyle='#ffdf76'
    ctx.fillText('('+p.map(Math.round).join(', ')+') px',22,H-32)
   }
  }
 }
}
function display(){
 const active=!!current
 const explained=changed&&step===2
 panel.toggleAttribute('data-changed',explained)
 readout.hidden=step!==2
 picker.hidden=step!==1
 stages.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===step)))
 if(!active)return
 const p=solution.pose
 marks.forEach((el,i)=>{
  const v=p[i]/(i<3?1:radians)
  el.textContent=(Math.abs(v)<.05?0:v).toFixed(1).replace('-','−')
 })
 rmsText.textContent=(explained?current.fit.rms.toFixed(1)+' → ':'')+solution.rms.toFixed(1)
 fault.disabled=false
 fault.textContent=explained?t('恢复识别结果','Restore detections'):t('模拟钳尖误检','Misplace a tip')
 const text=[
  t('两台相机同时拍摄同一把器械。选择「识别关键点」，看算法在图像里找到了什么。','Both cameras see the same instrument at the same instant. Select Keypoints to reveal the image detections.'),
  t('点选一个黄点。两幅图像中同一部位的像素坐标不同，利用这种差异可以求出深度。','Pick a yellow point. The same landmark appears at different pixel coordinates in each camera. This difference helps recover depth.'),
  explained?t('红点是改动后的检测位置，空心圈是估计位姿投回图像的位置。两者相距越远，重投影误差越大。','Red marks the edited detection. Rings show where the estimated pose projects each point. Larger offsets increase the reprojection error.'):
   t('黄点是图像中识别出的特征。用两幅图中的六对点，就能估计器械末端的三维位置和朝向。试着拖动一个黄点。','Six pairs of detected landmarks (yellow) determine the position and orientation of the jaw pivot. Drag a point to see how the estimate changes.')
 ][step]
 if(note.textContent!==text)note.textContent=text
 picker.querySelector('span').textContent=pad(selected+1)+' / 06　'+names[selected]
 paint()
}
function restore(){
 if(!current)return
 viewPoints=current.measured.map(points=>points.map(p=>p.slice()))
 solution=current.fit;changed=false
}
function playback(next){
 playing=next;clearTimeout(clock)
 play.innerHTML='<span aria-hidden="true">'+(next?'Ⅱ':'▶')+'</span> '+(next?t('暂停','Pause'):t('播放追踪','Play tracking'))
}
async function show(n){
 const id=++stamp,start=performance.now()
 if(n&&!loading)note.textContent=t('正在载入双视角序列…','Loading the synchronized image sequence…')
 try{
  const result=await measure(n)
  if(id!==stamp)return
  frame=n;current=result;hover=-1
  timeline.value=n+1;timeline.disabled=false;play.disabled=false
  element('.frame-count').textContent=pad(n+1)+' / '+stereoCalibration.length
  restore();display()
  if(playing){
   if(n===stereoCalibration.length-1)playback(false)
   else clock=setTimeout(()=>show(n+1),Math.max(0,125-(performance.now()-start)))
  }
 }catch(error){
  if(id!==stamp)return
  playback(false);timeline.value=frame+1
  note.textContent=t('图像暂时无法读取，请重新加载。','Could not read the image. Please reload the page.')
  console.error(error)
 }
}
function pause(){
 playback(false);stamp++;timeline.value=frame+1
}
play.onclick=()=>{
 if(playing){pause();display();return}
 playback(true)
 show((frame+1)%stereoCalibration.length)
}
timeline.oninput=()=>{playback(false);show(timeline.valueAsNumber-1)}
stages.forEach((b,i)=>b.onclick=()=>{
 if(step===i)return
 step=i;hover=-1;restore();display()
})
all('.point-picker button').forEach(b=>b.onclick=()=>{
 selected=(selected+Number(b.dataset.shift)+landmarks.length)%landmarks.length;hover=-1;display()
})
function edit(c,i,p){
 viewPoints[c][i]=p
 changed=true;solution=estimate(viewPoints)
 display()
}
fault.onclick=()=>{
 pause();hover=-1
 if(changed){restore();display();return}
 const [x,y]=viewPoints[1][0]
 edit(1,0,[x-30,y-79])
}
for(const [c,canvas] of screens.entries()){
 function point(e){
  const rect=canvas.getBoundingClientRect()
  return [(e.clientX-rect.left)*W/rect.width,(e.clientY-rect.top)*H/rect.height]
 }
 function nearest(e){
  if(!current||!step)return -1
  const [x,y]=point(e)
  let best=-1,distance=(e.pointerType==='touch'?24:15)*W/canvas.clientWidth
  viewPoints[c].forEach(([u,v],i)=>{
   const d=Math.hypot(x-u,y-v)
   if(d<distance){best=i;distance=d}
  })
  return best
 }
 canvas.onpointerdown=e=>{
  const i=nearest(e)
  if(i<0||!e.isPrimary||e.button!==0)return
  pause();selected=i;hover=i
  if(step===2){
   canvas.classList.add("dragging")
   const [x,y]=point(e),[u,v]=viewPoints[c][i]
   drag={i,id:e.pointerId,dx:u-x,dy:v-y}
   canvas.setPointerCapture(e.pointerId)
  }
  display()
 }
 canvas.onpointermove=e=>{
  if(drag&&e.pointerId===drag.id&&canvas.hasPointerCapture(e.pointerId)){
   const [x,y]=point(e)
   const [a,b]=current.measured[c][drag.i]
   const dx=x+drag.dx-a,dy=y+drag.dy-b,scale=Math.min(1,96/Math.max(1,Math.hypot(dx,dy)))
   edit(c,drag.i,[limit(a+scale*dx,18,W-18),limit(b+scale*dy,18,H-18)])
  }else if(!drag&&e.pointerType!=='touch'){
   const i=nearest(e)
   canvas.style.cursor=i<0?'auto':step===1?'pointer':'grab'
   if(i!==hover){hover=i;paint()}
  }
 }
 // Let a vertical swipe elsewhere in the image scroll the page normally.
 canvas.addEventListener('touchstart',e=>{
  if(step===2&&e.touches.length===1&&nearest(e.touches[0])>=0)e.preventDefault()
 },{passive:false})
 canvas.onlostpointercapture=()=>{canvas.classList.remove("dragging");drag=null;hover=-1;paint()}
 canvas.onpointerleave=()=>{if(!drag){hover=-1;paint()}}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){pause();display()}})
show(0)
})()
