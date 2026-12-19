// Two views share a 6R arm. Units are millimetres and radians in a Z-up base frame.
(()=>{
'use strict'
const t=(zh,en)=>document.documentElement.lang==='en'?en:zh
const {sin,cos,asin,acos,atan2,PI,hypot}=Math,rad=PI/180
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>mul(a,1/(hypot(...a)||1))
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],O=[0,0,0]
const transpose=A=>A[0].map((_,j)=>A.map(row=>row[j]))
const mv=(A,v)=>A.map(row=>dot(row,v))
const mm=(A,B)=>{const C=transpose(B);return A.map(row=>mv(C,row))}
const rx=a=>[[1,0,0],[0,cos(a),-sin(a)],[0,sin(a),cos(a)]]
const ry=a=>[[cos(a),0,sin(a)],[0,1,0],[-sin(a),0,cos(a)]]
const rz=a=>[[cos(a),-sin(a),0],[sin(a),cos(a),0],[0,0,1]]
const rpy=(x,y,z)=>mm(mm(rz(z),ry(y)),rx(x))
const angles=R=>hypot(R[0][0],R[1][0])<1e-8
 ?[0,-Math.sign(R[2][0])*PI/2,atan2(-R[0][1],R[1][1])]
 :[atan2(R[2][1],R[2][2]),asin(clamp(-R[2][0],-1,1)),atan2(R[1][0],R[0][0])]
const L=320,F=295,H=147,tool=145
const limits=[[-180,180],[-45,155],[-155,155],[-180,180],[-120,120],[-180,180]]
function forward(q,base=O){
 const [a,b,c,d,e,f]=q,shoulder=add(base,[0,0,H]),axis=mv(rz(a),Y)
 const pre=mm(rz(a),ry(-b-c)),R=mm(mm(mm(pre,rx(d)),ry(e)),rz(f))
 const elbow=add(shoulder,mul(mv(mm(rz(a),ry(-b)),X),L))
 const wrist=add(elbow,mul(mv(pre,X),F))
 const tcp=add(wrist,mul(mv(R,X),tool))
 return {base,axis,shoulder,elbow,wrist,tcp,R,q}
}
// Solve position at the wrist centre, then factor its remaining rotation in X-Y-Z order.
// Test the elbow and shoulder branches and keep the one closest to the previous joint state.
function inverse(target,R,base,prev){
 const [x,y,z]=sub(sub(target,mul(mv(R,X),tool)),add(base,[0,0,H]))
 const c=(x*x+y*y+z*z-L*L-F*F)/(2*L*F)
 if(Math.abs(c)>1+1e-8||target[2]<0)return {error:'range'}
 let best,score=Infinity
 for(const side of [1,-1])for(const sign of [-1,1]){
  const a=hypot(x,y)<1e-6?prev[0]:atan2(y*side,x*side)
  const j=sign*acos(clamp(c,-1,1))
  let b=atan2(z,side*hypot(x,y))-atan2(F*sin(j),L+F*cos(j))
  b=atan2(sin(b),cos(b))
  const M=mm(transpose(mm(rz(a),ry(-b-j))),R)
  const e=asin(clamp(M[0][2],-1,1))
  const singular=Math.abs(cos(e))<1e-7
  const d=singular?prev[3]:atan2(-M[1][2],M[2][2])
  const f=singular?atan2(M[1][0],M[1][1])-Math.sign(e)*d:atan2(-M[0][1],M[0][0])
  for(const w of [[d,e,f],[d+PI,Math.sign(e||1)*PI-e,f+PI]]){
   const q=[a,b,j,...w.map(value=>atan2(sin(value),cos(value)))]
   if(q.some((v,i)=>v<limits[i][0]*rad-1e-7||v>limits[i][1]*rad+1e-7))continue
   const delta=q.reduce((s,v,i)=>s+Math.atan2(sin(v-prev[i]),cos(v-prev[i]))**2,0)
   if(delta<score){best=forward(q,base);score=delta}
  }
 }
 return best||{error:'joint'}
}
const colors=[[230,235,235],[43,59,78],[146,166,179],[43,94,175],[225,99,42],[77,95,105]]
const dark=()=>document.documentElement.dataset.theme==='dark'
const accent=i=>dark()?['#9bbaff','#ff935e'][i]:['#183e91','#bc491c'][i]
// Smooth-shaded surfaces of revolution. The depth buffer handles self-occlusion
// and both arms passing in front of one another, without a WebGL dependency.
function viewport(canvas,dual){
 const ctx=canvas.getContext('2d'),layer=document.createElement('canvas'),raster=layer.getContext('2d')
 let az=dual?0:.58,elev=dual?.48:.39,span=dual?1320:1130,center=dual?[0,-125,292]:[180,0,254]
 let width,height,s,ratio,right,up,eye,cx,cy,image,depth,bytes
 function project(v){return [cx+s*dot(right,v),cy-s*dot(up,v),dot(eye,v)]}
 function setup(){
  const rect=canvas.getBoundingClientRect()
  if(!rect.width)return false
  width=Math.round(rect.width*Math.min(2,Math.max(1.5,devicePixelRatio)))
  ratio=width/rect.width;height=Math.round(rect.height*ratio)
  if(!image||width!==canvas.width||height!==canvas.height){
   canvas.width=layer.width=width;canvas.height=layer.height=height
   image=raster.createImageData(width,height);bytes=image.data;depth=new Float32Array(width*height)
  }
  right=[cos(az),sin(az),0]
  up=[-sin(az)*sin(elev),cos(az)*sin(elev),cos(elev)]
  eye=cross(right,up)
  s=width/span;cx=width/2-dot(right,center)*s;cy=height/2+dot(up,center)*s
  bytes.fill(0);depth.fill(-Infinity);ctx.clearRect(0,0,width,height)
  return true
 }
 function triangle(p,q,r,color){
  const ax=q[0]-p[0],ay=q[1]-p[1],bx=r[0]-p[0],by=r[1]-p[1],det=ax*by-ay*bx
  if(det>=-1e-6)return
  const x0=Math.max(0,Math.ceil(Math.min(p[0],q[0],r[0]))),x1=Math.min(width-1,Math.max(p[0],q[0],r[0]))
  const y0=Math.max(0,Math.ceil(Math.min(p[1],q[1],r[1]))),y1=Math.min(height-1,Math.max(p[1],q[1],r[1]))
  for(let y=y0;y<=y1;y++){
   let u=((x0-p[0])*by-(y-p[1])*bx)/det,v=((y-p[1])*ax-(x0-p[0])*ay)/det
   for(let x=x0,i=y*width+x0;x<=x1;x++,i++,u+=by/det,v-=ay/det){
    if(u<-.0001||v<-.0001||u+v>1.0001)continue
    const w=1-u-v,z=p[2]*w+q[2]*u+r[2]*v
    if(z<=depth[i])continue
    depth[i]=z
    const k=p[3]*w+q[3]*u+r[3]*v,h=p[4]*w+q[4]*u+r[4]*v,j=i*4
    bytes[j]=color[0]*k+h;bytes[j+1]=color[1]*k+h;bytes[j+2]=color[2]*k+h+3;bytes[j+3]=255
   }
  }
 }
 const light=unit([-.5,-.65,1])
 function vertex(v,n){
  const facing=Math.max(0,dot(n,eye)),d=dot(n,light)
  const a=.58+.27*d+.18*facing+.11*n[2],b=48*Math.max(0,.52*d+.54*facing)**16+12*(1-facing)**4
  return [...project(v),a,b]
 }
 function surface(origin,axis,profile,segments=dual?18:28){
  const A=unit(axis),B=unit(cross(A,Math.abs(A[2])>.85?X:Z)),C=cross(A,B)
  const ring=Array.from({length:segments},(_,i)=>add(mul(B,cos(2*PI*i/segments)),mul(C,sin(2*PI*i/segments))))
  for(let j=1;j<profile.length;j++){
   const [l,r]=profile[j-1],[m,u,material]=profile[j],t=unit([m-l,r-u,0])
   const a=add(origin,mul(A,l)),b=add(origin,mul(A,m)),col=colors[material]
   let prev,next
   for(let i=0;i<=segments;i++){
    const dir=ring[i%segments],n=add(mul(dir,t[0]),mul(A,t[1]))
    const p=vertex(add(a,mul(dir,r)),n),q=vertex(add(b,mul(dir,u)),n)
    if(i){triangle(prev,p,q,col);triangle(prev,q,next,col)}
    prev=p;next=q
   }
  }
 }
 function bar(a,b,r,c,n=10){
  const dir=sub(b,a),len=hypot(...dir)
  surface(a,dir,[[0,0],[0,r,c],[len,r,c],[len,0,c]],n)
 }
 function robot(p,side,grip){
  const {base,axis,shoulder,elbow,wrist,R}=p,paint=3+side
  surface(base,Z,[[0,0],[0,93,1],[12,93,1],[18,86,2],[18,71,1],[37,71,5],[41,65,1],[74,65,0],[79,64,paint],[82,65,1],[118,59,0],[145,54,0],[150,0,0]])
  for(let j=0;j<6;j++){
   const a=add(base,[79*cos(j*PI/3),79*sin(j*PI/3),17])
   bar(a,add(a,[0,0,5]),5,1,6)
  }
  function bearing(a,r){
   const v=r/60
   surface(a,axis,[[-60,0],[-60,13,1],[-62,16,2],[-62,31,0],[-60,35,paint],[-58,41,1],[-55,53,2],[-49,59,0],[-30,60,0],[-27,60,1],[26,60,0],[31,60,5],[50,60,0],[56,53,0],[57,46,1],[61,41,paint],[62,29,2],[62,0,0]].map(([d,k,c])=>[d*v,k*v,c]))
  }
  bearing(shoulder,59);bearing(elbow,49)
  const upper=sub(elbow,shoulder),lower=sub(wrist,elbow)
  surface(shoulder,upper,[[29,51],[68,49,0],[72,47,1],[79,47,paint],[90,45,0],[246,36,0],[258,37,0],[264,36,5],[294,41,0]])
  surface(elbow,lower,[[22,41],[69,40,0],[73,39,1],[78,38,paint],[201,30,0],[206,30,1],[209,31,2],[249,31,0],[253,31,1],[258,30,paint],[292,28,0],[301,0,2]])
  const [A,B,C]=transpose(R)
  const at=(x,y=0,z=0)=>add(wrist,add(mul(A,x),add(mul(B,y),mul(C,z))))
  surface(wrist,A,[[-35,0],[-28,25,0],[-15,36,0],[7,38,0],[23,32,0],[27,31,2],[29,31,1],[36,32,paint],[39,32,1],[41,27,2],[67,27,1],[73,19,5],[73,0,1]])
  for(const k of [-1,1]){
   const w=k*(10+26*(1-grip))
   bar(at(65,0,0),at(65,k*41),11,1)
   bar(at(65,w),at(105,w+k*5),10,2,6)
   bar(at(105,w+k*5),at(125,w),9,1,6)
   bar(at(123,w),at(152,w),8,1,6)
   bar(at(140,w),at(149,w),9,paint,8)
  }
 }
 function line(points,color,weight=1,dash=[]){
  ctx.beginPath()
  for(const v of points){const p=project(v);ctx.lineTo(p[0],p[1])}
  ctx.setLineDash(dash.map(n=>n*ratio));ctx.strokeStyle=color;ctx.lineWidth=weight*ratio;ctx.stroke();ctx.setLineDash([])
 }
 function mark(v,color,radius,filled){
  const [x,y]=project(v)
  ctx.beginPath();ctx.arc(x,y,radius*ratio,0,2*PI);ctx.strokeStyle=color;ctx.lineWidth=1.4*ratio
  if(filled){ctx.fillStyle=color;ctx.fill()}else ctx.stroke()
 }
 function draw(arms,trace=[],axes=false){
  if(!setup())return
  const faint=dark()?'#acbdd324':'#172b431c'
  for(let i=-8;i<=8;i++){
   line([[-950,125*i,0],[950,125*i,0]],faint,.7)
   line([[125*i,-950,0],[125*i,950,0]],faint,.7)
  }
  for(const {pose} of arms){
   const [x,y]=project(pose.base)
   ctx.save();ctx.translate(x,y);ctx.scale(s,s*sin(elev))
   const shadow=ctx.createRadialGradient(0,0,40,0,0,215)
   shadow.addColorStop(0,'#0d182b70');shadow.addColorStop(1,'#0d182b00')
   ctx.fillStyle=shadow;ctx.fillRect(-215,-215,430,430);ctx.restore()
  }
  if(trace.length>1)line(trace,accent(0),1.5)
  arms.forEach(({pose,grip},i)=>robot(pose,i,grip))
  raster.putImageData(image,0,0);ctx.drawImage(layer,0,0)
  arms.forEach(({pose,target,error},i)=>{
   const a=pose.tcp,c=accent(dual?i:1)
   if(axes)transpose(pose.R).forEach((v,j)=>line([a,add(a,mul(v,74))],['#d46138','#399271','#5486de'][j],1.7))
   mark(a,c,dual?3:4,true);mark(a,c,dual?7:10,false)
   if(error){mark(target,'#dc6035',7,false);line([a,target],'#dc6035',1,[4,4])}
  })
 }
 return {draw,
  project:v=>project(v).slice(0,2).map(x=>x/ratio),
  // Keep the depth of the grabbed point fixed in the view plane.
  shift:(dx,dy)=>mul(sub(mul(right,dx),mul(up,dy)),ratio/s),
  orbit:(da,de)=>{az+=da;elev=clamp(elev+de,.08,1.32)},
  home:()=>{az=.58;elev=.39;span=1130;center=[180,0,254]},
  fit:(p,v)=>{
   const pts=[p.base,p.shoulder,p.elbow,p.wrist,p.tcp,v]
   const bounds=i=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))]
   center=X.map((_,i)=>bounds(i).reduce((a,b)=>a+b)/2)
   const w=canvas.clientWidth/(canvas.clientHeight||1)
   span=Math.max(880,...pts.map(a=>2*(hypot(...sub(a,center))+100)*Math.max(1,w)))
  }}
}
function controls(holder,params,change){
 holder.replaceChildren()
 return params.map(([name,min,max,unit,step=1],index)=>{
  const label=document.createElement('label'),el=document.createElement('input'),val=document.createElement('output')
  Object.assign(el,{type:'range',min,max,step})
  el.oninput=()=>change(index,Number(el.value))
  label.append(name,el,val);holder.append(label)
  return number=>{
   el.value=number
   val.textContent=Math.round(number)+unit
   el.setAttribute('aria-valuetext',val.textContent)
  }
 })
}
const panel=document.querySelector('#teleop')
if(panel){
 const $=s=>panel.querySelector(s),palms=$('#palms'),canvas=$('#arms'),view=viewport(canvas,true)
 const bases=[[-455,100,0],[455,100,0]]
 const initial=()=>[[-218,293,0,0,25],[212,355,0,0,46]]
 let values=initial(),poses=[],active=0,playing=false,visible=false,frame,last,elapsed=0
 const sides=[t('左手','Left'),t('右手','Right')]
 const ui=controls($('.hand-controls'),[
  [t('横向','Lateral'),-460,460,' mm'],[t('高度','Height'),50,600,' mm'],
  [t('前伸','Reach'),-160,235,' mm'],[t('转腕','Roll'),-60,60,'°'],
  [t('捏合','Pinch'),0,100,'%']
 ],(i,v)=>{play(false);values[active][i]=v;draw()})
 const coords=([x,z])=>[175+x*.275,257-(z-50)*.272]
 function hand(i){
  const [x,y]=coords(values[i]),sign=i===0?1:-1,c=accent(i)
  const grip=values[i][4]/100,roll=values[i][3]*.44
  // Wrist, four finger chains and a thumb. The thumb and index meet on pinch.
  const chain=(a,b)=>a.map(([x,y],j)=>[x+(b[j][0]-x)*grip,y+(b[j][1]-y)*grip])
  const points=[
   chain([[18,-10],[30,-26],[44,-33],[52,-44]],[[16,-14],[26,-29],[31,-36],[33,-44]]),
   chain([[14,-43],[16,-64],[21,-79],[24,-89]],[[14,-43],[18,-57],[27,-55],[33,-44]]),
   chain([[1,-48],[0,-70],[-1,-87],[-2,-98]],[[1,-48],[1,-65],[4,-72],[7,-76]]),
   chain([[-13,-44],[-18,-65],[-21,-79],[-23,-87]],[[-13,-44],[-17,-61],[-16,-66],[-14,-71]]),
   chain([[-24,-36],[-31,-51],[-37,-60],[-41,-66]],[[-24,-36],[-30,-50],[-29,-56],[-28,-59]])]
  let outline='',bones='',joints=''
  for(const line of points){
   const path='M'+line.map(v=>v.join(' ')).join('L')
   outline+='<path d="'+path+'" stroke-width="12" stroke-opacity=".13"/>'
   bones+='<path d="M0 0L'+path.slice(1)+'"/>'
   for(const [u,v] of line)joints+='<circle cx="'+u+'" cy="'+v+'" r="2.8"/>'
  }
  const selected=active===i,scale=1-.27*clamp((Math.abs(x-175)-99)/28,0,1)
  return '<g transform="translate('+x+' '+y+')" stroke="'+c+'" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
   '<path d="M-12 4L'+(-26*sign-16)+' 202h32L12 4M-13 18L13 18" stroke-width="1.4" opacity=".45"/>'+
   '<g transform="rotate('+roll+') scale('+(sign*scale)+' '+scale+')" stroke-width="1.6"><path d="M-13 0L-29 -36L-14 -49L0 -53L18 -48L25 -19L13 1Z" fill="'+c+'" fill-opacity=".07" stroke-opacity=".25"/>'+outline+bones+
   '<g fill="var(--sheet)">'+joints+'</g></g>'+
   '<circle r="11" fill="var(--sheet)" stroke-width="2"/><circle r="5" fill="'+c+'"/>'+
   (selected?'<circle r="17" stroke-dasharray="2 4"/>':'')+'</g>'
 }
 function draw(){
  const errors=[]
  const arms=values.map(([x,z,depth,roll,close],i)=>{
   const target=[x,-308-depth,z],R=rpy(roll*rad,55*rad,(i?-128:-52)*rad)
   const pose=inverse(target,R,bases[i],poses[i]?.q||[i?-2:-1,1,-1.5,0,.4,0])
   if(!pose.error)poses[i]=pose
   else errors.push(sides[i]+' · '+(pose.error==='joint'?t('关节限位','Joint limit'):t('超出范围','Out of reach'))+t(' · 相距 ',' · Gap ')+Math.round(hypot(...sub(poses[i].tcp,target)))+' mm')
   return {pose:poses[i],grip:close/100,error:pose.error,target}
  })
  const status=$('#reach'),msg=errors.join(' / ')||t('双臂目标均可达','Both targets reachable')
  if(status.textContent!==msg)status.textContent=msg
  status.dataset.limit=!!errors.length
  view.draw(arms)
  palms.innerHTML='<path d="M175 12V278" stroke="var(--line)" stroke-dasharray="3 5"/>'+hand(1-active)+hand(active)
  const sideInput=$('.hand-controls input')
  sideInput.min=active?12:-460;sideInput.max=active?460:-12
  ui.forEach((set,j)=>set(values[active][j]))
  for(const b of panel.querySelectorAll('[data-side]'))b.setAttribute('aria-pressed',String(Number(b.dataset.side)===active))
 }
 function tick(now){
  if(last)elapsed+=Math.min(now-last,90)
  last=now
  const u=elapsed/1300
  values=initial().map(([x,z],i)=>{
   const a=u+i*.68,m=i?1:-1
   return [x+62*m*sin(a),z+81*sin(a*1.55),36*sin(a*.92),27*sin(a),50-46*cos(a*1.55)]
  })
  draw();frame=requestAnimationFrame(tick)
 }
 function play(on){
  playing=on;last=0;cancelAnimationFrame(frame)
  $('.run').textContent=on?t('暂停','Pause')+' Ⅱ':t('演示','Play')+' ▷'
  if(visible&&playing&&!document.querySelector('dialog[open]'))frame=requestAnimationFrame(tick)
 }
 for(const b of panel.querySelectorAll('[data-side]'))b.onclick=()=>{play(false);active=Number(b.dataset.side);draw()}
 $('.run').onclick=()=>play(!playing)
 $('.zero').onclick=()=>{play(false);active=0;elapsed=0;values=initial();draw()}
 const point=e=>{const b=palms.getBoundingClientRect();return [(e.clientX-b.left)*350/b.width,(e.clientY-b.top)*290/b.height]}
 const drags=new Map()
 function move(e){
  const hit=drags.get(e.pointerId)
  if(!hit)return
  const [u,v]=point(e),[i,dx,dy]=hit
  values[i][0]=clamp((u-dx-175)/.275,i?12:-460,i?460:-12)
  values[i][1]=clamp((257-v+dy)/.272+50,50,600)
  draw()
 }
 palms.onpointerdown=e=>{
  if(e.button!==0)return
  play(false)
  const [x,y]=point(e),pos=values.map(coords),dist=pos.map(([u,v])=>hypot(u-x,v-y))
  active=dist[0]<dist[1]?0:1
  const [u,v]=pos[active],near=dist[active]<26
  drags.set(e.pointerId,[active,near?x-u:0,near?y-v:0])
  palms.setPointerCapture(e.pointerId);move(e)
 }
 palms.onpointermove=move
 palms.onlostpointercapture=e=>drags.delete(e.pointerId)
 new ResizeObserver(draw).observe(canvas)
 new MutationObserver(draw).observe(document.documentElement,{attributeFilter:['data-theme']})
 const monitor=new MutationObserver(()=>play(playing))
 document.querySelectorAll('dialog').forEach(d=>monitor.observe(d,{attributeFilter:['open']}))
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;play(playing)}).observe(panel)
 play(!matchMedia('(prefers-reduced-motion: reduce)').matches);draw()
}
const lab=document.querySelector('#kin-lab')
function prepare(){
 const $=s=>lab.querySelector(s)
 lab.innerHTML='<header><h2 id="kin-title">'+t('六轴运动学实验室','Six-axis kinematics lab')+'</h2><form method="dialog"><button autofocus>'+t('关闭','Close')+' ×</button></form></header>'+
  '<div class="lab-grid"><div><canvas id="kin-view" aria-label="'+t('可旋转的六轴机械臂，下方或右侧滑杆可调节位姿','Rotatable six-axis robot. Use the sliders to control the pose.')+'"></canvas>'+
  '<div class="lab-footer"><label><input type="checkbox" checked id="trace">'+t('末端轨迹','Tool path')+'</label><button id="clear">'+t('清空轨迹','Clear path')+'</button><button id="frame">'+t('适配视图','Fit view')+'</button><button id="home">'+t('重置','Reset')+' ↺</button></div>'+
  '<small>'+t('拖动橙色末端点改变位置，姿态保持不变。拖动空白处旋转视角。','Drag the orange tip to move the gripper at fixed orientation. Drag the background to orbit.')+'</small></div>'+
  '<div><div class="pick"><button id="joint">'+t('关节空间','Joint space')+'</button><button id="cart">'+t('笛卡尔空间','Cartesian space')+'</button></div>'+
  '<div class="sliders"></div><div id="kin-state" role="status"></div>'+
  '<div class="matrix-title"><span>'+t('末端相对于基座','Tool relative to base')+'</span><i>T<sub>0,6</sub> · mm</i></div><div class="matrix" aria-label="'+t('齐次变换矩阵','Homogeneous transform')+'"></div></div></div>'+
  '<small>'+t('示意机械臂。姿态采用滚转、俯仰、偏航角，旋转顺序为 Rz · Ry · Rx。此演示仅计算运动学，未检测碰撞。','Illustrative arm. Roll, pitch and yaw use Rz · Ry · Rx. This demo computes kinematics only, without collision checks.')+'</small>'
 const canvas=$('#kin-view'),view=viewport(canvas,false)
 const start=()=>forward([0,70,-97,0,36,0].map(k=>k*rad))
 let pose=start(),target=pose.tcp.slice(),orientation=angles(pose.R),error='',mode,fields,drag,trace=[pose.tcp]
 const names=[t('滚转','Roll'),t('俯仰','Pitch'),t('偏航','Yaw')]
 const cart=[['X',-760,760,' mm'],['Y',-760,760,' mm'],['Z',0,907,' mm'],...names.map(n=>[n,-180,180,'°'])]
 function render(){
  if(!lab.open)return
  view.draw([{pose,target,error,grip:.27}],$('#trace').checked?trace:[],true)
  const vals=mode==='joint'?pose.q.map(x=>x/rad):target.concat(orientation.map(a=>a/rad))
  fields.forEach((set,i)=>set(vals[i]))
  const state=$('#kin-state')
  const message=error?(error==='range'?t('超出工作空间','Out of reach'):t('关节超限','Joint limit'))+t(' · 保持原位',' · Holding pose'):
   (pose.tcp[2]<0?t('末端低于基座','Tip below base'):mode==='joint'?t('正运动学','Forward kinematics'):t('逆运动学 · 目标可达','Inverse kinematics · Reachable'))
  state.dataset.error=!!error||pose.tcp[2]<0
  if(state.textContent!==message)state.textContent=message
  const matrix=pose.R.map((r,i)=>[...r,pose.tcp[i]]).concat([[0,0,0,1]])
  $('.matrix').innerHTML=matrix.map((row,i)=>row.map((n,j)=>{
   const f=i===3?0:j===3?1:3
   return '<span>'+Number(n.toFixed(f)).toFixed(f)+'</span>'
  }).join('')).join('')
 }
 function adopt(result){
  error=result.error||''
  if(!error){
   pose=result
   if($('#trace').checked&&(!trace.length||hypot(...sub(trace.at(-1),pose.tcp))>.75)){
    trace.push(pose.tcp);if(trace.length>600)trace.shift()
   }
   if(!drag&&[pose.wrist,pose.elbow,pose.tcp].some(v=>{
    const [x,y]=view.project(v)
    return x<24||y<24||x>canvas.clientWidth-24||y>canvas.clientHeight-24
   }))view.fit(pose,pose.tcp)
  }
  render()
 }
 function solve(){adopt(inverse(target,rpy(...orientation),O,pose.q))}
 function change(i,v){
  if(mode==='joint'){
   const q=pose.q.slice();q[i]=v*rad
   const p=forward(q);target=p.tcp.slice();orientation=angles(p.R);adopt(p)
  }else{
   if(i<3)target[i]=v
   else orientation[i-3]=v*rad
   solve()
  }
 }
 function select(next){
  mode=next;error='';target=pose.tcp.slice();orientation=angles(pose.R)
  $('#cart').setAttribute('aria-pressed',mode==='cart')
  $('#joint').setAttribute('aria-pressed',mode==='joint')
  const options=mode==='cart'?cart:limits.map(([l,h],i)=>['J'+(i+1),l,h,'°'])
  fields=controls($('.sliders'),options,change)
  render()
 }
 $('#cart').onclick=()=>select('cart')
 $('#joint').onclick=()=>select('joint')
 $('#home').onclick=()=>{pose=start();trace=[pose.tcp];view.home();select('joint')}
 $('#trace').onchange=$('#clear').onclick=()=>{trace=[pose.tcp];render()}
 $('#frame').onclick=()=>{view.fit(pose,pose.tcp);render()}
 canvas.onpointerdown=e=>{
  if(e.button!==0||drag)return
  const r=canvas.getBoundingClientRect(),[u,v]=view.project(pose.tcp)
  const ik=hypot(e.clientX-r.left-u,e.clientY-r.top-v)<(e.pointerType==='touch'?34:24)
  if(ik)select('cart')
  drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,ik,start:pose.tcp}
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(drag.ik){
   target=add(drag.start,view.shift(dx,dy)).map((n,j)=>clamp(n,cart[j][1],cart[j][2]))
   solve()
  }else{
   view.orbit(-dx*.009,dy*.008)
   drag.x=e.clientX;drag.y=e.clientY;render()
  }
 }
 canvas.onlostpointercapture=()=>{drag=null}
 lab.onclose=()=>{drag=null}
 lab.onclick=e=>{
  const r=lab.getBoundingClientRect()
  if(e.target===lab&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))lab.close()
 }
 new ResizeObserver(render).observe(canvas)
 select('joint')
 return render
}
let renderLab
window.launchKinematics=()=>{
 if(!renderLab)renderLab=prepare()
 lab.showModal();lab.scrollTop=0;renderLab()
}
})()
