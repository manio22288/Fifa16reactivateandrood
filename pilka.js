// Piłka 5 na 5 w przeglądarce. Start: node pilka.js
const http = require('http'), crypto = require('crypto');

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<title>Piłka online</title><style>body{margin:0;background:#0b1a2b;overflow:hidden;font:bold 18px system-ui;color:#fff;touch-action:none;user-select:none}
canvas{display:block}#hud{position:fixed;top:6px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#10132bdd;border-bottom:3px solid #0f8;border-radius:6px;padding:4px 14px}
#menu{position:fixed;inset:0;z-index:9;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;background:#0b1a2bee}#menu button{width:220px;padding:14px;font:bold 20px system-ui;color:#fff;background:#1d6b3a;border:3px solid #0f8;border-radius:10px}
#joy,.b{position:fixed;border-radius:50%;touch-action:none;-webkit-touch-callout:none}
#joy{left:24px;bottom:22px;width:130px;height:130px;background:#0006;border:3px solid #fff8}
#knob{position:absolute;left:35px;top:35px;width:60px;height:60px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#eee,#667);box-shadow:0 4px 8px #000a;pointer-events:none}
.b{width:56px;height:56px;display:grid;place-items:center;text-align:center;font-size:10px;line-height:1.1;background:#000a;border:3px solid;box-shadow:0 4px 8px #0008}
.b:active{filter:brightness(2.2);transform:scale(.93)}
#p{right:78px;bottom:8px;border-color:#3d6}#s{right:12px;bottom:76px;border-color:#f45}#xb{right:146px;bottom:76px;border-color:#39f}#yb{right:78px;bottom:140px;border-color:#fc3}
#press{right:12px;bottom:8px;border-color:#e77}#press:active{background:#a22}#rt{right:12px;bottom:184px;border-color:#fa0}#r{right:146px;bottom:184px;border-color:#ddd}
</style>
<canvas id="c"></canvas><div id="hud">Wybierz poziom</div><div id="menu"><button onclick="go(1)">ŁATWY</button><button onclick="go(2)">ŚREDNI</button><button onclick="go(3)">TRUDNY</button></div>
<div id="joy"><div id="knob"></div></div><div class="b" id="p">A<br>PODAJ<br>ODBIÓR</div><div class="b" id="s">B<br>STRZAŁ<br>BLOK</div><div class="b" id="xb">X<br>WRZUTKA</div><div class="b" id="yb">Y<br>PROSTOP.</div><div class="b" id="rt">RT<br>SPRINT</div><div class="b" id="r">ZMIANA<br>GRACZA</div><div class="b" id="press">PRESSING</div>
<script>
const c=document.getElementById('c'),g=c.getContext('2d'),hud=document.getElementById('hud');
const FIELD_H=88.4, MID=FIELD_H/2;
// Procedural 3D footballers, projected into cached transparent sprites.
const modelCache=new Map(), MODEL_SCALE=43, FOOT_X=56, FOOT_Y=102;
const skins=['#dca47c','#a96d49','#794a34','#efbd96','#c08760','#925b40'];
const hairs=['#30221b','#1c1917','#51352a','#34251c','#70472c','#231c18'];
function modelSprite(team,keeper,variant,dir,phase,dive,lean,cheer=false,action=""){
  const key=[team,keeper,variant,dir,phase,dive,lean,cheer,action].join('/');
  if(modelCache.has(key)){const cached=modelCache.get(key);modelCache.delete(key);modelCache.set(key,cached);return cached}
  const s=surface(112,128),ctx=s.getContext('2d'),faces=[];
  const yaw=dir*Math.PI/4,cy=Math.cos(yaw),sy=Math.sin(yaw);
  const skin=skins[variant%skins.length],hair=hairs[variant%hairs.length];
  const shirt=team?'#ffffff':'#f51d35';
  const trim=team?'#e1e4e6':'#dc1028',shorts=shirt,sock=shirt;
  const tilt=dive>=0?lean*Math.sin(Math.PI*(dive+1)/7)*1.38:0;
  const ct=Math.cos(tilt),st=Math.sin(tilt);
  function transform(v){
    let [x,y,z]=v;
    if(phase>=0&&dive<0&&!cheer){
      const upper=Math.max(0,z-.94);
      x+=upper*(.085+.025*Math.cos(phase*Math.PI/3));
      z+=.018*(1-Math.cos(phase*Math.PI/3))*Math.min(1,Math.max(0,(z-.4)/.6));
    }
    if(dive>=0){const h=z-.87,yy=y*ct-h*st;z=.87+y*st+h*ct-.15*Math.abs(st);y=yy}
    return [x*cy-y*sy,x*sy+y*cy,z];
  }
  function project(v){return [FOOT_X+v[0]*MODEL_SCALE,FOOT_Y+(v[1]*.48-v[2]*.94)*MODEL_SCALE]}
  function face(points,normal,color){
    const w=points.map(transform);
    // Rotate normals without the positional pivot used for vertices.
    let nx=normal[0],ny=normal[1],nz=normal[2];
    if(dive>=0){const a=ny*ct-nz*st;nz=ny*st+nz*ct;ny=a}
    const xx=nx*cy-ny*sy,yy=nx*sy+ny*cy;
    const light=Math.max(0,xx*-.36+yy*-.54+nz*.76);
    const shade=.55+.49*light;
    const rgb=parseInt(color.slice(1),16);
    const col='rgb('+[rgb>>16,(rgb>>8)&255,rgb&255].map(c=>Math.min(255,Math.round(c*shade+5))).join(',')+')';
    const depth=w.reduce((a,v)=>a-v[1]*.89+v[2]*.45,0)/w.length;
    faces.push({p:w.map(project),depth,col});
  }
  const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function oval(c,rx,ry,rz,col,rows=7,segs=10,cap=1){
    const point=(v,a)=>[c[0]+rx*Math.cos(v)*Math.cos(a),c[1]+ry*Math.cos(v)*Math.sin(a),c[2]+rz*Math.sin(v)];
    for(let j=0;j<rows;j++){
      const v0=-Math.PI/2+Math.PI*j/rows,v1=-Math.PI/2+Math.PI*(j+1)/rows;
      if(v1<Math.PI/2-Math.PI*cap)continue;
      for(let k=0;k<segs;k++){
        const a=k*Math.PI*2/segs,b=(k+1)*Math.PI*2/segs,m=(a+b)/2,v=(v0+v1)/2;
        const n=unit([Math.cos(v)*Math.cos(m)/rx,Math.cos(v)*Math.sin(m)/ry,Math.sin(v)/rz]);
        face([point(v0,a),point(v0,b),point(v1,b),point(v1,a)],n,col);
      }
    }
  }
  function limb(a,b,r0,r1,col,segs=8){
    const axis=unit(b.map((v,i)=>v-a[i])),u=unit(cross(axis,Math.abs(axis[2])>.85?[1,0,0]:[0,0,1])),v=cross(axis,u);
    const normal=t=>u.map((x,i)=>x*Math.cos(t)+v[i]*Math.sin(t));
    const pt=(c,r,n)=>c.map((x,i)=>x+r*n[i]);
    for(let k=0;k<segs;k++){
      const t=k*2*Math.PI/segs,q=(k+1)*2*Math.PI/segs;
      face([pt(a,r0,normal(t)),pt(a,r0,normal(q)),pt(b,r1,normal(q)),pt(b,r1,normal(t))],normal((t+q)/2),col);
    }
  }
  // Torso, neck, head, hair and facial features.
  oval([0,0,1.22],.145,.225,.33,shirt,8,12);
  oval([0,0,.96],.14,.185,.135,shorts);
  limb([0,0,1.48],[0,0,1.59],.072,.067,skin);
  oval([.005,0,1.70],.115,.098,.155,skin,8,12);
  oval([-.018,0,1.77],.116,.104,.104,hair,7,12,.56);
  oval([.116,0,1.70],.035,.035,.043,skin,5,8);
  for(const n of [-1,1]){
    oval([-.01,n*.099,1.70],.032,.024,.048,skin,5,7);
    oval([.101,n*.045,1.735],.016,.016,.012,'#302820',4,6);
  }
  const wave=phase<0?0:Math.sin(phase*Math.PI/6),lift=phase<0?0:Math.cos(phase*Math.PI/6);
  const actionAmt=action?Math.sin((Number(action.slice(-1))+1)*Math.PI/5):0;
  const armAmt=action.startsWith("tap")?actionAmt*.2:actionAmt;
  for(const n of [-1,1]){
    const tap=action.startsWith('tap')&&n===(action[3]==='L'?-1:1)?actionAmt*.32:0;
    const kickLeg=action.startsWith('kick')&&n===1?actionAmt:tap;
    const block=action.startsWith('block')&&n===-1?actionAmt:0;
    const step=wave*n,up=Math.max(0,lift*n)*(.035+Math.abs(wave)*.15);
    const hip=[0,n*.103,.95+Math.abs(wave)*.015],knee=[step*.27+kickLeg*.30+block*.18,n*.11,.52+up*.65+kickLeg*.08],
      ankle=[step*.37-.035+kickLeg*.65+block*.29,n*.115,.105+up+kickLeg*.20];
    const thighEnd=hip.map((x,i)=>x+(knee[i]-x)*.58);
    limb(hip,thighEnd,.104,.087,shorts);
    limb(thighEnd,knee,.077,.066,skin);
    oval(knee,.065,.065,.065,skin,5,8);
    const sockTop=knee.map((x,i)=>x+(ankle[i]-x)*.29);
    limb(knee,sockTop,.062,.067,skin);limb(sockTop,ankle,.067,.042,sock);
    oval([ankle[0]+.064,ankle[1],ankle[2]-.033],.132,.061,.063,'#272b30',5,9);
    oval([ankle[0]+.064,ankle[1],ankle[2]-.077],.12,.059,.022,'#a5a9a2',4,8);
    const shoulder=[0,n*.195,1.43];
    const elbow=cheer?[.02,n*.32,1.79]:dive>=0?[.10,n*.35,1.56]:[-step*.23-n*armAmt*.10,n*(.245+armAmt*.06),1.17];
    const hand=cheer?[.02,n*.40,2.13]:dive>=0?[.19,n*.40,1.78]:[-step*.34+.06-n*armAmt*.16,n*(.23+armAmt*.10),1.02];
    const sleeve=shoulder.map((x,i)=>x+(elbow[i]-x)*.52);
    limb(shoulder,sleeve,.086,.073,shirt);limb(sleeve,elbow,.062,.052,skin);
    oval(elbow,.052,.052,.052,skin,4,7);
    limb(elbow,hand,.055,.038,skin);
    oval(hand,.05,.043,.066,keeper?'#dce1dc':skin,5,7);
  }
  // Narrow collar and sleeve accents.
  oval([0,0,1.51],.089,.112,.025,trim,4,10);
  if(false)for(const n of [-1,1]){
    limb([.10,n*.085,1.43],[.125,n*.085,1.12],.018,.016,trim,5);
  }
  faces.sort((a,b)=>a.depth-b.depth);
  for(const f of faces){
    ctx.beginPath();f.p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    ctx.fillStyle=f.col;ctx.strokeStyle=f.col;ctx.lineWidth=.48;ctx.fill();ctx.stroke();
  }
  if(modelCache.size>=1800)modelCache.delete(modelCache.keys().next().value);
  modelCache.set(key,s);return s;
}

// Build expensive model poses during idle time. Rendering uses the nearest cached pose.
const warmPoses=[],spriteJobs=new Map();
for(const phase of [-1,0,3,6,9])for(let dir=0;dir<8;dir++)for(let team=0;team<2;team++){
  for(let variant=0;variant<3;variant++)warmPoses.push([team,false,variant,dir,phase,-1,0]);
  warmPoses.push([team,true,team?2:0,dir,phase,-1,0]);
}
// Preload foot-contact poses alongside the running cycle.
for(let team=0;team<2;team++)for(let variant=0;variant<3;variant++)for(let dir=0;dir<8;dir++)
  for(const foot of ['L','R'])for(const frame of [1,3])warmPoses.push([team,false,variant,dir,-1,-1,0,false,'tap'+foot+frame]);
let warmIndex=0,warmPending=false;
const poseKey=(team,keeper,variant,dir,phase,dive,lean,cheer=false,action="")=>
  [team,keeper,variant,dir,phase,dive,lean,cheer,action].join('/');
function scheduleWarm(){
  if(warmPending||(!spriteJobs.size&&warmIndex>=warmPoses.length))return;
  warmPending=true;
  if(typeof requestIdleCallback==='function')requestIdleCallback(warmModels,{timeout:2500});
  else if(typeof setTimeout==='function')setTimeout(()=>warmModels(null),180);
}
function warmModels(deadline){
  warmPending=false;
  if(!deadline||deadline.timeRemaining()>6){
    if(spriteJobs.size){
      const [key,args]=spriteJobs.entries().next().value;spriteJobs.delete(key);modelSprite(...args);
    }else if(warmIndex<warmPoses.length)modelSprite(...warmPoses[warmIndex++]);
  }
  scheduleWarm();
}
function fastSprite(team,keeper,variant,dir,phase,dive,lean,cheer=false,action=""){
  const args=[team,keeper,variant,dir,phase,dive,lean,cheer,action],key=poseKey(...args);
  if(modelCache.has(key))return modelSprite(...args);
  const baseArgs=[team,keeper,variant,dir,-1,-1,0],baseKey=poseKey(...baseArgs);
  if(!modelCache.has(baseKey)&&!spriteJobs.has(baseKey)&&spriteJobs.size<96)spriteJobs.set(baseKey,baseArgs);
  if(!spriteJobs.has(key)){
    if(spriteJobs.size>=96)spriteJobs.delete(spriteJobs.keys().next().value);
    spriteJobs.set(key,args);scheduleWarm();
  }
  if(action&&dive<0){
    for(const frame of [1,3,0,2]){
      const cached=modelCache.get(poseKey(team,keeper,variant,dir,-1,-1,0,false,action.slice(0,-1)+frame));
      if(cached)return cached;
    }
  }
  // Nearby gait frames are preferable to building geometry in the render loop.
  if(dive<0&&phase>=0){
    for(let d=1;d<=6;d++)for(const p of [(phase+d)%12,(phase-d+12)%12]){
      const cached=modelCache.get(poseKey(team,keeper,variant,dir,p,-1,0));
      if(cached)return cached;
    }
  }
  for(const d of [dir,(dir+1)%8,(dir+7)%8]){
    const cached=modelCache.get(poseKey(team,keeper,variant,d,-1,-1,0));
    if(cached)return cached;
  }
  return baseSprites[team*2+(keeper?1:0)];
}
// Seed four basic silhouettes before the match starts.
const baseSprites=[];
for(let t=0;t<2;t++)for(const keeper of [false,true])baseSprites.push(modelSprite(t,keeper,0,0,-1,-1,0));
scheduleWarm();

// Cached surface textures and sprites. Generated once with a fixed seed.
let seed=73291;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function surface(w,h){const s=document.createElement('canvas');s.width=w;s.height=h;return s}
const grass=surface(2048,1160),gc=grass.getContext('2d');
for(let i=0;i<16;i++){gc.fillStyle=i%2?'#347b36':'#408a40';gc.fillRect(i*128,0,129,1160)}
// Small patches break up the mowing stripes without moving between frames.
for(let i=0;i<9500;i++){
  gc.fillStyle=rnd()<.5?'rgba(15,57,20,.075)':'rgba(167,189,78,.075)';
  gc.fillRect(rnd()*2048,rnd()*1160,2+rnd()*17,1+rnd()*5);
}
const blades=['#569947','#479342','#286b30','#65a24c','#397e35','#789e51'];
for(let j=0;j<blades.length;j++){
  gc.beginPath();gc.strokeStyle=blades[j];gc.lineWidth=.85;
  for(let i=0;i<21000;i++){
    const x=rnd()*2048,y=rnd()*1160,l=1+rnd()*3;
    gc.moveTo(x,y);gc.lineTo(x+(rnd()-.55)*2,y-l);
  }gc.stroke();
}
const sun=gc.createLinearGradient(0,0,1700,1160);
sun.addColorStop(0,'rgba(255,230,155,.10)');sun.addColorStop(.55,'rgba(255,255,255,0)');sun.addColorStop(1,'rgba(18,39,26,.10)');
gc.fillStyle=sun;gc.fillRect(0,0,2048,1160);
const stands=surface(512,72),st=stands.getContext('2d');
st.fillStyle='#253240';st.fillRect(0,0,512,72);
const coats=['#83929b','#b6a48b','#677e8f','#ac7360','#b6b9aa','#586b78'];
for(let row=0;row<8;row++){
  st.fillStyle='#344452';st.fillRect(0,row*9+7,512,2);
  for(let x=0;x<512;x+=5){
    st.fillStyle=coats[Math.floor(rnd()*coats.length)];st.fillRect(x+rnd(),row*9+3,2.7,4);
    st.fillStyle='#b49b84';st.fillRect(x+1,row*9+1,1.8,2);
  }
}
const shade=surface(96,48),sh=shade.getContext('2d');
const sg=sh.createRadialGradient(48,24,3,48,24,46);
sg.addColorStop(0,'rgba(12,24,12,.46)');sg.addColorStop(.58,'rgba(12,24,12,.24)');sg.addColorStop(1,'rgba(12,24,12,0)');
sh.save();sh.translate(48,24);sh.scale(1,.5);sh.translate(-48,-24);sh.fillStyle=sg;sh.fillRect(0,-24,96,96);sh.restore();
const cloth=surface(64,64),cc=cloth.getContext('2d');
for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  cc.fillStyle='rgba(0,0,0,'+((x+y)%4===0?.19:.035)+')';cc.fillRect(x,y,1,1);
}
const fabric=g.createPattern(cloth,'repeat');
// Build a stitched football from the faces of a truncated icosahedron.
const phi=(1+Math.sqrt(5))/2,verts=[];
for(const a of [-1,1])for(const b of [-phi,phi])verts.push([0,a,b],[a,b,0],[b,0,a]);
const norm=v=>{const d=Math.hypot(...v);return v.map(n=>n/d)};
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const vd=(a,b)=>Math.hypot(...sub(a,b));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const edges=verts.map((a,i)=>verts.map((b,j)=>j!==i&&Math.abs(vd(a,b)-2)<.01?j:-1).filter(j=>j>=0));
const cut=(i,j)=>norm(verts[i].map((v,k)=>(2*v+verts[j][k])/3));
const panels=[];
for(let i=0;i<12;i++){
  const axis=norm(verts[i]),ref=norm(sub(verts[edges[i][0]],verts[i]));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const v=norm(cross(axis,ref)),u=norm(cross(v,axis));
  const ns=[...edges[i]].sort((a,b)=>Math.atan2(dot(verts[a],v),dot(verts[a],u))-Math.atan2(dot(verts[b],v),dot(verts[b],u)));
  panels.push({v:ns.map(j=>cut(i,j)),dark:true});
}
for(let i=0;i<12;i++)for(const j of edges[i])if(j>i)for(const k of edges[j])if(k>j&&edges[i].includes(k))
  panels.push({v:[cut(i,j),cut(j,i),cut(j,k),cut(k,j),cut(k,i),cut(i,k)],dark:false});
const balls=[];
for(let frame=0;frame<24;frame++){
  const s=surface(96,96),b=s.getContext('2d'),ang=frame*Math.PI/12;
  const rot=v=>{const x=v[0]*Math.cos(ang)+v[2]*Math.sin(ang),z=-v[0]*Math.sin(ang)+v[2]*Math.cos(ang);return[x,v[1]*.94-z*.342,v[1]*.342+z*.94]};
  b.beginPath();b.arc(48,48,44,0,Math.PI*2);b.clip();b.fillStyle='#eee9da';b.fillRect(0,0,96,96);
  const faces=panels.map(p=>({v:p.v.map(rot),dark:p.dark})).map(p=>({...p,z:p.v.reduce((s,v)=>s+v[2],0)/p.v.length})).filter(p=>p.z>0).sort((a,b)=>a.z-b.z);
  for(const p of faces){b.beginPath();p.v.forEach((v,i)=>i?b.lineTo(48+44*v[0],48-44*v[1]):b.moveTo(48+44*v[0],48-44*v[1]));b.closePath();b.fillStyle=p.dark?'#28343a':'#eee9da';b.fill();b.strokeStyle='#65706b';b.lineWidth=1.5;b.stroke()}
  const light=b.createRadialGradient(30,24,3,48,48,53);light.addColorStop(0,'rgba(255,255,255,.55)');light.addColorStop(.5,'rgba(255,255,255,0)');light.addColorStop(1,'rgba(20,29,25,.58)');b.fillStyle=light;b.fillRect(0,0,96,96);balls.push(s);
}


let last=[],id,side=0,S,keys={},touch={x:0,y:0},change=false,sprint=false,pressing=false,F={},pow=0,charge=null,pad=[];
const KEYS={KeyJ:'pass',KeyK:'shoot',KeyL:'lob',KeyI:'thru'};
// bez piłki akcja od razu; z piłką ładujemy siłę do 1,5 s i wykonujemy po puszczeniu
function down(k){if(S&&S.has)charge={k,t:performance.now()};else{F[k]=true;pow=0}}
function up(k){if(charge&&charge.k==k){F[k]=true;pow=Math.min(1,(performance.now()-charge.t)/500);charge=null}}
const CLUB=['BARCELONA','MADRYT'],NAMES=[['Vidal','Serra','Puig','Ferrer','Roca','Soler','Pons','Riera','Bosch','Costa','Mas'],['García','Romero','Navarro','Molina','Ortega','Rubio','Castro','Vega','Ramos','Gil','Cruz']];
let es;function go(l){document.getElementById('menu').remove();hud.textContent='Łączenie...';es=new EventSource('/stream?lvl='+l);
es.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){id=m.id;return}if(m.wait){hud.textContent='Szukam przeciwnika... '+m.wait+' s';return}recordState(m);S=m;side=m.side};
es.onerror=()=>{es.close();hud.textContent='Koniec połączenia. Odśwież stronę.'}}
onkeydown=e=>{if(e.code==='Space')e.preventDefault();keys[e.code]=1;if(!e.repeat){if(KEYS[e.code])down(KEYS[e.code]);if(e.code=='KeyQ')change=true}};onkeyup=e=>{keys[e.code]=0;if(KEYS[e.code])up(KEYS[e.code])};
const el=n=>document.getElementById(n),J=el('joy');
const K=el('knob');
function move(e){const b=J.getBoundingClientRect();let x=(e.clientX-b.x-b.width/2)/45,y=(e.clientY-b.y-b.height/2)/45;const d=Math.max(1,Math.hypot(x,y));touch={x:x/d,y:y/d};const q=Math.round(Math.atan2(touch.y,touch.x)/(Math.PI/16))*Math.PI/16,r=Math.min(1,Math.hypot(touch.x,touch.y));touch={x:Math.cos(q)*r,y:Math.sin(q)*r};K.style.transform='translate('+touch.x*40+'px,'+touch.y*40+'px)'}
J.onpointerdown=e=>{J.setPointerCapture(e.pointerId);move(e)};J.onpointermove=e=>{if(J.hasPointerCapture(e.pointerId))move(e)};
J.onpointerup=J.onpointercancel=()=>{touch={x:0,y:0};K.style.transform=''};
for(const[n,k]of[['p','pass'],['s','shoot'],['xb','lob'],['yb','thru']]){const b=el(n);b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);down(k)};b.onpointerup=b.onpointercancel=()=>up(k)}
el('r').onpointerdown=()=>change=true;
const pressButton=el('press');
pressButton.onpointerdown=e=>{pressButton.setPointerCapture(e.pointerId);pressing=true};
pressButton.onpointerup=pressButton.onpointercancel=pressButton.onlostpointercapture=()=>pressing=false;
onblur=()=>{pressing=false;sprint=false;keys={};touch={x:0,y:0};K.style.transform=''};
const RT=el('rt');RT.onpointerdown=e=>{RT.setPointerCapture(e.pointerId);sprint=true};RT.onpointerup=RT.onpointercancel=()=>sprint=false;
setInterval(()=>{if(!id)return;
let x=touch.x+((keys.KeyD||keys.ArrowRight)?1:0)-((keys.KeyA||keys.ArrowLeft)?1:0),y=touch.y+((keys.KeyS||keys.ArrowDown)?1:0)-((keys.KeyW||keys.ArrowUp)?1:0);
const p=navigator.getGamepads()[0];
if(p){if(Math.hypot(p.axes[0],p.axes[1])>.2){x=p.axes[0];y=p.axes[1]}const b=i=>p.buttons[i]&&p.buttons[i].pressed;['pass','shoot','lob','thru'].forEach((k,i)=>{if(b(i)&&!pad[i])down(k);if(!b(i)&&pad[i])up(k)});if(b(4)&&!pad[4])change=true;pad=[0,1,2,3,4,5].map(b)}
fetch('/in',{method:'POST',body:JSON.stringify({id,x:side?-x:x,y,change,...F,pow,pr:pressing||!!keys.Space||!!(p&&p.buttons[5]&&p.buttons[5].pressed),sp:sprint||!!keys.ShiftLeft||!!(p&&p.buttons[7]&&p.buttons[7].pressed)})});F={};change=false},60);
// Buffer network updates and interpolate the scene at display refresh rate.
const snapshots=[];
function recordState(m){
  snapshots.push({m,t:performance.now()});
  if(snapshots.length>8)snapshots.shift();
}
function sceneState(){
  if(snapshots.length<2)return S;
  const at=performance.now()-65;
  let a=snapshots[0],b=snapshots[snapshots.length-1];
  for(let i=1;i<snapshots.length;i++)if(snapshots[i].t>=at){a=snapshots[i-1];b=snapshots[i];break}
  const f=Math.max(0,Math.min(1,(at-a.t)/Math.max(1,b.t-a.t)));
  const mix=(x,y)=>x+(y-x)*f;
  const point=(p,q,limit)=>Math.hypot(p[0]-q[0],p[1]-q[1])>limit?q:[mix(p[0],q[0]),mix(p[1],q[1])];
  if(!a.m.p||!b.m.p||a.m.side!==b.m.side)return S;
  return {...S,p:b.m.p.map((p,i)=>point(a.m.p[i],p,8)),b:point(a.m.b,b.m.b,14),
    z:mix(a.m.z,b.m.z),rot:mix(a.m.rot||0,b.m.rot||0)};
}
let nextFrame=0;
// Smooth, damped camera movement with a small dead zone.
let camera=null;
function followBall(bx,by){
  const now=performance.now(),limit=(v,a,b)=>Math.max(a,Math.min(b,v));
  if(!camera||camera.side!==side){
    camera={x:limit(bx,31,89),y:by,v:0,ball:bx,ballV:0,now,side};return camera;
  }
  const dt=limit((now-camera.now)/1000,.001,.05);camera.now=now;
  const raw=limit((bx-camera.ball)/dt,-65,65);
  camera.ballV+=(raw-camera.ballV)*(1-Math.exp(-7*dt));
  camera.ball=bx;
  const target=limit(bx+camera.ballV*.12,31,89),error=target-camera.x;
  const drift=Math.sign(error)*Math.max(0,Math.abs(error)-2.5);
  camera.v=limit(camera.v+(11*drift-6.6*camera.v)*dt,-30,30);
  camera.x=limit(camera.x+camera.v*dt,31,89);
  const ey=by-camera.y;
  camera.y+=Math.sign(ey)*Math.max(0,Math.abs(ey)-8)*(1-Math.exp(-2.2*dt));
  return camera;
}
function draw(stamp){
  requestAnimationFrame(draw);
  const now=typeof stamp==='number'?stamp:performance.now();
  if(now<nextFrame-.6)return;
  if(now-nextFrame>100)nextFrame=now;
  nextFrame+=1000/60;
  const W=innerWidth,H=innerHeight;if(c.width!==W||c.height!==H){c.width=W;c.height=H}if(!S||W<1||H<1)return;const R=sceneState();
const bx=side?120-R.b[0]:R.b[0],cameraView=followBall(bx,R.b[1]),cam=cameraView.x;
const panY=Math.max(-.035,Math.min(.035,(MID-cameraView.y)/FIELD_H*.13))*H;
// wyższa kamera: mniejsze skrócenie perspektywy
const P=(x,y)=>{const k=.8+.2*y/FIELD_H,u=W/(74*1.2);return[W/2+(x-cam)*u*k,H*.2117+panY+y*Math.min(u*.95,H*.0118*68/FIELD_H/1.2)*(.9+.1*y/FIELD_H),u*k]};
const path=(pts,close)=>{g.beginPath();pts.forEach((q,i)=>{const[a,b]=P(q[0],q[1]);i?g.lineTo(a,b):g.moveTo(a,b)});if(close)g.closePath()};
const fill=(pts,col)=>{path(pts,1);g.fillStyle=col;g.fill()};
const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
const arc=(x,y,r,a,b)=>{path([...Array(41)].map((_,i)=>{const t=a+(b-a)*i/40;return[x+r*Math.cos(t),y+r*Math.sin(t)]}));g.stroke()};
g.fillStyle='#161b33';g.fillRect(0,0,W,H);
const top=P(0,0)[1];
for(let x=0;x<W;x+=512)g.drawImage(stands,x,top-74);
g.fillStyle='#192e37';g.fillRect(0,top-3,W,3);
fill(rect(-30,-4,150,FIELD_H+22),'#30753a');fill(rect(-2,-3.4,122,-.8),'#397c68');
// Project cached turf in shallow strips to follow the pitch perspective.
g.save();path(rect(0,0,120,FIELD_H),1);g.clip();
for(let r=0;r<48;r++){
  const y0=r*FIELD_H/48,y1=(r+1)*FIELD_H/48,mid=(y0+y1)/2;
  const left=P(0,mid)[0],right=P(120,mid)[0],topY=P(0,y0)[1],botY=P(0,y1)[1];
  g.drawImage(grass,0,r*1160/48,2048,1160/48,left,topY,right-left,botY-topY+.65);
}g.restore();
g.strokeStyle='#fff';g.lineWidth=2;
[[0,0,120,FIELD_H],[0,MID-24,16.5,MID+24],[103.5,MID-24,120,MID+24],
 [0,MID-14.66,5.5,MID+14.66],[114.5,MID-14.66,120,MID+14.66]].forEach(r=>{path(rect(...r),1);g.stroke()});
path([[60,0],[60,FIELD_H]]);g.stroke();
arc(60,MID,9.15,0,Math.PI*2);
const A=Math.acos(5.5/9.15);arc(11,MID,9.15,-A,A);arc(109,MID,9.15,Math.PI-A,Math.PI+A);
arc(0,0,1,0,Math.PI/2);arc(120,0,1,Math.PI/2,Math.PI);arc(120,FIELD_H,1,Math.PI,Math.PI*1.5);arc(0,FIELD_H,1,Math.PI*1.5,Math.PI*2);
[11,60,109].forEach(x=>{const[a,b]=P(x,MID);g.fillStyle='#fff';g.beginPath();g.arc(a,b,2.5,0,7);g.fill()});
const clampNet=v=>Math.max(0,Math.min(1,v));
// Goal frames and woven netting.
for(const[line,back]of[[0,-4],[120,124]]){
  const up=(x,y,h)=>{
    const net=R.net,goal=side?1-(net?.side??-10):(net?.side??-10);
    if(net&&goal===(line===0?0:1)){
      const depth=clampNet((x-line)/(back-line));
      const d=Math.pow((y-net.y)/3,2)+Math.pow((h-net.z)/2.3,2);
      x+=Math.sign(back-line)*depth*Math.exp(-d)*1.25*Math.exp(-net.t*1.4)*Math.cos(net.t*11);
    }
    const[a,b,u]=P(x,y);return[a,b-h*u];
  };
  const seg=(a,b)=>{g.moveTo(...a);g.lineTo(...b)};
  const lo=MID-7.32,hi=MID+7.32;
  g.strokeStyle='rgba(236,245,232,.62)';g.lineWidth=.85;g.beginPath();
  for(let n=0;n<=24;n++){
    const y=lo+(hi-lo)*n/24;
    seg(up(line,y,4.88),up(back,y,3.6));seg(up(back,y,3.6),up(back,y,0));
  }
  for(let n=0;n<=8;n++){
    const h=3.6*n/8;seg(up(back,lo,h),up(back,hi,h));
    for(const y of [lo,hi])seg(up(line,y,4.88*n/8),up(back,y,h));
  }
  for(let n=1;n<8;n++){
    const k=n/8,x=line+(back-line)*k,h=4.88+(3.6-4.88)*k;
    seg(up(x,lo,h),up(x,hi,h));
    for(const y of [lo,hi])seg(up(x,y,0),up(x,y,h));
  }
  g.stroke();g.beginPath();g.strokeStyle='#f0f1e8';g.lineWidth=3;
  for(const y of [lo,hi]){seg(up(line,y,0),up(line,y,4.88));seg(up(line,y,4.88),up(back,y,3.6))}
  seg(up(line,lo,4.88),up(line,hi,4.88));g.stroke();
}
R.p.map((p,i)=>[p,i]).sort((a,b)=>a[0][1]-b[0][1]).forEach(([p,i])=>{
  const [x,y,z]=P(side?120-p[0]:p[0],p[1]),u=z*.86,team=i<11?0:1,keeper=i%11===0;
  g.drawImage(shade,x-u*1.35,y-u*.45,u*2.7,u*.95);
  if(i===R.me){g.strokeStyle='#ffdc4a';g.lineWidth=2;g.beginPath();g.ellipse(x,y,u*1.15,u*.43,0,0,Math.PI*2);g.stroke()}
  const wx=side?120-p[0]:p[0],now=performance.now();
  const o=last[i]||(last[i]={x:wx,y:p[1],ph:0,t:0,a:(team^side)?Math.PI:0,candidate:null,since:0});
  const mx=wx-o.x,my=p[1]-o.y,dd=Math.hypot(mx,my);
  if(dd>4){o.x=wx;o.y=p[1];o.candidate=null;o.t=0}
  else if(dd>.12){
    o.ph+=dd*1.3;o.t=now;o.x=wx;o.y=p[1];
    const angle=Math.atan2(my,mx),q=Math.PI/4,facing=((Math.round(angle/q)%8+8)%8)*q;
    const diff=Math.abs(Math.atan2(Math.sin(angle-o.a),Math.cos(angle-o.a)));
    if(facing===o.a||diff<Math.PI/8+(i===R.me&&R.own===i?.055:.10))o.candidate=null;
    else if(o.candidate!==facing){o.candidate=facing;o.since=now}
  }
  if(o.candidate!==null&&now-o.since>=(i===R.me&&R.own===i?45:90)&&now-o.t<160){o.a=o.candidate;o.candidate=null}
  const dir=Math.round(o.a/(Math.PI/4))%8,phase=now-o.t<160?(o.ph*3)%12:-1;
  const act=(R.an||[]).find(a=>a[0]===i);
  const touch=R.touch&&R.touch.i===i?R.touch:null;
  const action=act?act[1]+Math.min(3,Math.max(0,Math.floor((act[2]||0)*4))):
    touch?'tap'+(touch.foot<0?'L':'R')+Math.min(3,Math.floor(touch.age/.045)) : '';
  const dv=(R.dv||[]).find(d=>d.i===i);
  const dive=dv?Math.min(5,Math.floor(dv.t/dv.duration*6)):-1;
  const lean=dv?(dv.dir*Math.cos(dir*Math.PI/4)<0?-1:1):0;

  const scale=u*1.85/MODEL_SCALE;
  const drawPose=(sprite,alpha)=>{g.globalAlpha=alpha;g.drawImage(sprite,x-FOOT_X*scale,y-FOOT_Y*scale,sprite.width*scale,sprite.height*scale);g.globalAlpha=1};
  if(phase<0||dive>=0||action||R.cheer===i){
    drawPose(fastSprite(team,keeper,i%3,dir,(action||phase<0)?-1:Math.round(phase/3)*3%12,dive,lean,R.cheer===i,action),1);
  }else{
    const low=Math.floor(phase/3)*3,high=(low+3)%12,blend=(phase-low)/3;
    drawPose(fastSprite(team,keeper,i%3,dir,low,-1,0),1);
    if(blend>.04)drawPose(fastSprite(team,keeper,i%3,dir,high,-1,0),blend);
  }
});
g.textAlign='center';g.font='bold 11px system-ui';
if(R.sel){const f=charge?Math.min(1,(performance.now()-charge.t)/500):0;
// lewa ramka: Twoja drużyna, prawa: rywal; między gałką a przyciskami
const bw=Math.max(96,Math.min(160,(W-372)/2)),low=W>560?H-48:H-300;
[[side,W>560?166:8],[1-side,W>560?W-198-bw:W-bw-8]].forEach(([tm,bx0],n)=>{const i=R.own>=0&&(R.own<11?0:1)==tm?R.own:R.sel[tm];
g.fillStyle='#000b';g.fillRect(bx0,low,bw,40);g.fillStyle=tm?'#ffffff':'#f51d35';g.fillRect(bx0,low,bw,3);
g.textAlign='center';g.fillStyle='#fff';g.font='bold 12px system-ui';g.fillText(i%11+1+'. '+NAMES[tm][i%11],bx0+bw/2,low+17,bw-6);
g.font='10px system-ui';g.fillStyle='#bbb';if(n){g.fillText(CLUB[tm],bx0+bw/2,low+32,bw-6)}else{g.fillStyle='#444';g.fillRect(bx0+8,low+26,bw-16,8);g.fillStyle=f<.5?'#3d6':f<.85?'#fc3':'#f45';g.fillRect(bx0+8,low+26,(bw-16)*f,8)}})}
const[a,b,u]=P(bx,R.b[1]);
const lift=R.z*u*.8,ballY=b-lift-u*.38;
g.drawImage(shade,a-u*.85,b-u*.25,u*1.7,u*.55);
const roll=Math.floor((R.rot||0)*balls.length/(Math.PI*2))%balls.length;
g.drawImage(balls[(roll+balls.length)%balls.length],a-u*.35,ballY-u*.35,u*.70,u*.70);
const sc=side?[R.sc[1],R.sc[0]]:R.sc;
const done=R.half==2&&R.t<=0,min=Math.floor((R.half-1)*45+(120-Math.max(0,R.t))*45/120);
hud.textContent=CLUB[side]+' '+sc[0]+' : '+sc[1]+' '+CLUB[1-side]+'  |  '+(done?'KONIEC (odśwież)':R.br?'PRZERWA':R.info?R.info:min+"' • "+R.half+' połowa')}
draw();
</script>`;

const N = 11, W = 120, H = 88.4, PLAY_RATE = .78;
// ustawienie 4-4-2
const HOME = [[3,34],[22,10],[19,26],[19,42],[22,58],[38,10],[35,27],[35,41],[38,58],[50,29],[47,40]];
HOME.forEach((h, i) => { if (i) h[0] *= W/105; h[1] *= H/68; });
// poziomy komputera: szybkość, błąd podań, ilu presuje, odbiór, zasięg, zasięg bramkarza, czas z piłką, odległość strzału
const LV = {
  1: { speed: .76, miss: 18, press: 1, steal: .2, out: .7, gk: .7, hold: 2.6, under: 1.2, shot: 17 },
  2: { speed: .93, miss: 10, press: 1, steal: .7, out: 1.15, gk: 1.1, hold: 1.8, under: .65, shot: 20 },
  3: { speed: 1.04, miss: 6, press: 2, steal: 1.15, out: 1.45, gk: 1.35, hold: 1.4, under: .4, shot: 22 }
};
const lv = (m, t) => LV[m.lv[t]];
// 32 kierunki róży wiatrów
function snap(x, y) { const a = Math.round(Math.atan2(y, x)/(Math.PI/16))*Math.PI/16; return [Math.cos(a), Math.sin(a)]; }
const users = new Map(); let waiting = null;
const matches = new Set();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const send = (u, m) => u.res.write('data: ' + JSON.stringify(m) + '\n\n');
const team = i => i < N ? 0 : 1;
const mates = t => [...Array(N-1)].map((_, k) => t*N + k + 1);
const receivers = t => Array.from({length:N},(_,k)=>t*N+k);

function kickoff(m,chosen=null){
  m.p=[...HOME.map(h=>[...h]),...HOME.map(h=>[W-h[0],h[1]])];
  const t=chosen===null?Math.floor(Math.random()*2):chosen;
  if(m.firstTeam===undefined)m.firstTeam=t;
  const dir=t?-1:1,center=[W/2,H/2],k=t*N+10,r=t*N+9;
  // Keep the remaining players on their own half, outside the center circle.
  m.p.forEach((p,i)=>{
    const a=team(i),sign=a?-1:1;
    if(i===k||i===r)return;
    if((p[0]-W/2)*sign>0)p[0]=W/2-sign*1.2;
    const dx=p[0]-W/2,dy=p[1]-H/2,d=Math.hypot(dx,dy);
    if(d<9.3){p[0]=W/2-sign*9.3;p[1]=clamp(H/2+dy,0,H)}
  });
  m.p[k]=[...center];m.p[r]=[W/2-dir*9.15,H/2];
  m.p[k].h=t?Math.PI:0;m.p[k].dir=[dir,0];
  m.p[r].h=t?Math.PI:0;m.p[r].dir=[dir,0];
  m.b=[...center];m.v=[0,0];m.own=k;m.last=t;m.cool=0;m.z=0;m.vz=0;
  m.set=null;m.dives=[null,null];m.attempt=[-1,-1];m.shotId=0;
  m.aiTime=0;m.shapeCache=null;m.pressWait=0;m.pressPlan=null;m.lastPress=[];m.spin=0;m.rot=0;
  m.hold=0;m.passFlight=null;m.dribblePhase=0;m.celebrate=null;m.netPulse=null;
  m.leadOwner=-1;m.ballLead=.32;m.lastKicker=-1;
  m.sel[t]=k;m.lock[t]=0;m.ko={team:t,i:k,receiver:r,left:10,elapsed:0};
}
function start(a, b) {
  const m = { u: [a, b], sc: [0,0], t: 120, half: 1, br: 0, sel: [N-2, 2*N-2], lock: [0,0], anim: {}, cd: [0,0] };
  const lvl = (a && a.lvl) || (b && b.lvl) || 3; m.lv = [lvl, lvl];
  kickoff(m);
  [a, b].forEach((u, side) => { if (u) { u.match = m; u.side = side; } });
  matches.add(m);
}
function kick(m, tx, ty, speed) {
  if(m.own>=0)m.lastKicker=m.own;
  m.passFlight=null;
  m.carry=null;
  m.z=0;m.vz=0;
  if(m.own>=0&&m.own%N===0)m.dives[team(m.own)]=null;
  const d = Math.hypot(tx-m.b[0], ty-m.b[1]) || 1;
  m.noTouch=m.own;m.noTouchTime=.22;m.shotId++; m.spin=clamp((ty-m.b[1])/(Math.abs(tx-m.b[0])+2),-1,1)*5; speed *= .88;
  m.v = [(tx-m.b[0])/d*speed, (ty-m.b[1])/d*speed];
  m.last = team(m.own < 0 ? 0 : m.own); m.own = -1; m.cool = .07; m.to = null;
}
// zawodnik najbliżej kierunku gałki (null, gdy gałka puszczona)
function aim(m, i) {
  const t = team(i), u = m.u[t];
  if (!u) return null;
  const len = Math.hypot(u.in.x, u.in.y);
  if (len < .3) return null;
  let best = null, score = -1e9;
  for (const j of receivers(t)) {
    if (j === i) continue;
    const dx = m.p[j][0]-m.p[i][0], dy = m.p[j][1]-m.p[i][1], d = Math.hypot(dx, dy) || 1;
    const sc = (dx*u.in.x + dy*u.in.y)/(d*len)*100 - d*.4;
    if (sc > score) { score = sc; best = j; }
  }
  return best;
}

// ile miejsca ma linia podania: odległość najbliższego rywala od odcinka a-b
function lane(m, a, b, t) {
  const dx = b[0]-a[0], dy = b[1]-a[1], l = dx*dx+dy*dy || 1;
  return Math.min(...mates(1-t).map(j => { const k = clamp(((m.p[j][0]-a[0])*dx + (m.p[j][1]-a[1])*dy)/l, .1, 1); return dist(m.p[j], [a[0]+dx*k, a[1]+dy*k]); }));
}
function bestMate(m, i) {
  const t = team(i), dir = t ? -1 : 1, from = m.p[i];
  let best, score = -1e9;
  for (const j of receivers(t)) {
    if (j === i) continue;
    const d = dist(from, m.p[j]), free = Math.min(...mates(1-t).map(o => dist(m.p[o], m.p[j])));
    const sc = (m.p[j][0]-from[0])*dir*1.65 + Math.min(free, 10)*1.6 + Math.min(lane(m, from, m.p[j], t), 6)*4 - Math.abs(d-17)*.7 - (j === m.prev ? 12 : 0) - (j%N===0?10:0);
    if (sc > score) { score = sc; best = j; }
  }
  return best;
}
const power = u => u ? .9 + 1.1*(u.in.pow || 0) : 1;
function guidePass(m,i,height=0){
  // Constant horizontal speed throughout a pass.
  const speed=clamp(Math.hypot(...m.v)||20,20,35);
  m.passFlight={i,t:0,speed,duration:Math.max(.14,dist(m.b,m.p[i])/speed),height};
  m.z=m.vz=0;
}
function attachBall(m,i,dt){
  const p=m.p[i],dir=p.dir||[Math.cos(p.h||0),Math.sin(p.h||0)],speed=p.s||0;
  const u=m.sel[team(i)]===i?m.u[team(i)]:null,sprint=!!(u&&u.in.sp&&speed>3);
  if(m.carry?.i!==i)m.carry={i,sprint:false,phase:0,foot:1,tapWait:0,touch:null,sprintTime:0};
  const carry=m.carry;
  carry.phase+=speed*dt*5;
  carry.tapWait=Math.max(0,(carry.tapWait||0)-dt);
  if(carry.touch){carry.touch.age+=dt;if(carry.touch.age>=.18)carry.touch=null}
  function tap(){carry.foot=-carry.foot;carry.touch={i,foot:carry.foot,age:0}}
  if(!sprint||dt===0){
    // Immediate foot response on a direction change.
    const side=Math.sin(carry.phase)*Math.min(.022,speed*.002);
    const front=.13+Math.min(.07,speed*.005);
    m.b=[clamp(p[0]+dir[0]*front-dir[1]*side,0,W),clamp(p[1]+dir[1]*front+dir[0]*side,0,H)];
    m.v=[dir[0]*speed,dir[1]*speed];m.z=0;m.vz=0;m.spin=0;
    carry.sprint=false;carry.sprintTime=0;
    if(dt>0&&speed>1&&carry.tapWait<=0){tap();carry.tapWait=clamp(.24-speed*.009,.11,.24)}
    return;
  }
  // One short push every 0.7 real seconds. The runner catches the ball
  // before the next touch, including when the running direction changes.
  const period=.7,first=!carry.sprint;
  if(first){carry.sprint=true;carry.sprintTime=0;tap()}
  else {
    carry.sprintTime+=dt/PLAY_RATE;
    if(carry.sprintTime>=period){carry.sprintTime%=period;tap()}
  }
  const phase=carry.sprintTime/period,arc=Math.sin(Math.PI*phase);
  const front=.17+1.44*arc,side=carry.foot*.025*(1-arc);
  m.b=[clamp(p[0]+dir[0]*front-dir[1]*side,0,W),clamp(p[1]+dir[1]*front+dir[0]*side,0,H)];
  const relative=1.44*Math.PI*Math.cos(Math.PI*phase)/(period*PLAY_RATE);
  m.v=[dir[0]*(speed+relative),dir[1]*(speed+relative)];
  m.z=.045*arc;m.vz=0;m.spin=0;
}
function passTo(m, i, k = 1) {
  const t=team(i),best=aim(m,i)??bestMate(m,i);
  const q=m.p[best],distance=dist(m.b,q),lead=clamp(distance/27,0,.8);
  const dir=q.dir||[t?-1:1,0],speed=q.s||0;
  const tx=clamp(q[0]+dir[0]*speed*lead,0,W),ty=clamp(q[1]+dir[1]*speed*lead,0,H);
  const miss=m.u[t]?0:lv(m,t).miss*.65;
  kick(m,tx+(Math.random()-.5)*miss,ty+(Math.random()-.5)*miss,clamp(distance*1.05+9,14,48)*k);
  m.prev=i;m.to=best;m.sel[t]=best;m.lock[t]=1;guidePass(m,best);
}
// wrzutka (górą) i podanie prostopadłe (przed biegnącego)
function special(m, i, high, k = 1) {
  const t = team(i), dir = t ? -1 : 1;
  const best = aim(m, i) ?? mates(t).filter(j => j !== i).sort((a, b) => (m.p[b][0]-m.p[a][0])*dir)[0];
  const tx = clamp(m.p[best][0] + dir*(high ? 4 : 13), 2, W-2), ty = m.p[best][1];
  const d = Math.hypot(tx-m.b[0], ty-m.b[1]);
  kick(m, tx, ty, k*(high ? clamp(d*.85, 15, 60) : clamp(d*1.1, 30, 60)));
  if (high) { m.vz = clamp(d*.5, 9, 22); m.cool = .25; }
  m.to = best; m.sel[t] = best; m.lock[t] = 2;guidePass(m,best,high?2.3:.15);
}

// aut albo wznowienie od bramki: piłka czeka, aż wykonawca zagra
function restart(m, type, t, x, y) {
  m.passFlight=null;
  const i = type === 'aut' ? mates(t).sort((a, b) => dist(m.p[a], [x, y]) - dist(m.p[b], [x, y]))[0] : t*N;
  m.p[i][0] = x; m.p[i][1] = y; m.p[i].dir = null;
  m.set = { type, i, wait: 0 };
  m.own = i; m.sel[t] = i; m.b = [x, y]; m.v = [0,0]; m.z = m.vz = 0;
}
function takeRestart(m, dt) {
  const { type, i } = m.set, t = team(i), u = m.u[t], p = m.p[i];
  m.set.wait += dt; m.own = i; m.sel[t] = i;
  m.b = [p[0], p[1]]; m.z = type === 'aut' ? 2.3 : 0; m.vz = 0;
  // rywale się odsuwają (przy bramce poza pole karne)
  for (const j of mates(1-t)) {
    const q = m.p[j];
    if (type === 'aut') {
      if (dist(q, p) < 3) q[0] = clamp(p[0] + (q[0] < p[0] ? -3 : 3), 0, W);
    } else if (Math.abs(q[0]-(t ? W : 0)) < 16.5 && Math.abs(q[1]-H/2) < 24) q[0] = t ? W-17 : 17;
  }
  const press = u && (u.in.pass || u.in.lob || u.in.thru || u.in.shoot);
  if (m.set.wait < .5 || !(press || m.set.wait > (u ? 6 : 1))) return;
  const best = aim(m, i) ?? mates(t).filter(j => j !== i).sort((a, b) => dist(m.p[a], p) - dist(m.p[b], p))[type === 'aut' ? 0 : 3];
  const [tx, ty] = m.p[best], d = dist(m.p[best], p);
  m.set = null;
  if (type === 'aut') { // wyrzut ręką ma ograniczony zasięg
    const r = Math.min(1, 25/(d || 1));
    kick(m, p[0]+(tx-p[0])*r, p[1]+(ty-p[1])*r, clamp(d*1.2, 12, 24));
    m.vz = 4;
  } else if (u && u.in.pass) kick(m, tx, ty, clamp(d*1.5, 25, 50));
  else { kick(m, tx, ty, clamp(d*.85, 20, 50)); m.vz = clamp(d*.45, 9, 20); }
  m.to = best; m.sel[t] = best; m.lock[t] = 2;
}

function segDist(p, a, b) {
  const dx = b[0]-a[0], dy = b[1]-a[1], l = dx*dx+dy*dy;
  const k = l ? clamp(((p[0]-a[0])*dx + (p[1]-a[1])*dy)/l, 0, 1) : 0;
  return Math.hypot(p[0]-a[0]-dx*k, p[1]-a[1]-dy*k);
}
function shootAt(m,tx,ty,speed){
  const distance=Math.hypot(tx-m.b[0],ty-m.b[1]);
  kick(m,tx,ty,speed);
  const flight=clamp(distance/(Math.hypot(...m.v)||1)*1.12,.12,1.35);
  const height=.55+Math.random()*2.9;
  m.vz=clamp((height+10.5*flight*flight)/flight,1,16);
  m.spin+=(Math.random()-.5)*8;
}
function prepareKeepers(m,dt) {
  for(let t=0;t<2;t++){
    let d=m.dives[t];
    if(d){d.t+=dt;if(d.t>=d.duration)m.dives[t]=d=null;}
    if(d || m.set || m.passFlight || m.own>=0 || !m.v[0] || (t===0 ? m.v[0]>=0 : m.v[0]<=0) || m.attempt[t]===m.shotId)continue;
    const line=t?W-1.2:1.2, vx=Math.abs(m.v[0]), distance=(line-m.b[0])*Math.sign(m.v[0]);
    const drag=-Math.log(.88), ratio=distance*drag/vx;
    if(distance<0 || ratio>=1)continue;
    const eta=-Math.log(1-ratio)/drag;
    if(eta>1.45)continue;
    const travel=(1-Math.exp(-drag*eta))/drag;
    const y=m.b[1]+m.v[1]*travel, z=Math.max(0,m.z+m.vz*eta-10.5*eta*eta);
    const p=m.p[t*N], reach=1.95+11*eta;
    if(Math.abs(y-H/2)>7.32+1 || z>4.8 || Math.abs(y-p[1])>reach)continue;
    m.attempt[t]=m.shotId;
    m.dives[t]={i:t*N,t:0,duration:Math.max(.4,eta+.32),fromX:p[0],fromY:p[1],
      toX:line,toY:clamp(y,H/2-7.32,H/2+7.32),dir:Math.sign(y-p[1])||1};
  }
}
// Role-based zones and short, individually timed runs.
function futurePos(p,seconds){
  const d=p.dir||[0,0],v=p.s||0;
  return [clamp(p[0]+d[0]*v*seconds,0,W),clamp(p[1]+d[1]*v*seconds,0,H)];
}
function ballForecast(m){
  if(m.passFlight){
    const q=futurePos(m.p[m.passFlight.i],.3);
    return [m.b[0]+(q[0]-m.b[0])*.35,m.b[1]+(q[1]-m.b[1])*.35];
  }
  if(m.own>=0)return futurePos(m.p[m.own],.65);
  return [clamp(m.b[0]+m.v[0]*.35,0,W),clamp(m.b[1]+m.v[1]*.35,0,H)];
}
function updatePress(m,dt){
  m.pressWait=(m.pressWait||0)-dt;
  const side=m.own<0?-1:team(m.own);
  if(m.pressWait>0&&m.pressPlan&&m.pressSide===side)return;
  m.pressSide=side;m.pressWait=.5;m.pressPlan=[[],[]];
  if(m.own<0)return;
  const t=1-team(m.own),aim=ballForecast(m),old=m.lastPress||[];
  m.pressPlan[t]=mates(t).filter(i=>!(m.u[t]&&i===m.sel[t]))
    .map(i=>[i,dist(m.p[i],aim)-(old.includes(i)?2.5:0)])
    .sort((a,b)=>a[1]-b[1]).slice(0,m.u[t]?2:Math.min(3,lv(m,t).press+1)).map(a=>a[0]);
  m.lastPress=m.pressPlan[t];
}
function roleForward(i){return i%N>=9}
function attackLine(m,t){
  const dir=t?-1:1,ordered=receivers(1-t).map(i=>m.p[i][0]*dir).sort((a,b)=>b-a);
  const ball=m.b[0]*dir;
  return Math.max(ordered[1],ball,(W/2)*dir)*dir;
}
// Shared team shape and individual marking assignments.
function teamShape(m){
  const state=m.own<0?-1:team(m.own);
  if(m.shapeCache&&m.shapeCache.state===state&&m.shapeCache.until>m.aiTime)return m.shapeCache;
  const ball=ballForecast(m),anchors=[[],[]],marks=[{},{}];
  for(let t=0;t<2;t++){
    const dir=t?-1:1,attack=state===t;
    for(let r=1;r<N;r++){
      const home=HOME[r],base=t?W-home[0]:home[0];
      const line=r<=4?.67:r<=8?.73:.77;
      const x=clamp(base+(ball[0]-W/2)*line+dir*(attack?7:-4),3,W-3);
      const y=clamp(H/2+(home[1]-H/2)*(attack?1:.76)+(ball[1]-H/2)*(attack?.42:.62),3,H-3);
      anchors[t][r]=[x,y];
    }
    if(!attack&&state>=0){
      const threats=receivers(1-t).filter(j=>j%N!==0&&j!==m.own)
        .map(j=>({j,q:futurePos(m.p[j],.45)}))
        .sort((a,b)=>Math.hypot(a.q[0]-(t?W:0),a.q[1]-H/2)-Math.hypot(b.q[0]-(t?W:0),b.q[1]-H/2));
      const available=new Set([1,2,3,4,5,6,7,8]);
      for(const threat of threats.slice(0,5)){
        let best=-1,score=Infinity;
        for(const r of available){
          const a=anchors[t][r],d=dist(a,threat.q)+(r>4?3:0);
          if(d<score){score=d;best=r}
        }
        if(best>=0&&score<24){marks[t][best]=threat.j;available.delete(best)}
      }
    }
  }
  return m.shapeCache={state,ball,anchors,marks,until:m.aiTime+.28};
}
function tacticalTarget(m,i){
  const p=m.p[i],t=team(i),role=i%N,dir=t?-1:1;
  const state=m.own<0?-1:team(m.own);
  if(p.plan&&p.plan.until>m.aiTime&&p.plan.state===state)return p.plan;
  const shape=teamShape(m),ball=shape.ball,a=shape.anchors[t][role],attack=state===t;
  const depth=role<=4?9:role<=8?13:18,width=role<=4?9:role<=8?13:16;
  const zone=(x,y)=>[clamp(x,Math.max(2,a[0]-depth),Math.min(W-2,a[0]+depth)),
    clamp(y,Math.max(2,a[1]-width),Math.min(H-2,a[1]+width))];
  const options=[a];let mode=attack?'support':'cover',mark=null;
  if(attack){
    const c=futurePos(m.p[m.own],.45);
    const flank=HOME[role][1]<H/2?-1:1;
    for(const f of [-6,3,12])for(const w of [-9,9])options.push(zone(c[0]+dir*f,c[1]+w));
    if(role===1||role===4)options.push(zone(c[0]+dir*10,c[1]+flank*16));
  }else if(state>=0){
    const j=shape.marks[t][role];
    if(j!==undefined){
      mark=futurePos(m.p[j],.5);
      const dx=(t?W:0)-mark[0],dy=H/2-mark[1],d=Math.hypot(dx,dy)||1;
      const mx=mark[0]+dx/d*3,my=mark[1]+dy/d*3;
      options.push(zone(mx,my),zone(mx+dir*2,my-3),zone(mx+dir*2,my+3));
    }
    options.push(zone(a[0]-dir*4,a[1]+(H/2-a[1])*.2));
  }else{
    for(const x of [-4,4])for(const y of [-5,5])options.push(zone(a[0]+x,a[1]+y));
  }
  const line=attack?attackLine(m,t):0;
  let best=-Infinity,chosen=a;
  for(let n=0;n<options.length;n++){
    const q=options[n];let spacing=0,space=Infinity;
    for(let r=1;r<N;r++)if(r!==role)spacing+=Math.max(0,7-dist(q,m.p[t*N+r]))*1.6;
    for(const j of mates(1-t))space=Math.min(space,dist(q,futurePos(m.p[j],.35)));
    let score=-dist(q,a)*.38-dist(p,q)*.16-spacing+Math.min(space,10)*.65;
    if(attack){
      const from=m.p[m.own];
      score+=Math.min(lane(m,from,q,t),6)*1.15+(q[0]-from[0])*dir*(role>=9?.32:.12);
      score-=Math.max(0,(q[0]-line)*dir)*1.8;
      score-=Math.abs(dist(q,from)-(role>=9?15:11))*.14;
      score+=Math.sin(i*4.3+n*2.7+Math.floor(m.aiTime)*.7)*1.7;
    }else if(mark)score-=dist(q,mark)*.9;
    else score-=dist(q,ball)*.10;
    if(score>best){best=score;chosen=q}
  }
  return p.plan={x:chosen[0],y:chosen[1],mode,state,until:m.aiTime+.45+(i%5)*.11};
}
function stepKickoff(m,dt){
  const ko=m.ko;ko.left-=dt/PLAY_RATE;ko.elapsed+=dt/PLAY_RATE;
  const u=m.u[ko.team],pressed=u&&(u.in.pass||u.in.shoot||u.in.lob||u.in.thru);
  ko.requested=ko.requested||pressed;
  if((ko.requested&&ko.elapsed>.15)||(!u&&ko.elapsed>1.1)||ko.left<=0){
    m.ko=null;m.own=ko.i;
    const q=m.p[ko.receiver];kick(m,q[0],q[1],20);
    m.to=ko.receiver;m.sel[ko.team]=ko.receiver;m.lock[ko.team]=1;
    guidePass(m,ko.receiver);
  }
  m.u.forEach(u=>{if(u)u.in.pass=u.in.shoot=u.in.lob=u.in.thru=u.in.change=false});
}
function startGoal(m,prev,prevZ){
  const right=m.b[0]>W,line=right?W:0,scoring=right?0:1;
  const f=clamp((line-prev[0])/(m.b[0]-prev[0]||1),0,1);
  const y=prev[1]+(m.b[1]-prev[1])*f,z=Math.max(0,prevZ+(m.z-prevZ)*f);
  const kicker=m.lastKicker;
  const scorer=kicker>=0&&team(kicker)===scoring?kicker:receivers(scoring).reduce((a,b)=>dist(m.p[a],[line,y])<dist(m.p[b],[line,y])?a:b);
  m.sc[scoring]++;m.b=[line+(right?.04:-.04),y];m.z=z;
  m.v=m.v.map(v=>v*.8);m.own=-1;m.passFlight=null;m.set=null;
  m.celebrate={team:scoring,i:scorer,left:3,elapsed:0};
  m.netPulse={side:right?1:0,y,z,t:0};
}
function stepGoal(m,dt){
  const c=m.celebrate,net=m.netPulse,sign=net.side?1:-1,line=net.side?W:0,back=line+sign*4;
  c.left-=dt/PLAY_RATE;c.elapsed+=dt/PLAY_RATE;net.t+=dt/PLAY_RATE;
  m.vz-=21*dt;m.z+=m.vz*dt;
  if(m.z<0){m.z=0;m.vz=Math.abs(m.vz)>2?-m.vz*.55:0;m.v=m.v.map(v=>v*.78)}
  m.b[0]+=m.v[0]*dt;m.b[1]+=m.v[1]*dt;
  if((m.b[0]-back)*sign>0){
    m.b[0]=back+sign*.25;m.v[0]=-sign*Math.abs(m.v[0])*.42;
    net.y=m.b[1];net.z=m.z;net.t=0;
  }
  if((m.b[0]-line)*sign<0){m.b[0]=line+sign*.02;m.v[0]=sign*Math.abs(m.v[0])*.3}
  const lo=H/2-7.32,hi=H/2+7.32;
  if(m.b[1]<lo||m.b[1]>hi){
    m.b[1]=clamp(m.b[1],lo,hi);m.v[1]*=-.45;
    net.y=m.b[1];net.z=m.z;net.t=0;
  }
  if(m.z>4.88){m.z=4.88;m.vz=-Math.abs(m.vz)*.42;net.y=m.b[1];net.z=m.z;net.t=0}
  m.v=m.v.map(v=>v*Math.pow(.72,dt));m.rot+=Math.hypot(...m.v)*dt*3.8;
  const p=m.p[c.i],a=(c.i%2?1:-1)*Math.PI/2+.6*Math.sin(c.elapsed*2);
  p.h=a;p.dir=[Math.cos(a),Math.sin(a)];p.s=3.5;
  p[0]=clamp(p[0]+p.dir[0]*p.s*dt,1,W-1);p[1]=clamp(p[1]+p.dir[1]*p.s*dt,1,H-1);
  if(c.left<=0){
    if(m.t<=0){
      m.celebrate=null;m.netPulse=null;
      if(m.half===1){m.half=2;m.t=120;m.br=5;kickoff(m,1-(m.firstTeam??0))}
    }else kickoff(m,1-c.team);
  }
}
function step(m, dt) {
  if(m.celebrate){stepGoal(m,dt);return}
  if(m.ko){stepKickoff(m,dt);return}
  const prevZ=m.z;
  const prev = [...m.b];
  m.t -= dt / PLAY_RATE; m.cool -= dt; m.aiTime=(m.aiTime||0)+dt;
  if(!m.passFlight && (m.z>0 || m.vz>0)){
    m.vz-=21*dt;m.z+=m.vz*dt;
    if(m.z<=0){
      m.z=0;
      if(m.vz < -2.2 && !m.set && m.own<0){
        m.vz=-m.vz*.61;m.v=m.v.map(v=>v*.87);m.spin*=.82;
      }else m.vz=0;
    }
  }
  prepareKeepers(m,dt);
  for (let t = 0; t < 2; t++) {
    const u = m.u[t];
    const near = mates(t).sort((a, b) => dist(m.p[a], m.b) - dist(m.p[b], m.b));
    m.lock[t] -= dt;
    if(u&&u.in.change&&!m.set){
      const current=m.sel[t];
      const others=receivers(t).filter(i=>i!==current);
      m.sel[t]=others.reduce((a,b)=>dist(m.p[a],m.b)<=dist(m.p[b],m.b)?a:b);
      m.lock[t]=3;
    }
    if(m.own>=0&&team(m.own)===t&&m.lock[t]<=0)m.sel[t]=m.own;
    else if(m.own<0||team(m.own)!==t){
      if(!(u&&u.in.pr)&&m.lock[t]<=0&&dist(m.p[near[0]],m.b)+5<dist(m.p[m.sel[t]],m.b))m.sel[t]=near[0];
    }
    m.cd[t] -= dt;
    const theirs = m.own >= 0 ? team(m.own) !== t : m.last !== t;
    if (u && !m.set && theirs && m.cd[t] <= 0 && (u.in.pass || u.in.shoot)) {
      const i = m.sel[t], o = m.own, p = m.p[i];
      if (u.in.pass) {
        m.anim[i] = { k: 'kick', left: .3 }; m.cd[t] = .6;
        if (dist(p, m.b) < 3.2 && !(o >= 0 && o % N === 0) && m.z < 1.5 && Math.random() < .7) { m.own = i; m.last = t; m.hold = 0; m.cool = .5; m.to = null; }
      } else {
        m.anim[i] = { k: 'block', left: .5, dir: p.dir || [t ? -1 : 1, 0] }; m.cd[t] = 1.1;
      }
    }
  }
  updatePress(m,dt);
  const press=m.pressPlan;
  m.p.forEach((p, i) => {
    const t = team(i), u = m.u[t], goal = t ? 0 : W;
    if (m.set && m.set.i === i) return;
    const dive=i%N===0?m.dives[team(i)]:null;
    if(dive){
      const k=Math.min(1,dive.t/Math.max(.08,dive.duration-.25)), ease=1-Math.pow(1-k,2);
      p[0]=dive.fromX+(dive.toX-dive.fromX)*ease;
      p[1]=dive.fromY+(dive.toY-dive.fromY)*ease;p.s=0;p.run=false;return;
    }
    const an = m.anim[i];
    if (an) {
      an.left -= dt;
      if (an.left <= 0) delete m.anim[i];
      else if (an.k === 'block') { // wbiega, blokując tor
        p[0] = clamp(p[0] + an.dir[0]*18*dt, 0, W); p[1] = clamp(p[1] + an.dir[1]*18*dt, 0, H);
        if (!m.set && dist(p, m.b) < 2.4 && m.z < 1.8 && m.own !== i && !(m.own >= 0 && (team(m.own) === t || m.own % N === 0))) { m.own = i; m.last = t; m.hold = 0; m.cool = .5; m.to = null; }
        return;
      }
    }
    let dx = 0, dy = 0, speed = i % N ? 11 : 9;
    if (u && i === m.sel[t]) {
      if(u.in.pr && (m.own<0 || team(m.own)!==t)){
        if(Math.hypot(m.b[0]-p[0],m.b[1]-p[1])>.8) [dx,dy]=snap(m.b[0]-p[0],m.b[1]-p[1]);
        speed=u.in.sp?24:17;
      } else {
        if (Math.hypot(u.in.x, u.in.y) > .25) [dx, dy] = snap(u.in.x, u.in.y);
        speed = u.in.sp ? 24 : 15;
      } // sprint 20% slower
    } else {
      let tx, ty;
      if (i % N === 0) { tx = t ? W-2 : 2; ty = clamp(m.b[1], H/2-2.5, H/2+2.5); }
      else if (m.to === i && m.own < 0) { [tx, ty] = m.b; speed = 12; }
      else if (m.own >= 0 && team(m.own) !== t && m.own % N && press[t].includes(i)) {
        const c = m.p[m.own], k = press[t].indexOf(i), own = t ? W : 0;
        // pierwszy atakuje piłkę, drugi zastawia drogę do bramki
        const forecast=ballForecast(m);tx = k ? forecast[0] + Math.sign(own-forecast[0])*6 : forecast[0]; ty = k ? forecast[1] + (H/2-forecast[1])*.25 : forecast[1]; speed = k ? 11 : 12.2;
      }
      else if(m.own===i && i!==m.sel[t]){tx=goal;ty=H/2;speed=12;}
      else if (i === m.sel[t]) { [tx, ty] = m.own === i ? [goal, H/2] : m.b; speed = m.own === i ? 12 : 11.5;
        if (m.own === i) {
          const near = mates(1-t).filter(j => dist(m.p[j], p) < 7 && (m.p[j][0]-p[0])*(t ? -1 : 1) > 0).sort((a, b) => dist(m.p[a], p) - dist(m.p[b], p))[0];
          tx = p[0] + (t ? -10 : 10); ty = near === undefined ? p[1] + (H/2-p[1])*.2 : clamp(p[1] + (p[1] < m.p[near][1] ? -9 : 9), 3, H-3);
        }
      }
      else {
        const plan=tacticalTarget(m,i);
        tx=plan.x;ty=plan.y;
        speed=plan.mode==='support'&&roleForward(i)?13:plan.mode==='cover'?11.8:10.5;
      }
      const d = Math.hypot(tx-p[0], ty-p[1]);
      // nie drepcze w miejscu i biegnie po jednej z 16 linii
      if (d > (p.run ? .4 : 1.4)) [dx, dy] = snap(tx-p[0], ty-p[1]);
      p.run = dx !== 0 || dy !== 0;
      if (!u) speed *= lv(m, t).speed;
    }
    if (p.h === undefined) p.h = t ? Math.PI : 0;
    let target = 0;
    if (dx || dy) {
      const want = Math.atan2(dy, dx), diff = Math.atan2(Math.sin(want-p.h), Math.cos(want-p.h));
      const control=m.own===i;
      const pace=p.s||0;
      const sprint=!!(u&&i===m.sel[t]&&u.in.sp);
      const turnRate=sprint?(4.4-3.8*clamp(pace/14,0,1))/.7:
        (control&&u?9:control?2.9:2.35)+2.4*Math.max(0,1-pace/4);
      p.h += clamp(diff, -turnRate*dt, turnRate*dt);
      target = speed*.76*(.55+.45*Math.max(0,Math.cos(diff)));
      
    }
    const s = p.s || 0;
    const mine = u && i === m.sel[t]; // Twój zawodnik zwalnia łagodniej
    p.s = s + clamp(target - s, -(mine&&m.own===i?24:mine?12:23)*dt, (mine&&m.own===i?19:mine?11:15)*dt);
    if (p.s > .2) {
      if (!(dx || dy)) p.h = Math.atan2(p.dir?.[1] ?? 0, p.dir?.[0] ?? 1);
      p.dir = [Math.cos(p.h), Math.sin(p.h)];
      p[0] = clamp(p[0] + p.dir[0]*p.s*dt, 0, W); p[1] = clamp(p[1] + p.dir[1]*p.s*dt, 0, H);
    }
  });
  const o=m.own;
  if(m.set)takeRestart(m,dt);
  else {
    if(o>=0){
      const t=team(o),p=m.p[o],u=m.sel[t]===o?m.u[t]:null,goal=t?0:W;
      m.hold=(m.hold||0)+dt;
      // Possession keeps the ball at the moving foot until a kick or tackle.
      attachBall(m,o,dt);
      {        if(o%N===0&&!u){if(m.hold>.8)passTo(m,o);}
        else if(u){
          if(u.in.shoot)shootAt(m,goal,H/2+u.in.y*6.5,65*power(u));
          else if(u.in.pass)passTo(m,o,power(u));
          else if(u.in.lob)special(m,o,true,power(u));
          else if(u.in.thru)special(m,o,false,power(u));
        }else{
          const L=lv(m,t),gd=Math.abs(goal-p[0]),wide=Math.abs(p[1]-H/2);
          const pressed=mates(1-t).some(j=>dist(m.p[j],p)<4);
          const clear=lane(m,p,[goal,H/2],t)>1.5;
          if(wide<22&&m.hold>L.under&&(gd<15||(gd<L.shot+10&&clear)))
            shootAt(m,goal,H/2+(Math.random()-.5)*12,58);
          else if((pressed&&m.hold>L.under)||m.hold>L.hold)passTo(m,o);
        }

      }
    }
    if(m.passFlight){
      const f=m.passFlight;f.t+=dt;
      const q=m.p[f.i],dir=q.dir||[team(f.i)?-1:1,0],pace=q.s||0;
      const foot=[clamp(q[0]+dir[0]*.43,0,W),clamp(q[1]+dir[1]*.43,0,H)];
      const rx=foot[0]-m.b[0],ry=foot[1]-m.b[1],vx=dir[0]*pace,vy=dir[1]*pace;
      // Lead the receiver at the fixed ball speed.
      const a=Math.max(1,f.speed*f.speed-vx*vx-vy*vy),rv=rx*vx+ry*vy;
      const eta=clamp((rv+Math.sqrt(rv*rv+a*(rx*rx+ry*ry)))/a,0,2.5);
      const tx=clamp(foot[0]+vx*eta,0,W),ty=clamp(foot[1]+vy*eta,0,H);
      const dx=tx-m.b[0],dy=ty-m.b[1],len=Math.hypot(dx,dy),travel=f.speed*dt;
      if(dist(m.b,foot)<=.45||len<=travel){
        const t=team(f.i);m.own=f.i;m.last=t;m.sel[t]=f.i;m.lock[t]=0;
        m.hold=0;m.cool=.15;m.to=null;m.passFlight=null;attachBall(m,f.i,0);
      }else{
        m.v=[dx/len*f.speed,dy/len*f.speed];
        m.b[0]+=m.v[0]*dt;m.b[1]+=m.v[1]*dt;
        const k=clamp(f.t/f.duration,0,1);
        m.z=4*f.height*k*(1-k);m.vz=0;
      }
    }else if(m.own<0){
    m.b[0]+=m.v[0]*dt;m.b[1]+=m.v[1]*dt;
    const drag=Math.pow(m.z>.08?.88:m.own>=0?.48:.68,dt),vx=m.v[0],vy=m.v[1],curve=(m.spin||0)*.045*dt;
    m.v=[(vx-vy*curve)*drag,(vy+vx*curve)*drag];m.spin=(m.spin||0)*Math.exp(-.65*dt);
    }
  }
  // A diving keeper can intercept the ball along its path before a goal is awarded.
  if(!m.set && !m.passFlight && m.own<0) for(let t=0;t<2;t++){
    const d=m.dives[t],i=t*N;if(!d)continue;
    const k=Math.min(1,d.t/Math.max(.08,d.duration-.25));
    if(k>.12 && m.z<=2.4+1.9*Math.sin(Math.PI*Math.min(1,d.t/d.duration)) &&
       segDist(m.p[i],prev,m.b)<1.65){
      m.own=i;m.last=t;m.hold=0;m.cool=.6;m.v=[0,0];m.z=m.vz=0;m.to=null;
      break;
    }
  }

  m.rot=(m.rot||0)+Math.hypot(m.b[0]-prev[0],m.b[1]-prev[1])*3.8+Math.abs(m.spin||0)*dt*.3;
  m.u.forEach(u => { if (u) u.in.pass = u.in.shoot = u.in.lob = u.in.thru = u.in.change = false; });
  const c = m.own;
  if (!m.set && c >= 0 && c % N && m.hold > .35 && m.p[c].dir) {
    const hit = mates(1-team(c)).find(j => {
      const dx = m.p[j][0]-m.p[c][0], dy = m.p[j][1]-m.p[c][1], d = Math.hypot(dx, dy);
      return d < 1.7 && (dx*m.p[c].dir[0] + dy*m.p[c].dir[1])/(d || 1) > .5;
    });
    if (hit !== undefined && Math.random() < dt*9*(m.u[team(hit)] ? 1 : lv(m, team(hit)).steal)) { m.own = hit; m.last = team(hit); m.hold = 0; m.cool = .6; }
  }
  m.noTouchTime=Math.max(0,(m.noTouchTime||0)-dt);
  if (!m.set && !m.passFlight && m.cool <= 0 && m.z < 2.5) {
    const fast = Math.hypot(...m.v);
    const reach = j => m.own < 0 && fast > 12 ? (team(j) === m.last ? (fast > 52 ? .6 : 2.2) : (m.u[team(j)] ? (j % N ? 1.4 : 1.3) : (j % N ? lv(m, team(j)).out : lv(m, team(j)).gk))) : (j % N ? 1.6 : 2);
    const i = m.p.findIndex((p, j) => j !== m.own && !(j===m.noTouch&&m.noTouchTime>0) && (m.own < 0 && m.cool <= 0 ? segDist(p, prev, m.b) : dist(p, m.b)) < (j === m.to ? 1.55 : reach(j)) &&
      (m.own < 0 || (team(j) !== team(m.own) && m.own % N && m.hold > .8 && Math.random() < dt*1.5*(m.u[team(j)] ? 1 : lv(m, team(j)).steal))));
    if(i>=0){
      m.own=i;m.to=null;m.last=team(i);m.hold=0;m.cool=.22;m.touchWait=.08;
      const p=m.p[i],pv=p.dir||[team(i)?-1:1,0],speed=p.s||0;
      m.v=m.v.map((v,k)=>v*.22+pv[k]*speed*.35);
      m.z=m.vz=0;
    }
  }
  if (!m.set && (m.b[1] < 0 || m.b[1] > H)) restart(m, 'aut', 1 - (m.last || 0), clamp(m.b[0], 1, W-1), m.b[1] < 0 ? 0 : H);
  if (!m.set && (m.b[0] < 0 || m.b[0] > W)) {
    // bramka 7,32 m szeroka i 2,44 m wysoka
    if (Math.abs(m.b[1]-H/2) < 7.32 && m.z < 4.88) { startGoal(m,prev,prevZ); }
    else { const t = m.b[0] < 0 ? 0 : 1; restart(m, 'bramka', t, t ? W-5.5 : 5.5, H/2 + (m.b[1] < H/2 ? -7 : 7)); }
  }
}

// dwie połowy po 2 minuty, na zegarze po 45 minut, 5 s przerwy
function tick(m, dt) {
  if (m.br > 0) { m.br -= dt; return; }
  if(m.celebrate||m.ko){step(m,dt*PLAY_RATE);return;}
  if (m.t <= 0) return;
  step(m, dt * PLAY_RATE);
  if (m.t <= 0 && m.half === 1 && !m.celebrate) { m.half = 2; m.t = 120; m.br = 5; kickoff(m,1-(m.firstTeam??0)); }
}

setInterval(() => {
  for (const m of matches) {
    tick(m, 1/30);
    m.u.forEach((u, side) => u && send(u, { side, cheer:m.celebrate?m.celebrate.i:-1, net:m.netPulse, touch:m.carry?.touch||null,
      rot:m.rot||0, dv: m.dives.filter(Boolean).map(({i,t,duration,dir})=>({i,t,duration,dir})), p: m.p.map(p => p.map(v => +v.toFixed(1))), b: m.b, z: +m.z.toFixed(1), sc: m.sc, t: m.t, half: m.half, sel: m.sel, own: m.own, has: m.own >= 0 && team(m.own) === side, an: Object.entries(m.anim).map(([i,a])=>[+i,a.k,clamp(1-a.left/(a.k==="block"?.5:.3),0,1)]), th: m.set && m.set.type === 'aut' ? m.set.i : -1, info: m.celebrate ? 'GOL!' : m.ko ? 'ŚRODEK  '+Math.ceil(m.ko.left)+' s' : m.set ? (m.set.type === 'aut' ? 'AUT' : 'OD BRAMKI') : '', br: m.br > 0, me: m.sel[side], bot: !m.u[1-side] }));
    if (!m.u[0] && !m.u[1]) matches.delete(m);
  }
}, 1000/30);
setInterval(() => {
  if (!waiting) return;
  if (--waiting.left <= 0) { start(waiting, null); waiting = null; }
  else send(waiting, { wait: waiting.left });
}, 1000);

http.createServer((req, res) => {
  if (req.url.startsWith('/stream')) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    const u = { id: crypto.randomUUID(), res, in: { x: 0, y: 0 }, left: 5, lvl: LV[req.url.split('=')[1]] ? +req.url.split('=')[1] : 2 };
    users.set(u.id, u); send(u, { id: u.id });
    if (waiting) { start(waiting, u); waiting = null; } else waiting = u;
    req.on('close', () => { users.delete(u.id); if (waiting === u) waiting = null; if (u.match) u.match.u[u.side] = null; });
  } else if (req.url === '/in' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 500) req.destroy(); });
    req.on('end', () => {
      try {
        const d = JSON.parse(body), u = users.get(d.id);
        if (u) u.in = { x: clamp(+d.x || 0, -1, 1), y: clamp(+d.y || 0, -1, 1), sp: !!d.sp, pr: !!d.pr, change: u.in.change || !!d.change, pow: (d.pass || d.shoot || d.lob || d.thru) ? clamp(+d.pow || 0, 0, 1) : u.in.pow, pass: u.in.pass || !!d.pass, shoot: u.in.shoot || !!d.shoot, lob: u.in.lob || !!d.lob, thru: u.in.thru || !!d.thru };
      } catch {}
      res.end();
    });
  } else { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(PAGE); }
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:3000'));
