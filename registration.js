(()=>{
// Point-pair registration on a synthetic object, all lengths in millimetres.
const vadd=(p,q)=>p.map((v,i)=>v+q[i])
const sub=(p,q)=>p.map((v,i)=>v-q[i])
const dot=(p,q)=>p.reduce((sum,x,i)=>sum+x*q[i],0)
const mult=(p,s)=>p.map(x=>x*s)
const mag=p=>Math.hypot(...p)
const unit=p=>mult(p,1/(mag(p)||1))
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const rotate=(r,p)=>r.map(row=>dot(row,p))
const apply=(t,p)=>vadd(rotate(t.r,p),t.o)
const centroid=ps=>mult(ps.reduce(vadd,[0,0,0]),1/ps.length)
const vertices=[]
for(let j=0;j<surfaceMesh.points.length;j+=3)vertices.push(surfaceMesh.points.slice(j,j+3).map(v=>v/100))
const triangles=surfaceMesh.faces
function surface(pt){
 let id=0,d=Infinity
 for(let i=0;i<vertices.length;i++){
  const dx=pt[0]-vertices[i][0],dy=pt[1]-vertices[i][1],dz=pt[2]-vertices[i][2]
  const dist=dx*dx+dy*dy+dz*dz
  if(dist<d){id=i;d=dist}
 }
 return vertices[id]
}
function quaternion([w,x,y,z]){
 return [[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)],
 [2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)],
 [2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]]
}
// Symmetric Jacobi diagonalization of Horn's 4 x 4 matrix.
function largestEigenvector(matrix){
 const eigen=Array.from({length:4},(_,i)=>[0,1,2,3].map(j=>Number(i===j)))
 function turn(rows,p,q,a,b){
  for(const row of rows){
   const u=row[p],v=row[q]
   row[p]=a*u-b*v;row[q]=b*u+a*v
  }
 }
 for(let iter=0;iter<60;iter++){
  let p=0,q=1
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)
   if(Math.abs(matrix[i][j])>Math.abs(matrix[p][q])){p=i;q=j}
  if(Math.abs(matrix[p][q])<1e-10)break
  const phi=.5*Math.atan2(2*matrix[p][q],matrix[q][q]-matrix[p][p])
  const a=Math.cos(phi),b=Math.sin(phi)
  turn(matrix,p,q,a,b);turn(eigen,p,q,a,b)
  const u=matrix[p],v=matrix[q]
  matrix[p]=sub(mult(u,a),mult(v,b))
  matrix[q]=vadd(mult(u,b),mult(v,a))
 }
 const i=[0,1,2,3].reduce((best,j)=>matrix[j][j]>matrix[best][best]?j:best)
 return unit(eigen.map(row=>row[i]))
}
function fit(model,probe){
 if(model.length<3)return null
 const m=centroid(model),n=centroid(probe)
 const a=model.map(p=>sub(p,m)),b=probe.map(p=>sub(p,n))
 const axis=unit(a.reduce((x,y)=>mag(x)>mag(y)?x:y))
 if(!a.some(v=>mag(cross(v,axis))>1))return null
 const [[A,B,C],[D,E,F],[G,H,I]]=[0,1,2].map(i=>[0,1,2].map(j=>a.reduce((s,v,k)=>s+v[i]*b[k][j],0)))
 const r=quaternion(largestEigenvector([[A+E+I,F-H,G-C,B-D],
 [F-H,A-E-I,B+D,C+G],[G-C,B+D,E-A-I,F+H],[B-D,C+G,F+H,I-A-E]]))
 return {r,o:sub(n,rotate(r,m))}
}
const truth={r:quaternion(unit([1,.08,-.09,.14])),o:[19,-12,30]}
const target=surface([193,19,36])
const examples={
 cluster:[[-210,57,27],[-191,44,26],[-184,23,15],[-180,-25,23],[-155,-16,23],[-147,9,25]].map(surface),
 spread:[[-210,57,27],[-180,-25,23],[-90,6,12],[30,-8,7],[151,12,19],[198,-19,36]].map(surface)
}
// Repeatable synthetic probe perturbations. Both presets use the same six vectors.
function noise(i){
 return [.72*Math.sin(1.37*i+.32),.72*Math.cos(2.41*i+.23),.72*Math.sin(3.85*i+.9)]
}
const errorAt=(tf,p)=>mag(sub(apply(tf,p),apply(truth,p)))
function solve(points){
 const measurements=points.map((p,i)=>vadd(apply(truth,p),noise(i)))
 const tf=fit(points,measurements)
 if(!tf)return null
 const rms=Math.sqrt(points.reduce((s,p,i)=>s+mag(sub(apply(tf,p),measurements[i]))**2,0)/points.length)
 return {tf,rms,distance:errorAt(tf,target)}
}
// The visible surface is rasterized into a depth buffer. Picking inverts the
// same orthographic camera, so a click always lands on the visible side.
const panel=document.getElementById('registration')
const canvas=panel.querySelector('#surface'),ctx=canvas.getContext('2d')
const en=document.documentElement.lang==='en',t=(a,b)=>en?b:a
const get=sel=>panel.querySelector(sel)
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const normals=vertices.map(()=>[0,0,0])
const neighbors=vertices.map(()=>[])
for(let i=0;i<triangles.length;i+=3){
 const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
 const n=unit(cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[a])))
 for(const j of [a,b,c])normals[j]=vadd(normals[j],n)
 neighbors[a].push(b);neighbors[b].push(c);neighbors[c].push(a)
}
const shade=normals.map((n,i)=>{
 normals[i]=unit(n)
 const lap=centroid(neighbors[i].map(j=>unit(sub(vertices[j],vertices[i]))))
 return clamp(.98-.95*dot(lap,normals[i]),.66,1.05)
})
const light=unit([-.35,.79,.68])
const palette=[[89,155,196],[132,194,195],[242,221,168],[239,162,98],[214,94,56]]
function tint(err){
 const i=clamp(Math.floor(err),0,3),f=clamp(err-i,0,1)
 return palette[i].map((a,j)=>a*(1-f)+palette[i+1][j]*f)
}
let roll=.12,tilt=-.11,yaw=0,scale,ox,oy,ratio,camera,buffer,depth,width,height
let points=examples.cluster.slice(),pattern='cluster',answer,frame=0
const screen=p=>{
 const [x,y,z]=rotate(camera,p)
 return [ox+scale*x,oy-scale*y,z]
}
function draw(){
 frame=0
 const rect=canvas.getBoundingClientRect()
 if(rect.width===0)return
 width=Math.round(rect.width*Math.min(2.2,Math.max(1.6,devicePixelRatio)))
 ratio=width/rect.width;height=Math.round(rect.height*ratio)
 if(!buffer||width!==canvas.width||height!==canvas.height){
  canvas.width=width;canvas.height=height;buffer=ctx.createImageData(width,height);depth=new Float32Array(width*height)
 }
 const dark=document.documentElement.dataset.theme==='dark'
 const useColor=get('#heat').checked&&answer
 get('.reg-key').hidden=!useColor
 const c=Math.cos(roll),s=Math.sin(roll),v=Math.cos(yaw),u=Math.sin(yaw),a=Math.cos(tilt),b=Math.sin(tilt)
 camera=[[a*v,a*u*s-b*c,a*u*c+b*s],[b*v,b*u*s+a*c,b*u*c-a*s],[-u,v*s,v*c]]
 const model=vertices.map(p=>rotate(camera,p))
 const xs=model.map(p=>p[0]),ys=model.map(p=>p[1])
 const l=Math.min(...xs),r=Math.max(...xs),top=Math.max(...ys),bottom=Math.min(...ys)
 scale=Math.min(width*.885/(r-l),(height-48*ratio)/(top-bottom),width/438)
 ox=(width-scale*(l+r))/2;oy=(height-10*ratio+scale*(top+bottom))/2
 const projected=model.map(([x,y,z])=>[ox+scale*x,oy-scale*y,z])
 const colors=normals.map((n,i)=>{
  const normal=rotate(camera,n)
  const d=dot(normal,light),shine=clamp(normal[2],0,1)
  const factor=(.66+.29*d+.14*shine)*shade[i]
  const specular=26*Math.max(0,d*.55+shine*.5)**12+16*(1-shine)**2
  const base=useColor?tint(errorAt(answer.tf,vertices[i])):[241,221,189]
  return base.map((color,k)=>color*factor+specular+(k===2?11:5))
 })
 const pixels=buffer.data
 depth.fill(-Infinity);pixels.fill(0)
 for(let j=0;j<triangles.length;j+=3){
  const i=triangles[j],k=triangles[j+1],h=triangles[j+2]
  const [x0,y0,z0]=projected[i],[x1,y1,z1]=projected[k],[x2,y2,z2]=projected[h]
  const ax=x1-x0,ay=y1-y0,bx=x2-x0,by=y2-y0,det=ax*by-bx*ay
  if(det>=-1e-6)continue
  const minX=Math.max(0,Math.floor(Math.min(x0,x1,x2))),maxX=Math.min(width-1,Math.ceil(Math.max(x0,x1,x2)))
  const minY=Math.max(0,Math.floor(Math.min(y0,y1,y2))),maxY=Math.min(height-1,Math.ceil(Math.max(y0,y1,y2)))
  const f0=colors[i],f1=colors[k],f2=colors[h]
  for(let y=minY;y<=maxY;y++){
   let m=((minX+.5-x0)*by-(y+.5-y0)*bx)/det,n=((y+.5-y0)*ax-(minX+.5-x0)*ay)/det
   for(let x=minX,q=y*width+minX;x<=maxX;x++,q++,m+=by/det,n-=ay/det){
    if(m<0||n<0||m+n>1)continue
    const w=1-m-n,z=w*z0+m*z1+n*z2
    if(z<=depth[q])continue
    depth[q]=z
    const p=q*4
    for(let channel=0;channel<3;channel++)pixels[p+channel]=w*f0[channel]+m*f1[channel]+n*f2[channel]
    pixels[p+3]=255
   }
  }
 }
 ctx.putImageData(buffer,0,0)
 ctx.save();ctx.scale(ratio,ratio)
 const ink=dark?'#e9f3ff':'#152c4a'
 function circle(x,y,r,col,fill=false,thickness=1.5){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.lineWidth=thickness
  if(fill){ctx.fillStyle=col;ctx.fill()}else{ctx.strokeStyle=col;ctx.stroke()}
 }
 function path(pts,color,stroke){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
  ctx.strokeStyle=color;ctx.lineWidth=stroke;ctx.stroke()
 }
 for(const p of points){
  const [u,v,w]=screen(p),x=u/ratio,y=v/ratio,back=depth[Math.round(v)*width+Math.round(u)]>w+1.7
  ctx.globalAlpha=back?.54:1
  if(back)ctx.setLineDash([2,2])
  circle(x,y,4.9,'#102b45',true)
  circle(x,y,3.4,'white',!back)
  ctx.globalAlpha=1;ctx.setLineDash([])
 }
 const [tx,ty]=screen(target),x=tx/ratio,y=ty/ratio
 const w=width/ratio,h=height/ratio
 const sign=y<h*.53?1:-1,sy=clamp(y+sign*54,20,h-23)
 const sx=x-30
 path([[x,y],[sx,sy],[sx-16,sy]],'#f7f8f3',2.8)
 path([[x,y],[sx,sy],[sx-16,sy]],'#1c304a',1)
 ctx.font='500 12px -apple-system,Arial,sans-serif';ctx.textAlign='right';ctx.textBaseline='middle'
 ctx.strokeStyle=dark?'#1d262d':'#eef1ef';ctx.lineWidth=3
 ctx.strokeText(t('目标','Target'),sx-20,sy);ctx.fillStyle=ink;ctx.fillText(t('目标','Target'),sx-20,sy)
 circle(x,y,7.5,'white',false,4);circle(x,y,7.5,'#102b45',false,2)
 for(const color of ['white','#102b45']){
  const stroke=color==='white'?3.3:1.45
  path([[x-11,y],[x+11,y]],color,stroke);path([[x,y-11],[x,y+11]],color,stroke)
 }
 ctx.restore()
}
function redraw(){if(!frame)frame=requestAnimationFrame(draw)}
function pick(e){
 const rect=canvas.getBoundingClientRect()
 const x=Math.floor((e.clientX-rect.left)*ratio),y=Math.floor((e.clientY-rect.top)*ratio)
 if(x<0||x>=width||y<0||y>=height)return
 const z=depth[y*width+x]
 if(!Number.isFinite(z))return
 const view=[(x+.5-ox)/scale,(oy-y-.5)/scale,z]
 return [0,1,2].map(j=>dot(camera.map(row=>row[j]),view))
}
const presets=Array.from(panel.querySelectorAll('[data-type]'))
const say=message=>get('.reg-answer').textContent=message
function update(){
 answer=solve(points)
 panel.querySelector('#sample-n').textContent=points.length
 get('#fit-mm').textContent=answer?answer.rms.toFixed(2):'—'
 get('#target-mm').textContent=answer?answer.distance.toFixed(2):'—'
 get('#undo-point').disabled=get('#clear-points').disabled=!points.length
 get('#heat').disabled=!answer
 for(const b of presets)b.setAttribute('aria-pressed',String(pattern===b.dataset.type))
 if(!answer){
  if(points.length>=3)say(t('这些点几乎排成了一条线。试着在侧面再加一点。','The points are almost collinear. Try a point off the line.'))
  else say(t('请在不同位置取至少三个不共线的点。还需要 '+(3-points.length)+' 个。','Pick three non-collinear points. '+(3-points.length)+' more needed.'))
 }else if(pattern==='cluster'){
  say(t('六个点都在左侧。即使采样点贴合得很好，右侧目标也会因微小的角度偏差而错位。试试「分散取点」。','All six samples lie on the left. A small angular error shifts the distant target, even with a close fit here. Try “Spread out”.'))
 }else if(pattern==='spread'){
  say(t('仍然是六个点。采样点拟合误差略有增加，但远处的目标点误差从 '+solve(examples.cluster).distance.toFixed(2)+' mm 降到了 '+answer.distance.toFixed(2)+' mm。','The same six offsets now give a slightly larger fit error, yet the target error drops from '+solve(examples.cluster).distance.toFixed(2)+' to '+answer.distance.toFixed(2)+' mm.'))
 }else{
  say(t('试着在骨面上换个区域补点，比较两种误差如何变化。旋转后，背面的采样点会变淡。','Add a point in another region and compare the two errors. Samples on the far side fade as you rotate.'))
 }
 redraw()
}
function resetView(){roll=.12;tilt=-.11;yaw=0;redraw()}
function add(p){
 if(!p){say(t('请直接点在股骨表面。','Click directly on the bone surface.'));return}
 if(mag(sub(target,p))<10){say(t('十字附近留作独立验证，请换一个位置。','The crosshair is reserved for evaluation. Pick another spot.'));return}
 if(points.some(q=>mag(sub(p,q))<5)){say(t('这里已取过点了，请稍微移开。','That point is already sampled. Move a little farther away.'));return}
 if(points.length>=24){say(t('已取 24 个点。可以撤销或清空后重试。','24 samples collected. Undo or clear to try again.'));return}
 points.push(p);pattern='custom';update()
}
for(const b of presets)b.onclick=()=>{
 pattern=b.dataset.type
 points=pattern==='custom'?[]:examples[pattern].slice()
 resetView();update()
}
get('#clear-points').onclick=()=>{points=[];pattern='custom';update()}
get('#undo-point').onclick=()=>{points.pop();pattern='custom';update()}
get('#view-home').onclick=resetView
get('#heat').onchange=redraw
let drag
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,roll,yaw,moved:false}
 canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<5)return
 drag.moved=true;canvas.style.cursor='grabbing'
 roll=drag.roll+dy*.022
 yaw=clamp(drag.yaw+dx*.006,-.96,.96)
 redraw()
}
canvas.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 if(!drag.moved)add(pick(e))
 drag=null;canvas.style.cursor=''
}
canvas.onlostpointercapture=()=>{drag=null;canvas.style.cursor=''}
canvas.onkeydown=e=>{
 if(e.key==='ArrowDown'||e.key==='ArrowUp')roll+=e.key==='ArrowUp'?-.16:.16
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw=clamp(yaw+(e.key==='ArrowRight'?.12:-.12),-.96,.96)
 else if(e.key===' '||e.key==='Enter'){
  const p=examples.spread.concat(examples.cluster).find(p=>points.every(q=>mag(sub(p,q))>=5))
  if(p)add(p);else say(t('示例点已用完，可清空后重试。','All example points are selected. Clear to restart.'))
 }else return
 e.preventDefault();redraw()
}
new ResizeObserver(redraw).observe(canvas)
new MutationObserver(redraw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
update()
})()
