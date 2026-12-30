// Piłka 5 na 5 w przeglądarce. Start: node pilka.js
const http = require('http'), crypto = require('crypto');

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<title>Piłka online</title><style>body{margin:0;background:#0b1a2b;overflow:hidden;font:bold 18px system-ui;color:#fff;touch-action:none;user-select:none}
canvas{display:block}#hud{position:fixed;top:8px;width:100%;text-align:center;text-shadow:0 0 4px #000}
.b{position:fixed;width:74px;height:74px;border-radius:50%;background:#fff3;display:grid;place-items:center;font-size:13px}
#joy{left:20px;bottom:24px;width:130px;height:130px}#p{right:110px;bottom:24px}#s{right:20px;bottom:80px}#r{right:110px;bottom:120px}</style>
<canvas id="c"></canvas><div id="hud">Łączenie...</div>
<div class="b" id="joy">RUCH</div><div class="b" id="p">PODAJ</div><div class="b" id="s">STRZAŁ</div><div class="b" id="r">SPRINT</div>
<script>
const c=document.getElementById('c'),g=c.getContext('2d'),hud=document.getElementById('hud');
let id,side=0,S,keys={},touch={x:0,y:0},run=false,pass=false,shoot=false,pad=[];
const es=new EventSource('/stream');
es.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){id=m.id;return}if(m.wait){hud.textContent='Szukam przeciwnika... '+m.wait+' s';return}S=m;side=m.side};
es.onerror=()=>{es.close();hud.textContent='Koniec połączenia. Odśwież stronę.'};
onkeydown=e=>{keys[e.code]=1;if(!e.repeat){if(e.code=='KeyJ')pass=true;if(e.code=='KeyK')shoot=true}};onkeyup=e=>keys[e.code]=0;
const el=n=>document.getElementById(n),J=el('joy');
function move(e){const b=J.getBoundingClientRect();touch.x=Math.max(-1,Math.min(1,(e.clientX-b.x-65)/50));touch.y=Math.max(-1,Math.min(1,(e.clientY-b.y-65)/50))}
J.onpointerdown=e=>{J.setPointerCapture(e.pointerId);move(e)};J.onpointermove=e=>{if(J.hasPointerCapture(e.pointerId))move(e)};
J.onpointerup=J.onpointercancel=()=>touch={x:0,y:0};
el('p').onpointerdown=()=>pass=true;el('s').onpointerdown=()=>shoot=true;
el('r').onpointerdown=()=>run=true;el('r').onpointerup=el('r').onpointercancel=el('r').onpointerleave=()=>run=false;
setInterval(()=>{if(!id)return;
let x=touch.x+((keys.KeyD||keys.ArrowRight)?1:0)-((keys.KeyA||keys.ArrowLeft)?1:0),y=touch.y+((keys.KeyS||keys.ArrowDown)?1:0)-((keys.KeyW||keys.ArrowUp)?1:0),sp=run||!!keys.ShiftLeft;
const p=navigator.getGamepads()[0];
if(p){if(Math.hypot(p.axes[0],p.axes[1])>.2){x=p.axes[0];y=p.axes[1]}const b=i=>p.buttons[i]&&p.buttons[i].pressed;if(b(0)&&!pad[0])pass=true;if(b(1)&&!pad[1])shoot=true;sp=sp||b(7);pad=[b(0),b(1)]}
fetch('/in',{method:'POST',body:JSON.stringify({id,x:side?-x:x,y,sp,pass,shoot})});pass=shoot=false},60);
function draw(){requestAnimationFrame(draw);const W=c.width=innerWidth,H=c.height=innerHeight;if(!S)return;
const bx=side?100-S.b[0]:S.b[0],cam=Math.max(30,Math.min(70,bx));
// kamera jak w transmisji telewizyjnej: dalsza linia boiska jest mniejsza
const P=(x,y)=>{const k=.7+.3*y/64,u=W/70;return[W/2+(x-cam)*u*k,H*.16+y*Math.min(u*.8,H*.0105)*(.85+.15*y/64),u*k]};
const line=(pts,fill)=>{g.beginPath();pts.forEach((q,i)=>{const[a,b]=P(q[0],q[1]);i?g.lineTo(a,b):g.moveTo(a,b)});g.closePath();fill?(g.fillStyle=fill,g.fill()):g.stroke()};
for(let i=0;i<10;i++)line([[i*10,0],[i*10+10,0],[i*10+10,64],[i*10,64]],i%2?'#2e8b3a':'#359a42');
g.strokeStyle='#fff';g.lineWidth=2;
[[0,0,100,64],[0,14,16,50],[84,14,100,50],[50,0,50,64],[-3,24,0,40],[100,24,103,40]].forEach(r=>line([[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]]));
line([...Array(30)].map((_,i)=>[50+9*Math.cos(i/4.774),32+9*Math.sin(i/4.774)]));
S.p.map((p,i)=>[p,i]).sort((a,b)=>a[0][1]-b[0][1]).forEach(([p,i])=>{const[x,y,u]=P(side?100-p[0]:p[0],p[1]),t=i<5?0:1;
g.fillStyle='#0004';g.beginPath();g.ellipse(x,y,u,u*.4,0,0,7);g.fill();
if(i==S.me){g.strokeStyle='#ff0';g.beginPath();g.ellipse(x,y,u*1.4,u*.6,0,0,7);g.stroke()}
g.fillStyle=i%5==0?'#fc0':t?'#d33':'#26e';g.fillRect(x-u*.6,y-u*2.2,u*1.2,u*1.6);
g.fillStyle='#fc9';g.beginPath();g.arc(x,y-u*2.7,u*.55,0,7);g.fill()});
const[a,b,u]=P(bx,S.b[1]);g.fillStyle='#fff';g.beginPath();g.arc(a,b-u*.4,u*.45,0,7);g.fill();
const sc=side?[S.sc[1],S.sc[0]]:S.sc;
hud.textContent='TY '+sc[0]+' : '+sc[1]+(S.bot?' KOMPUTER':' RYWAL')+'  |  '+(S.t>0?Math.ceil(S.t)+' s':'KONIEC (odśwież, by zagrać znowu)')}
draw();
</script>`;

const HOME = [[3,32],[25,16],[25,48],[45,22],[45,42]];
const users = new Map(); let waiting = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const send = (u, m) => u.res.write('data: ' + JSON.stringify(m) + '\n\n');

function kickoff(m) {
  m.p = [...HOME.map(h => [...h]), ...HOME.map(h => [100-h[0], h[1]])];
  m.b = [50,32]; m.v = [0,0]; m.own = -1; m.cool = 0;
}
function start(a, b) {
  const m = { u: [a, b], sc: [0,0], t: 180, sel: [3,8] };
  kickoff(m);
  [a, b].forEach((u, side) => { if (u) { u.match = m; u.side = side; } });
  matches.add(m);
}
const matches = new Set();

function kick(m, tx, ty, speed) {
  const d = Math.hypot(tx-m.b[0], ty-m.b[1]) || 1;
  m.v = [(tx-m.b[0])/d*speed, (ty-m.b[1])/d*speed];
  m.own = -1; m.cool = .3;
}
function passTo(m, i) {
  const t = i < 5 ? 0 : 1, dir = t ? -1 : 1, from = m.p[i];
  let best, score = -1e9;
  for (let j = t*5+1; j < t*5+5; j++) {
    if (j === i) continue;
    const free = Math.min(...m.p.slice((1-t)*5, (1-t)*5+5).map(o => dist(o, m.p[j])));
    const s = (m.p[j][0]-from[0])*dir + free*2 - dist(from, m.p[j])*.5;
    if (s > score) { score = s; best = j; }
  }
  kick(m, m.p[best][0], m.p[best][1], 45);
  m.sel[t] = best;
}

function step(m, dt) {
  m.t -= dt; m.cool -= dt;
  for (let t = 0; t < 2; t++) {
    if (m.own >= t*5 && m.own < t*5+5) m.sel[t] = m.own;
    else {
      let near = t*5+1;
      for (let j = near+1; j < t*5+5; j++) if (dist(m.p[j], m.b) < dist(m.p[near], m.b)) near = j;
      if (dist(m.p[near], m.b) + 5 < dist(m.p[m.sel[t]], m.b) || m.sel[t] === t*5) m.sel[t] = near;
    }
  }
  m.p.forEach((p, i) => {
    const t = i < 5 ? 0 : 1, u = m.u[t], goal = t ? 0 : 100;
    let dx = 0, dy = 0, speed = 11;
    if (u && i === m.sel[t]) {
      dx = u.in.x; dy = u.in.y; speed = u.in.sp ? 18 : 13;
    } else {
      let tx, ty;
      if (i % 5 === 0) { tx = t ? 97 : 3; ty = clamp(m.b[1], 26, 38); }
      else if (i === m.sel[t]) { [tx, ty] = m.own === i ? [goal, 32] : m.b; speed = 12; }
      else { const h = t ? [100-HOME[i%5][0], HOME[i%5][1]] : HOME[i%5]; tx = h[0] + (m.b[0]-50)*.6; ty = h[1] + (m.b[1]-32)*.3; }
      const d = Math.hypot(tx-p[0], ty-p[1]);
      if (d > .5) { dx = (tx-p[0])/d; dy = (ty-p[1])/d; }
    }
    const n = Math.max(1, Math.hypot(dx, dy));
    p[0] = clamp(p[0] + dx/n*speed*dt, 0, 100); p[1] = clamp(p[1] + dy/n*speed*dt, 0, 64);
    if (m.own === i) p.dir = dx || dy ? [dx/n, dy/n] : p.dir;
  });
  const o = m.own;
  if (o >= 0) {
    const t = o < 5 ? 0 : 1, p = m.p[o], d = p.dir || [t ? -1 : 1, 0], u = m.u[t], goal = t ? 0 : 100;
    m.b = [p[0]+d[0]*1.3, p[1]+d[1]*1.3]; m.hold += dt;
    if (o % 5 === 0) { if (m.hold > .8) passTo(m, o); }
    else if (u) {
      if (u.in.shoot) kick(m, goal, 32 + u.in.y*7, 65);
      else if (u.in.pass) passTo(m, o);
    } else if (Math.abs(goal-p[0]) < 22) kick(m, goal, 26 + Math.random()*12, 55);
    else if (m.hold > 2) passTo(m, o);
  } else {
    m.b[0] += m.v[0]*dt; m.b[1] += m.v[1]*dt;
    m.v = m.v.map(v => v * Math.pow(.45, dt));
  }
  m.u.forEach(u => { if (u) u.in.pass = u.in.shoot = false; });
  if (m.cool <= 0) {
    const i = m.p.findIndex((p, j) => j !== m.own && dist(p, m.b) < (j%5 ? 1.8 : 2.4) &&
      (m.own < 0 || ((j < 5) !== (m.own < 5) && m.own % 5 && Math.random() < dt*3)));
    if (i >= 0) { m.own = i; m.hold = 0; m.cool = .5; m.v = [0,0]; }
  }
  if (m.b[1] < 0 || m.b[1] > 64) { m.v[1] *= -1; m.b[1] = clamp(m.b[1], 0, 64); }
  if (m.b[0] < 0 || m.b[0] > 100) {
    if (m.b[1] > 24 && m.b[1] < 40) { m.sc[m.b[0] < 0 ? 1 : 0]++; kickoff(m); }
    else { m.v[0] *= -1; m.b[0] = clamp(m.b[0], 0, 100); }
  }
}

setInterval(() => {
  for (const m of matches) {
    if (m.t > 0) step(m, 1/30);
    m.u.forEach((u, side) => u && send(u, { side, p: m.p.map(p => p.map(v => +v.toFixed(1))), b: m.b, sc: m.sc, t: m.t, me: m.sel[side], bot: !m.u[1-side] }));
    if (!m.u[0] && !m.u[1]) matches.delete(m);
  }
}, 1000/30);
setInterval(() => {
  if (!waiting) return;
  if (--waiting.left <= 0) { start(waiting, null); waiting = null; }
  else send(waiting, { wait: waiting.left });
}, 1000);

http.createServer((req, res) => {
  if (req.url === '/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    const u = { id: crypto.randomUUID(), res, in: { x: 0, y: 0 }, left: 30 };
    users.set(u.id, u); send(u, { id: u.id });
    if (waiting) { start(waiting, u); waiting = null; } else waiting = u;
    req.on('close', () => { users.delete(u.id); if (waiting === u) waiting = null; if (u.match) u.match.u[u.side] = null; });
  } else if (req.url === '/in' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 500) req.destroy(); });
    req.on('end', () => {
      try {
        const d = JSON.parse(body), u = users.get(d.id);
        if (u) u.in = { x: clamp(+d.x || 0, -1, 1), y: clamp(+d.y || 0, -1, 1), sp: !!d.sp, pass: u.in.pass || !!d.pass, shoot: u.in.shoot || !!d.shoot };
      } catch {}
      res.end();
    });
  } else { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(PAGE); }
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:3000'));
