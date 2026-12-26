/* Patientenmonitor-Simulator: eigenständige Laufzeit für GitHub Pages.
   Ersetzt die drei Claude-Funktionen, die die App nutzt:
   - room:      Verbindung Monitor <-> Steuerung per WebRTC (PeerJS), Code = Name des Raums
   - db:        Szenarien aus scenarios.json plus lokale Änderungen (localStorage dieses Geräts)
   - downloads: normaler Browser-Download
   Wird nur aktiv, wenn die Seite NICHT in Claude läuft (window.claude fehlt). */
(function(){
if(window.claude)return;
window.MSIM=1;
const Q=new URLSearchParams(location.search);
const POPT=window.MSIM_PEER_OPTS||(Q.get('sig')?{host:Q.get('sig'),port:+(Q.get('port')||443),path:Q.get('path')||'/',secure:Q.get('ssl')!=='0'}:{});
const PFX='msimv1-';

/* ---------- room ---------- */
function mkRoom(name,role){
 return new Promise((ok,no)=>{
  if(!window.Peer)return no(new Error('peerjs'));
  const code=String(name).replace(/^mon/,''),hid=PFX+code;let host=role==='mon',fb=0;
  const L={},PC=new Set(),conns=new Map();
  let myP={},hc=null,peer=null,closed=false,prev=new Map(),done=false,rt=0,hbT=0;
  const fin=(f,v)=>{if(done)return;done=true;clearTimeout(to);f(v)};
  const to=setTimeout(()=>{try{peer&&peer.destroy()}catch(e){}fin(no,new Error('timeout'))},15000);
  const deliver=(t,d)=>{(L[t]||[]).forEach(f=>{try{f({data:d,sameTab:false})}catch(e){}})};
  const snd=(c,m)=>{try{if(c&&c.open)c.send(m)}catch(e){}};
  /* Teilnehmerliste -> Callbacks */
  const notify=list=>{const cur=new Map(list.map(x=>[x.id,x.presence]));const joined=[],left=[];
   for(const [i,p] of cur)if(!prev.has(i))joined.push({presence:p,sameTab:false});
   for(const [i,p] of prev)if(!cur.has(i))left.push({presence:p,sameTab:false});
   prev=cur;const c={peers:list.map(x=>({presence:x.presence||{},sameTab:false})),joined,left};PC.forEach(f=>{try{f(c)}catch(e){}})};
  const hostList=()=>[...conns.entries()].map(([i,x])=>({id:i,presence:x.pres}));
  const bcast=()=>{
   /* jedem Client: Host + alle anderen */
   for(const [i,x] of conns){const l=[{id:'host',presence:myP},...[...conns.entries()].filter(([j])=>j!==i).map(([j,y])=>({id:j,presence:y.pres}))];snd(x.c,{t:'peers',l})}
   notify(hostList())};
  const room={
   emit(t,d){const m={t:'e',topic:t,data:d};if(host){for(const x of conns.values())snd(x.c,m)}else snd(hc,m)},
   on(t,f){(L[t]=L[t]||new Set()).add(f);return()=>L[t]&&L[t].delete(f)},
   presence(p){myP=p||{};if(host)bcast();else snd(hc,{t:'p',p:myP})},
   onPeers(f){PC.add(f);return()=>PC.delete(f)},
   leave(){closed=true;clearInterval(hbT);try{peer&&peer.destroy()}catch(e){}}
  };
  /* ---- Host (Monitor) ---- */
  const hostConn=c=>{
   c.on('open',()=>{conns.set(c.peer,{c,pres:{}});bcast()});
   c.on('data',m=>{if(!m||typeof m!=='object')return;
    if(m.t==='e'){deliver(m.topic,m.data);for(const [i,x] of conns)if(i!==c.peer)snd(x.c,m)}
    else if(m.t==='p'){const x=conns.get(c.peer);if(x){x.pres=m.p||{};bcast()}}});
   const gone=()=>{if(conns.delete(c.peer))bcast()};
   c.on('close',gone);c.on('error',gone)};
  /* ---- Client (Steuerung) ---- */
  const clientConn=()=>{
   if(closed||!peer||peer.destroyed)return;
   if(peer.disconnected){try{peer.reconnect()}catch(e){}}
   const c=peer.connect(hid,{serialization:'json',reliable:true});hc=c;
   c.on('open',()=>{snd(c,{t:'p',p:myP});fin(ok,room)});
   c.on('data',m=>{if(!m||typeof m!=='object')return;
    if(m.t==='e')deliver(m.topic,m.data);
    else if(m.t==='peers')notify(m.l||[])});
   const lost=()=>{if(hc!==c)return;hc=null;notify([]);if(!closed){clearTimeout(rt);rt=setTimeout(clientConn,3000)}};
   c.on('close',lost);c.on('error',lost)};
  const boot=()=>{try{
   peer=host?new Peer(hid,POPT):new Peer(undefined,POPT);
   peer.on('open',()=>{if(host){fin(ok,room)}else clientConn()});
   peer.on('connection',c=>{if(host){c.on('open',()=>{});hostConn(c)}else c.close()});
   peer.on('disconnected',()=>{if(closed)return;setTimeout(()=>{try{if(!closed&&peer&&!peer.destroyed)peer.reconnect()}catch(e){}},2000)});
   peer.on('error',e=>{
    /* Code schon vergeben: weiterer Monitor am selben Raum, dann als Client am ersten Monitor anmelden */
    if(host&&!done&&!fb&&e&&e.type==='unavailable-id'){fb=1;host=false;clearInterval(hbT);try{peer.destroy()}catch(x){}boot();return}
    if(!done){fin(no,e);try{peer.destroy()}catch(x){}return}
    /* nach dem Start: Client findet Monitor nicht -> später erneut versuchen */
    if(!host&&e&&e.type==='peer-unavailable'&&!closed){clearTimeout(rt);rt=setTimeout(clientConn,3000)}});
   if(host)hbT=setInterval(()=>{try{if(peer&&peer.disconnected&&!closed)peer.reconnect()}catch(e){}},10000);
  }catch(e){fin(no,e)}};boot()
 })}
const roomApi={join:(name,role)=>mkRoom(name,role)};

/* ---------- db (nur Sammlung "scenarios") ---------- */
const KEY='msim_scn_v1';
let base=[],over={};
try{over=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){over={}}
const subs=new Set();
const merged=()=>{const m=new Map(base.map(o=>[o.id,o]));for(const [id,v] of Object.entries(over)){if(v===null)m.delete(id);else m.set(id,{id,...v})}return[...m.values()]};
const snap=()=>({docs:merged().map(o=>{const{id,...r}=o;return{id,data:()=>JSON.parse(JSON.stringify(r))}})});
const emitAll=()=>{const s=snap();subs.forEach(f=>{try{f(s)}catch(e){}})};
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(over))}catch(e){}};
fetch('scenarios.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).catch(()=>[]).then(a=>{base=Array.isArray(a)?a.filter(o=>o&&o.id&&o.name):[];emitAll()});
const dbApi={collection(n){
 if(n!=='scenarios')throw new Error('collection');
 return{onSnapshot(f){subs.add(f);setTimeout(()=>{try{f(snap())}catch(e){}},0);return()=>subs.delete(f)},
  doc(id){return{
   set:async o=>{over[id]=JSON.parse(JSON.stringify(o));persist();emitAll()},
   delete:async()=>{over[id]=null;persist();emitAll()}}}}}};

/* ---------- downloads ---------- */
const dlApi={save:async({filename,data})=>{
 const type=/\.pdf$/i.test(filename)?'application/pdf':/\.json$/i.test(filename)?'application/json':'text/html';
 const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=filename;a.style.display='none';document.body.appendChild(a);a.click();
 setTimeout(()=>{a.remove();URL.revokeObjectURL(u)},5000)}};

window.claude={use:async n=>n==='room'?(window.Peer?roomApi:null):n==='db'?dbApi:n==='downloads'?dlApi:null};
})();
