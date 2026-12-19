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
function toWorld(pose,point){
 const [tx,ty,tz,a,b,c]=pose
 const ca=Math.cos(a),cb=Math.cos(b),cc=Math.cos(c),sa=Math.sin(a),sb=Math.sin(b),sc=Math.sin(c)
 const [x,y,z]=point
 const y1=ca*y-sa*z,z1=sa*y+ca*z,x1=cb*x+sb*z1
 return [cc*x1-sc*y1+tx,sc*x1+cc*y1+ty,cb*z1-sb*x+tz]
}
function project(pose,view,point){
 const {R,eye,f}=cameras[view]
 const [x,y,z]=toWorld(pose,point)
 const u=x-eye[0],v=y-eye[1],w=z-eye[2]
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
// Synthetic scoring reference only. Neither the detector nor the fit receives it.
const scoringPose=[[-1.0,2.2654755,-0.6172161,0.4712389,-0.1020365,-0.3839724],[-0.4927652,2.6645495,0.076835,0.5313507,-0.0829307,-0.4019975],[-0.0050231,3.0073416,0.7591886,0.582311,-0.0680159,-0.4130251],[0.4444826,3.2806787,1.3259626,0.6163616,-0.0578652,-0.4146982],[0.8384776,3.4740564,1.6908709,0.6283185,-0.0528687,-0.4056606],[1.161821,3.5800435,1.7983594,0.6163616,-0.0532184,-0.3858061],[1.4020868,3.5945668,1.6320639,0.582311,-0.0589009,-0.3563512],[1.5500417,3.5170682,1.2173016,0.5313507,-0.0696978,-0.3197197],[1.6,3.350526,0.6172161,0.4712389,-0.0851941,-0.2792527],[1.5500417,3.1013403,-0.076835,0.4111271,-0.1047944,-0.2387856],[1.4020868,2.7790871,-0.7591886,0.3601668,-0.1277455,-0.2021541],[1.161821,2.3961506,-1.3259626,0.3261162,-0.1531652,-0.1726993],[0.8384776,1.9672466,-1.6908709,0.3141593,-0.1800769,-0.1528448],[0.4444826,1.5088578,-1.7983594,0.3261162,-0.2074462,-0.1438072],[-0.0050231,1.0385997,-1.6320639,0.3601668,-0.2342214,-0.1454802],[-0.4927652,0.5745442,-1.2173016,0.4111271,-0.2593735,-0.1565078],[-1.0,0.1345245,-0.6172161,0.4712389,-0.281936,-0.1745329],[-1.5072348,-0.2645495,0.076835,0.5313507,-0.3010417,-0.1965823],[-1.9949769,-0.6073416,0.7591886,0.582311,-0.3159565,-0.2195283],[-2.4444826,-0.8806787,1.3259626,0.6163616,-0.3261072,-0.2405556],[-2.8384776,-1.0740564,1.6908709,0.6283185,-0.3311037,-0.2575645],[-3.161821,-1.1800435,1.7983594,0.6163616,-0.330754,-0.2694477],[-3.4020868,-1.1945668,1.6320639,0.582311,-0.3250715,-0.2762022],[-3.5500417,-1.1170682,1.2173016,0.5313507,-0.3142747,-0.2788601],[-3.6,-0.950526,0.6172161,0.4712389,-0.2987783,-0.2792527],[-3.5500417,-0.7013403,-0.076835,0.4111271,-0.279178,-0.2796452],[-3.4020868,-0.3790871,-0.7591886,0.3601668,-0.256227,-0.2823032],[-3.161821,0.0038494,-1.3259626,0.3261162,-0.2308072,-0.2890576],[-2.8384776,0.4327534,-1.6908709,0.3141593,-0.2038956,-0.3009409],[-2.4444826,0.8911422,-1.7983594,0.3261162,-0.1765262,-0.3179498],[-1.9949769,1.3614003,-1.6320639,0.3601668,-0.1497511,-0.3389771],[-1.5072348,1.8254558,-1.2173016,0.4111271,-0.1245989,-0.361923]]
const overlay=element('#tip-overlay'),model=element('#tip-model')
const context=model.getContext('2d')
const tip=landmarks[0]
let heading=0,elevation=-1.02,moving,drawRequest,shapeReady=false,loadingShape
function deltaTip(pose){
 const ref=toWorld(scoringPose[frame],tip)
 return toWorld(pose,tip).map((x,i)=>x-ref[i])
}
function showTipError(edited){
 const offset=deltaTip(solution.pose)
 const before=edited?Math.hypot(...deltaTip(current.fit.pose)).toFixed(2)+' → ':''
 element('#tip-mm').textContent=before+Math.hypot(...offset).toFixed(2)
 element('#tip-delta').textContent=offset.map((v,i)=>'Δ'+'XYZ'[i]+' '+(v>=0?'+':'−')+Math.abs(v).toFixed(2)+' mm').join('\n')
 if(overlay.open)queueDraw()
}
function queueDraw(){
 if(!overlay.open||!current)return
 if(!shapeReady){
  if(loadingShape)return
  loadingShape=document.createElement('script')
  loadingShape.src=panel.dataset.mesh
  loadingShape.onload=()=>{shapeReady=true;queueDraw()}
  loadingShape.onerror=()=>{loadingShape=null;context.fillText(t('重新展开以重试','Reopen to retry'),30,60)}
  document.head.append(loadingShape)
  return
 }
 if(!drawRequest)drawRequest=requestAnimationFrame(compare)
}
let data,depth,offscreen,off,vertices
function compare(){
 drawRequest=0
 const {width:w,height:h}=model
 if(!vertices){
  vertices=[]
  for(let i=0;i<toolShape.points.length;i+=3)vertices.push(toolShape.points.slice(i,i+3).map(q=>q/100))
  offscreen=document.createElement('canvas')
  offscreen.width=w;offscreen.height=h;off=offscreen.getContext('2d')
  data=off.createImageData(w,h);depth=new Float32Array(w*h)
 }
 const reference=scoringPose[frame]
 const tx=Math.cos(heading),sx=Math.sin(heading),ty=Math.cos(elevation),sy=Math.sin(elevation)
 const center=toWorld(reference,[3,0,0])
 const view=pose=>pt=>{
  const [u,v,z]=toWorld(pose,pt)
  const x=u-center[0],y=v-center[1],d=z-center[2]
  return [tx*x+sx*d,ty*y-sy*(tx*d-sx*x),ty*(tx*d-sx*x)+sy*y]
 }
 const coords=[solution.pose,reference].map(p=>vertices.map(view(p)))
 let extentX=0,extentY=0
 for(const points of coords)for(const [x,y] of points){
  extentX=Math.max(extentX,Math.abs(x));extentY=Math.max(extentY,Math.abs(y))
 }
 const scale=Math.min((w*.45)/extentX,(h*.43)/extentY,22)
 const screen=([x,y,z])=>[w/2+x*scale,h/2-y*scale,z]
 context.clearRect(0,0,w,h)
 let first
 for(const [layer,points] of coords.entries()){
  const pts=points.map(screen),rgb=data.data,faces=toolShape.faces
  depth.fill(-Infinity);rgb.fill(0)
  for(let k=0;k<faces.length;k+=3){
   const [x,y,z]=pts[faces[k]],[x1,y1,z1]=pts[faces[k+1]],[x2,y2,z2]=pts[faces[k+2]]
   const a=x1-x,b=y1-y,c=x2-x,d=y2-y,det=a*d-b*c
   if(det>=-.0001)continue
   const left=Math.floor(Math.min(x,x1,x2)),right=Math.ceil(Math.max(x,x1,x2))
   const top=Math.floor(Math.min(y,y1,y2)),bottom=Math.ceil(Math.max(y,y1,y2))
   const nx=((z1-z)*d-(z2-z)*b)*scale/det,ny=((z2-z)*a-(z1-z)*c)*scale/det
   const intensity=.63+.54*Math.max(0,(.34*nx+.67*ny+.66)/Math.hypot(nx,ny,1))
   const color=layer?[255,164,62]:[77,161,235]
   for(let v=top;v<=bottom;v++){
    let r=((left+.5-x)*d-(v+.5-y)*c)/det,s=((v+.5-y)*a-(left+.5-x)*b)/det
    for(let i=left,n=v*w+left;i<=right;i++,n++,r+=d/det,s-=b/det){
     if(r<0||s<0||r+s>1)continue
     const near=z+r*(z1-z)+s*(z2-z)
     if(near<=depth[n])continue
     depth[n]=near
     for(let j=0;j<3;j++)rgb[n*4+j]=color[j]*intensity
     rgb[n*4+3]=255
    }
   }
  }
  if(layer===0)first=depth.slice()
  else for(let n=0;n<w*h;n++)if(depth[n]>-Infinity){
   const outline=[-1,1,-w,w].some(j=>depth[n+j]===-Infinity)
   if(outline){
    rgb[4*n]=255;rgb[4*n+1]=179;rgb[4*n+2]=80
   }else rgb[n*4+3]=first[n]>-Infinity?38:209
  }
  off.putImageData(data,0,0)
  context.drawImage(offscreen,0,0)
 }
 context.globalAlpha=1
 const [base,pred]=[reference,solution.pose].map(p=>screen(view(p)(tip)))
 context.setLineDash([6,5]);line(context,base,pred,'#ffffff',3);context.setLineDash([])
 ring(context,base,10,'#ffa947',4)
 ring(context,pred,6,'#f7ffff',2.5,'#167ed8')
}
overlay.ontoggle=queueDraw
element('#tip-reset').onclick=()=>{heading=0;elevation=-1.02;queueDraw()}
model.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary)return
 moving=[e.clientX,e.clientY,heading,elevation]
 model.setPointerCapture(e.pointerId)
}
model.onpointermove=e=>{
 if(!moving||!model.hasPointerCapture(e.pointerId))return
 heading=moving[2]+(e.clientX-moving[0])*.013
 elevation=moving[3]+(e.clientY-moving[1])*.013
 queueDraw()
}
model.onlostpointercapture=()=>moving=null
model.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')heading+=e.key==='ArrowLeft'?-.16:.16
 else elevation+=e.key==='ArrowDown'?.16:-.16
 queueDraw()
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
 showTipError(explained)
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
 overlay.open=true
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
