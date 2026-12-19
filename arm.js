// A schematic constant-curvature segment in a shallow axonometric projection.
const plate = document.getElementById('plate'), field = document.getElementById('drawing')
const control = document.getElementById('bend'), knob = document.getElementById('knob')
const rad = Math.PI / 180, o = [438,367], L = 368
const add = ([x,y],[u,v],k=1) => [x+u*k,y+v*k]
const xy = ([x,y]) => x.toFixed(2)+','+y.toFixed(2)
const path = (d,attr='') => '<path d="'+d+'" '+attr+'/>'
const line = (a,b,attr) => path('M'+xy(a)+'L'+xy(b),attr)
const circle = (p,r,attr='')=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'" '+attr+'/>'
const point = (a,f=1) => [o[0]-(1-Math.cos(a*f))*L/a, o[1]-Math.sin(a*f)*L/a]
const axis = a=>[-Math.sin(a),-Math.cos(a)]
const tip = a=>add(point(a),axis(a),55)
const label = (p,text)=>'<text x="'+p[0]+'" y="'+p[1]+'">'+text+'</text>'
const angles=[22,82,142,202,262,322].map(d=>rad*d)
function disc(p,a,r,h,kind=''){

 let s='<g transform="translate('+xy(p)+') rotate('+(-a/rad)+')">'
 const arc=(y,sw)=>'M'+(-r)+','+y+'a'+r+','+(r*.4)+' 0 0 '+sw+' '+(2*r)+',0'
 const rim = arc(0,0)+'v'+h+'a'+r+','+(r*.4)+' 0 0 1 '+(-2*r)+',0Z'
 s+=path(rim,'fill="var(--sheet)"')
 for(let j=0;j<=70;j++){
  let th=j*Math.PI/70,x=r*Math.cos(th), y=.4*r*Math.sin(th)
  s+=line([x,y],[x,y+h],'stroke-width="'+(.42+1.32*Math.pow((Math.cos(th-.44)+1)/2,4))+'"')
 }
 if(kind){
  for(let y of [2.5,5,h-5,h-2])s+=path(arc(y,0),'stroke-width="1.1"')
  if(kind==='lock'||kind==='base')s+=path(arc(7,0)+'v'+(h-14)+'a'+r+','+(r*.4)+' 0 0 1 '+(-2*r)+',0Z','fill="currentColor"')
 }
 s+='<g transform="scale(1 .4)">'+circle([0,0],r,'fill="var(--sheet)" stroke-width="2"')
 s+=circle([0,0],r-3)+circle([0,0],r*.32)+circle([0,0],r*.25,'fill="currentColor"')
 if(kind!=='tip'){
  for(let [j,t] of angles.entries()){
   let pos=[r*.7*Math.cos(t),-r*.7*Math.sin(t)]
   s+=circle(pos,j%2?3.5:6,'stroke-width="1.6" fill="currentColor"')
   if(j%2===0)s+=circle(pos,8)
  }
 }
 s+='</g></g>'
 return s
}
function paint(){
 const a=Number(control.value)*rad, end=tip(a), n=10
 let s='<g stroke-width=".78" stroke-dasharray="4 5" opacity=".6">'
 let orbit=''
 for(let i=61;i<=117;i++)orbit+=(i===61?'M':'L')+xy(tip(i*rad))
 s+=path(orbit)+line([o[0],216],[o[0],425])+line([348,386],[529,386])+'</g>'
 s+=disc(o,0,58,36,'base')
 const hole=(i,t)=>{
  let b=a*i/n, p=point(a,i/n)
  return add(add(p,[Math.cos(b),-Math.sin(b)],30*Math.cos(t)),axis(b),12*Math.sin(t))
 }
 for(let i=0;i<=n;i++){
  let p=point(a,i/n),b=a*i/n, lock=i===4||i===8
  if(i>0)s+=disc(p,b,lock?47:43,lock?21:10,lock?'lock':'')
  else s+=disc(p,0,46,11)
  if(i===n)break
  for(let j of [1,2,0,3,5,4]){
   let t=angles[j],u=hole(i,t),v=add(hole(i+1,t),axis(a*(i+1)/n),-6)
   s+=line(u,v,'stroke-width="'+(j%2?2.3:5.4)+'"')
   if(j%2===0)s+=line([u[0]-.65,u[1]],[v[0]-.65,v[1]],'stroke="var(--sheet)" stroke-width="1.2"')
  }
 }
 s+=disc(end,a,34,49,'tip')
 let c=point(a,.4),l=add(c,[-Math.cos(.4*a),Math.sin(.4*a)],43)
 s+=path('M'+xy(l)+'l-50,48H156','stroke-width=".85"')+circle(l,2.6,'fill="currentColor"')+label([156,l[1]+40],'Clutch')
 let w=hole(6,angles[0])
 s+=path('M'+xy(w)+'l42,-52h89','stroke-width=".85"')+circle(w,2.6,'fill="currentColor"')+label([w[0]+47,w[1]-60],'Tendon')
 s+=path('M'+xy(end)+'h-45','stroke="var(--orange)" stroke-width="1" stroke-dasharray="3 3"')
 field.innerHTML=s
 knob.setAttribute('transform','translate('+xy(add(end,[-48,0]))+')')
 document.querySelector('output').textContent=control.value+'°'
}
function move(e){
 let pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(plate.getScreenCTM().inverse())
 let closest=Infinity,k
 for(let i=61;i<=117;i++){
  const [x,y]=tip(i*rad),d=Math.hypot(x-48-pos.x,y-pos.y)
  if(d<closest){closest=d;k=i}
 }
 control.value=k;paint()
}
plate.onpointerdown=e=>{if(e.button!==0||!knob.contains(e.target))return;plate.setPointerCapture(e.pointerId);move(e)}
plate.onpointermove=e=>{if(plate.hasPointerCapture(e.pointerId))move(e)}
control.oninput=paint
document.getElementById('restore').onclick=()=>{control.value=87;paint()}
paint()
