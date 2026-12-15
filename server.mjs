import http from 'node:http';
import {readFileSync, writeFileSync, renameSync, mkdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {randomBytes, randomInt} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const source = html.match(/<script id="rules-engine">([\s\S]*?)<\/script>/)?.[1];
if (!source) throw new Error('The shared rules engine is missing from index.html.');
const engine = runInNewContext(source + '\nKeep');
const folder = dirname(fileURLToPath(import.meta.url));
const recordsFile = resolve(process.env.DATA_FILE || resolve(folder,'data','standings.json'));
const allowedOrigin = (process.env.PUBLIC_ORIGIN || '').replace(/\/$/,'');
const roomLife = 24*60*60*1000;
const rooms = new Map();
const rates = new Map();
const codePattern = /^\d{3}-[A-Z]{3}$/;
const tokenPattern = /^[a-f\d]{36}$/;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
let records = {};
try { records = JSON.parse(readFileSync(recordsFile,'utf8')); }
catch (err) { if (err.code!=='ENOENT') throw err; }

function fault(message,status=400) {
  throw Object.assign(new Error(message),{status});
}
function safeName(value) {
  const name = String(value || '').trim().replace(/\s+/g,' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.'’-]{0,19}$/u.test(name)) fault('Use a display name of 1–20 letters, numbers, spaces, or basic punctuation.');
  return name;
}
function config(raw={}) {
  if(!raw || typeof raw!=='object') raw={};
  return {mode:Object.hasOwn(engine.levels,raw.mode)?raw.mode:'guard',
    map:Object.hasOwn(engine.maps,raw.map)?raw.map:'pine',side:raw.side==='east'?'east':'west'};
}
function token() { return randomBytes(18).toString('hex'); }
function makeCode() {
  let code;
  do {
    code = String(randomInt(100,1000))+'-'+Array.from({length:3},()=>alphabet[randomInt(alphabet.length)]).join('');
  } while(rooms.has(code)||Object.hasOwn(records,code));
  return code;
}
function player(name) { return {name,token:token(),run:null,forfeit:false}; }
function getRoom(code) {
  if (!codePattern.test(code) || !rooms.has(code)) fault('Room unavailable. Check the code with your host.',404);
  return rooms.get(code);
}
function member(room,auth) {
  if(!tokenPattern.test(auth))fault('Rejoin the room to continue.',401);
  const index = room.players.findIndex(p=>p?.token===auth&&!p.departed);
  if(index>=0) return {index,watch:false};
  if(room.watchers.has(auth)) return {index:-1,watch:true};
  fault('Rejoin the room to continue.',401);
}
function snapshot(room,session) {
  return {code:room.code,phase:room.phase,opts:room.opts,me:session.index,watch:session.watch,
    players:room.players.map(p=>p&&({name:p.name,run:p.run,forfeit:p.forfeit,departed:!!p.departed})),
    winner:room.winner,round:room.round,watchers:room.watchers.size};
}
function persist() {
  try {
    mkdirSync(dirname(recordsFile),{recursive:true});
    writeFileSync(recordsFile+'.tmp',JSON.stringify(records,null,2),{mode:0o600});
    renameSync(recordsFile+'.tmp',recordsFile);
  } catch(err) {
    console.error('Could not save standings:',err.message);
  }
}
function complete(room) {
  const [a,b] = room.players;
  if(!a||!b||(!a.forfeit&&!b.forfeit&&(!engine.finished(a.run)||!engine.finished(b.run))))return;
  const cmp = a.forfeit ? (b.forfeit?0:-1) : b.forfeit ? 1 : engine.compare(a.run,b.run);
  room.winner = cmp>0?0:cmp<0?1:-1;
  room.phase='ended';
  const record = records[room.code] ||= {matches:0,players:{}};
  record.matches++;
  room.players.forEach((p,i)=>{
    const key = 'p:'+p.name.toLowerCase();
    const row = record.players[key] ||= {name:p.name,wins:0,losses:0,ties:0,best:0};
    row[room.winner===-1?'ties':room.winner===i?'wins':'losses']++;
    row.best = Math.max(row.best,p.run.cleared);
  });
  persist();
}
function resetLobby(room) {
  room.players=room.players.filter(p=>p&&!p.departed);
  while(room.players.length<2)room.players.push(null);
  for(const p of room.players)if(p){p.run=null;p.forfeit=false;}
  room.phase='lobby';
  room.winner=null;
}
function launch(room) {
  if(room.players.some(p=>!p||p.departed))fault('Wait for a second defender to join.');
  if(room.phase==='playing')fault('A duel is already underway.');
  const seed = randomInt(0,2**32);
  for(const p of room.players){p.run=engine.newRun({...room.opts,seed});p.forfeit=false;}
  room.round++;
  room.phase='playing';
  room.winner=null;
}
async function body(req) {
  let size=0;
  const chunks=[];
  for await(const chunk of req) {
    size+=chunk.length;
    if(size>4096)fault('Request is too large.',413);
    chunks.push(chunk);
  }
  try {
    const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!value || typeof value!=='object' || Array.isArray(value))fault('Invalid request.');
    return value;
  } catch { fault('Invalid request.'); }
}
function respond(res,value,status=200){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(value));
}
const server = http.createServer(async (req,res)=>{
  try{
    const route = new URL(req.url,'http://local').pathname;
    if(req.headers.origin && req.headers.origin===allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin',allowedOrigin);
      res.setHeader('Vary','Origin');
      res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers','Content-Type,Authorization');
    }
    if(req.method==='OPTIONS' && route.startsWith('/api/')){res.writeHead(204);res.end();return;}
    if(req.method==='GET' && (route==='/'||route==='/index.html')) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});
      res.end(html);return;
    }
    if(!route.startsWith('/api/'))fault('Page not found.',404);
    const auth = String(req.headers.authorization||'').replace(/^Bearer /,'');
    if(req.method==='GET' && route==='/api/health'){respond(res,{ok:true});return;}
    const match = route.match(/^\/api\/rooms\/(\d{3}-[A-Z]{3})(?:\/(state|join|start|act|leave|standings))?$/);
    if(req.method==='GET' && match?.[2]==='standings') {
      const code=match[1], record=records[code];
      if(!record && !rooms.has(code))fault('No room with that code was found.',404);
      const rows=Object.values(record?.players||{}).sort((a,b)=>b.wins-a.wins||b.best-a.best||a.name.localeCompare(b.name));
      respond(res,{matches:record?.matches||0,rows});return;
    }
    if(req.method==='GET' && match?.[2]==='state') {
      const room=getRoom(match[1]), session=member(room,auth);room.seen=Date.now();
      respond(res,snapshot(room,session));return;
    }
    if(req.method!=='POST')fault('Page not found.',404);
    if(route==='/api/rooms'||match?.[2]==='join'){
      const ip=req.socket.remoteAddress, now=Date.now();
      const limit=rates.get(ip)||{ends:now+60000,count:0};
      if(now>=limit.ends){limit.ends=now+60000;limit.count=0;}
      rates.set(ip,limit);
      if(++limit.count>40)fault('Too many joins. Try again in one minute.',429);
    }
    const data=await body(req);
    if(route==='/api/rooms'){
      if(rooms.size>=350)fault('The server is full. Try again later.',503);
      const name=safeName(data.name), code=makeCode(), p=player(name);
      const room={code,phase:'lobby',players:[p,null],watchers:new Set(),opts:config(data.opts),winner:null,round:0,seen:Date.now()};
      rooms.set(code,room);
      respond(res,{token:p.token,state:snapshot(room,{index:0,watch:false})},201);return;
    }
    if(!match)fault('Page not found.',404);
    const room=getRoom(match[1]), op=match[2];room.seen=Date.now();
    if(op==='join'){
      const name=safeName(data.name);
      if(data.watch===true){
        if(room.watchers.size>=24)fault('This room has reached its spectator limit.',409);
        const id=token();room.watchers.add(id);
        respond(res,{token:id,state:snapshot(room,{index:-1,watch:true})});return;
      }
      if(room.phase==='ended' && room.players.some(p=>!p||p.departed))resetLobby(room);
      if(room.phase==='playing' || room.players.every(Boolean))fault('Both defender spots are taken. Join as a spectator instead.',409);
      if(room.players.some(p=>p?.name.toLowerCase()===name.toLowerCase()))fault('That display name is already in this room.',409);
      const i=room.players[0]?1:0,p=player(name);room.players[i]=p;
      respond(res,{token:p.token,state:snapshot(room,{index:i,watch:false})});return;
    }
    const session=member(room,auth), p=room.players[session.index];
    if(op==='leave'){
      if(session.watch)room.watchers.delete(auth);
      else if(room.phase==='playing'){
        p.departed=true;
        if(!engine.finished(p.run))p.forfeit=true;
        complete(room);
      } else {
        room.players[session.index]=null;
        resetLobby(room);
      }
      respond(res,{ok:true});return;
    }
    if(session.watch)fault('Spectators can only watch.',403);
    if(op==='start'){
      if(session.index!==0)fault('Only the host can start the duel.',403);
      launch(room);
    } else if(op==='act'){
      if(room.phase!=='playing'||p.forfeit)fault('Your current defense has ended.',409);
      const error=engine.action(p.run,data);
      if(error)fault(error,409);
    } else fault('Page not found.',404);
    respond(res,snapshot(room,session));
  }catch(err){
    if(!err.status) console.error(err);
    if(!res.headersSent) respond(res,{error:err.status?err.message:'Unexpected server error.'},err.status||500);
    else res.end();
  }
});
setInterval(()=>{
  for(const room of rooms.values()){
    if(room.phase!=='playing')continue;
    for(const p of room.players)if(!p.forfeit)engine.tick(p.run,engine.STEP);
    complete(room);
  }
},engine.STEP*1000).unref();
setInterval(()=>{
  const now=Date.now();
  for(const [code,room] of rooms)if(now-room.seen>roomLife)rooms.delete(code);
  for(const [ip,rate] of rates)if(now>=rate.ends)rates.delete(ip);
},60000).unref();
server.listen(Number(process.env.PORT || 8080),process.env.HOST || '0.0.0.0',()=>{
  console.log('Rampart Run listening on port '+server.address().port);
});
