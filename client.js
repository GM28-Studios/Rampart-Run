document.addEventListener('DOMContentLoaded', () => {
  const source = '<!doctype html>\n'+document.documentElement.outerHTML;
  const $ = id => document.getElementById(id);
  const local = {
    read(key,fallback,scope=localStorageSafe()) {
      try { return JSON.parse(scope?.getItem('rampart.'+key)) ?? fallback; }
      catch { return fallback; }
    },
    write(key,value,scope=localStorageSafe()) {
      try { scope?.setItem('rampart.'+key,JSON.stringify(value)); } catch {}
    }
  };
  function localStorageSafe(){try{return window.localStorage;}catch{return null;}}
  function sessionStorageSafe(){try{return window.sessionStorage;}catch{return null;}}
  const defaults={name:'',theme:'natural',motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,mute:false,mode:'guard',map:'pine',side:'random'};
  let prefs={...defaults,...local.read('prefs',{})};
  let game=null, run=null, selection=null, choice=null, paused=false, view=0, popup='', shownEnd='', noteUntil=0;
  let lastDraw=performance.now(), stepDebt=0, netUpdate=performance.now(), lastSave=0, uiKey='', labelKey='', heard=null, heardId=0;
  let session=local.read('room',null,sessionStorageSafe());
  let room=null, onlineActive=false, busy=false, polling=false, pollGeneration=0, offlineMessage='';
  const date=()=>new Date().toISOString().slice(0,10);
  const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  const field=$('field'), dialog=$('dialog'), modalBody=$('modal-body');
  const tiles=[], kinds=Object.keys(Keep.towers);
  const soundSpec={build:[420,670,.10,'triangle',.095], upgrade:[610,955,.17,'triangle',.12],
    sell:[450,270,.11,'triangle',.085], start:[300,490,.24,'triangle',.16],
    clear:[590,860,.26,'sine',.16], leak:[125,64,.19,'triangle',.19],
    lost:[240,73,.57,'triangle',.17],won:[510,1010,.45,'sine',.19],
    arrow:[730,320,.065,'triangle',.045],mortar:[144,39,.19,'triangle',.12],
    frost:[660,1000,.11,'sine',.053],spikes:[224,91,.075,'square',.037],sample:[410,630,.12,'sine',.12]};
  let audio=null, lastShot=-Infinity;
  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if(prefs.mute || !Audio) return;
    try {
      audio ||= new Audio();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{}
  }
  function sound(type) {
    if(prefs.mute||audio?.state!=='running'||!soundSpec[type])return;
    const [from,to,length,wave,volume]=soundSpec[type];
    const oscillator=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
    oscillator.type=wave;oscillator.frequency.setValueAtTime(from,now);
    oscillator.frequency.exponentialRampToValueAtTime(to,now+length);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.exponentialRampToValueAtTime(volume,now+.012);
    gain.gain.exponentialRampToValueAtTime(.001,now+length);
    oscillator.connect(gain);gain.connect(audio.destination);
    oscillator.start(now);oscillator.stop(now+length+.01);
  }
  document.addEventListener('pointerdown',unlock);
  document.addEventListener('keydown',unlock);
  function updateMute() {
    $('mute').textContent=prefs.mute?'Sound off':'Sound on';
    $('mute').setAttribute('aria-pressed',String(prefs.mute));
  }
  function savePrefs(){local.write('prefs',prefs);updateMute();}
  $('mute').onclick=()=>{
    prefs.mute=!prefs.mute;savePrefs();
    if(!prefs.mute){unlock();setTimeout(()=>sound('sample'),85);}
  };
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  const heading=(title,body)=>{
    $('dialog-title').textContent=title;
    modalBody.innerHTML=body;
    if(!dialog.open)dialog.showModal();
  };
  function modal(type,title,body){popup=type;heading(title,body);}
  dialog.addEventListener('close',()=>{if(dialog.open)return;if(popup==='lobby'){onlineActive=false;pollGeneration++;}popup='';});
  $('close').onclick=()=>dialog.close();
  function buttons(items){return '<div class="row">'+items.map(([id,label,cls='secondary'])=>'<button type="button" class="'+cls+'" id="'+id+'">'+label+'</button>').join('')+'</div>';}
  function options(source,active){
    return Object.entries(source).map(([value,data])=>'<option value="'+value+'"'+(value===active?' selected':'')+'>'+esc(data.name||data)+'</option>').join('');
  }
  function formFields(opts=prefs) {
    return '<div class="fields"><label>Map<select name="map">'+options(Keep.maps,opts.map)+'</select></label>'
    +'<label>Raid direction<select name="side">'+options({random:'Random',west:'West entrance',east:'East entrance'},opts.side)+'</select></label></div>';
  }
  function difficulty(active) {
    return '<label>Difficulty<select name="mode">'+options(Keep.levels,active)+'</select></label><p class="muted" id="level-info"></p>';
  }
  function diffInfo(mode) {
    const d=Keep.levels[mode];
    return d.coins+' starting coins · '+d.gate+' gate health'+(mode==='guard'?' · Standard raids':mode==='scout'?' · Slower, weaker raiders':' · Faster, stronger raiders');
  }
  function wireDifficulty(form){
    const label=$('level-info');
    const update=()=>{label.textContent=diffInfo(form.elements.mode.value);};
    form.elements.mode.onchange=update;update();
  }
  function setup(type) {
    const hard=type==='hard', pass=type==='pass', daily=type==='daily';
    if(daily){
      const day=date(), r=Keep.random(Keep.hash(day));
      const dailyMap=r()<.5?'pine':'frost',side=r()<.5?'west':'east';
      modal(type,'Daily Challenge','<p>Everyone gets the same map and raid schedule today. Your best result stays on this device.</p><p><b>'+Keep.maps[dailyMap].name+'</b> · '+(side==='west'?'West':'East')+' entrance · Guard difficulty</p>'+buttons([['launch','Start daily raid','primary']]));
      $('launch').onclick=()=>startLocal('daily',{map:dailyMap,side,mode:'guard',seed:Keep.hash(day)},null,day);
      return;
    }
    modal(type,pass?'Pass & Play':hard?'Iron Siege':'Solo Defense',
      '<p>'+(pass?'Take turns defending against the same raid on this device. Clear more waves or survive longer in the last wave to win.':hard?'Start with fewer coins and face heavier, faster raids.':'Build defenses around the lane and spend the coins you earn on upgrades between waves.')+'</p>'
      +'<form id="game-setup">'+(pass?'<div class="fields"><label>First defender<input name="one" maxlength="20" required value="'+esc(prefs.name||'Player 1')+'"></label><label>Second defender<input name="two" maxlength="20" required value="Player 2"></label></div>':'')
      +(hard?'':difficulty(prefs.mode))+formFields()+'<button class="primary">Start defense</button></form>');
    const form=$('game-setup');
    if(!hard)wireDifficulty(form);
    form.onsubmit=e=>{
      e.preventDefault();
      const values=Object.fromEntries(new FormData(form));
      const opts={mode:hard?'iron':values.mode,map:values.map,
        side:values.side==='random'?(randomSeed()%2?'west':'east'):values.side,seed:randomSeed()};
      if(!hard)prefs.mode=opts.mode;
      prefs.map=opts.map;prefs.side=values.side;savePrefs();
      startLocal(pass?'pass':'solo',opts,pass?[values.one.trim()||'Player 1',values.two.trim()||'Player 2']:null);
    };
  }
  function rules(){
    modal('rules','How to play','<p>Stop raiders before they reach the gate. Clear all 15 waves to win. Every wave pays coins, and tougher enemies arrive as you progress.</p>'
      +'<p>Choose a defense, then click or tap a tile. Towers go on grass. Barricades go on the lane. Select an existing defense to upgrade it to level 3 or sell it between waves.</p>'
      +'<p>Archers target the leading raider. Mortars are better against groups. Frost towers slow raiders so other defenses can land more shots. Put barricades inside tower range.</p>'
      +'<p><b>Keyboard</b> · 1–4 choose a defense, arrows move tile focus, Enter places or selects it, U upgrades, and Space starts a wave when the board is focused.</p>'
      +'<p><b>Survival duels</b> · Both defenders face the same raid. More completed waves wins. If both fall in the same wave, longer survival in that wave wins. Remaining gate health and defeated raiders break further ties.</p>');
  }
  function settings(){
    modal('settings','Customize','<form id="preferences"><label>Display name<input name="name" maxlength="20" value="'+esc(prefs.name)+'" placeholder="Used in online rooms"></label>'
      +'<label>Board colors<select name="theme">'+options({natural:'Map colors',winter:'Winter stone',dusk:'Dusk'},prefs.theme)+'</select></label>'
      +'<label>Effects<select name="motion">'+options({full:'Full effects',low:'Reduced motion'},prefs.motion?'full':'low')+'</select></label><button class="primary">Save preferences</button></form>');
    $('preferences').onsubmit=e=>{
      e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));
      Object.assign(prefs,{name:values.name.trim(),theme:values.theme,motion:values.motion==='full'});
      savePrefs();dialog.close();
    };
  }
  function refreshHome(){
    const saved=local.read('save',null);
    $('resume').hidden=!saved||Keep.finished(saved.run)&&!(saved.kind==='pass'&&saved.turn===0);
    $('daily-date').textContent=new Date(date()+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})+' UTC';
    const best=local.read('daily',{})[date()];
    $('daily-score').textContent=best?'Your best · '+best.cleared+' / '+Keep.MAX+' waves cleared':'The same raid for everyone today';
  }
  function startLocal(kind,opts,names,day=null) {
    onlineActive=false;
    room=null;
    game={kind,opts,names,day,turn:0,first:null,run:Keep.newRun(opts)};
    enter(game.run,0);
    saveRun();
  }
  function enter(state,index) {
    run=state;view=index;selection=null;choice=null;paused=false;uiKey='';labelKey='';shownEnd='';heard=null;noteUntil=0;
    lastDraw=performance.now();stepDebt=0;
    if(dialog.open)dialog.close();
    $('home').hidden=true;$('game').hidden=false;document.body.classList.add('in-game');
    $('board-note').textContent='';boardPainter.resize();
    window.scrollTo(0,0);
    render();
  }
  function home() {
    saveRun();
    if(dialog.open)dialog.close();
    onlineActive=false;pollGeneration++;
    game=null;run=null;room=null;paused=false;
    $('game').hidden=true;$('home').hidden=false;document.body.classList.remove('in-game');
    refreshHome();window.scrollTo(0,0);
  }
  function homeRequest(){
    if(!game){home();return;}
    if(game.kind==='online' && room?.phase==='playing'){
      modal('exit','Return to menu?','<p>The room will keep running. You can rejoin from Play With Friends.</p>'+buttons([['back','Keep playing'],['go-home','Return to menu','primary']]));
      $('back').onclick=()=>dialog.close();$('go-home').onclick=home;return;
    }
    home();
  }
  function saveRun() {
    if(game && game.kind!=='online'){
      local.write('save',game);lastSave=performance.now();
    }
  }
  function report(message) {
    $('board-note').textContent=message;
    noteUntil=performance.now()+4300;
  }
  function use(action) {
    if(!run || paused || isSpectator() || Keep.finished(run))return;
    if(game.kind==='online'){
      if(room.phase!=='playing')return;
      mutate('act',action);
      return;
    }
    const result=Keep.action(run,action);
    if(result)report(result);
    else saveRun();
    render();
  }
  function isSpectator(){return game?.kind==='online'&&(room?.watch||room?.me!==view);}
  function selectTile(x,y) {
    const t=run?.towers[y*8+x];
    selection=[x,y];
    if(!paused&&!t&&choice&&!isSpectator()&&!Keep.finished(run)){
      use({type:'build',x,y,kind:choice});
    }
    render();
  }
  function choose(kind){
    if(!run||isSpectator()||Keep.finished(run))return;
    choice=kind;selection=null;render();
  }
  function selectedAction(type) {
    if(selection)use({type,x:selection[0],y:selection[1]});
  }
  kinds.forEach((kind,i)=>{
    const t=Keep.towers[kind],button=document.createElement('button');
    button.type='button';button.id='tool-'+kind;button.innerHTML='<b><span style="color:'+t.color+'" aria-hidden="true">'+t.icon+'</span> '+t.name+'</b><small>'+t.cost+' coins · <kbd>'+(i+1)+'</kbd></small>';
    button.onclick=()=>{choose(kind);(tiles[selection?selection[1]*8+selection[0]:0]).focus({preventScroll:true});};$('shop').append(button);
  });
  for(let i=0;i<64;i++){
    const tile=document.createElement('button');
    tile.type='button';tile.className='tile';tile.tabIndex=i===0?0:-1;
    const x=i%8,y=Math.floor(i/8);
    tile.onclick=()=>selectTile(x,y);
    tile.onfocus=()=>tiles.forEach((item,j)=>{item.tabIndex=j===i?0:-1;});
    tile.onkeydown=e=>{
      const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(move){e.preventDefault();tiles[Math.min(7,Math.max(0,y+move[1]))*8+Math.min(7,Math.max(0,x+move[0]))].focus();}
      if(e.code==='Space'){e.preventDefault();if(!e.repeat&&!$('ready').disabled&&!$('ready').hidden)$('ready').click();}
    };
    tiles.push(tile);$('tiles').append(tile);
  }
  document.addEventListener('keydown',e=>{
    if(!run||dialog.open||paused||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    if(/^[1-4]$/.test(e.key))choose(kinds[Number(e.key)-1]);
    if(e.key.toLowerCase()==='u')selectedAction('upgrade');
  });
  $('upgrade').onclick=()=>selectedAction('upgrade');
  $('sell').onclick=()=>selectedAction('sell');
  $('ready').onclick=()=>{
    if(Keep.finished(run)){
      if(game.kind==='online' && room?.phase==='ended') showOnlineResult();
      else handleEnd(true);
      return;
    }
    use({type:'start'});
  };
  $('pause').onclick=()=>{
    if(paused){paused=false;render();return;}
    paused=true;render();saveRun();
  };
  function render() {
    if(!run||!game)return;
    const s=run,t=selection&&s.towers[selection[1]*8+selection[0]];
    const count=s.queue.length+s.mobs.length,spectator=isSpectator(),end=Keep.finished(s);
    $('game-title').textContent=Keep.maps[s.map].name;
    $('game-mode').textContent=game.kind==='online'?'Survival duel · Room '+room.code:game.kind==='pass'?'Pass & Play · '+game.names[game.turn]:game.kind==='daily'?'Daily Challenge · Guard':Keep.levels[s.mode].name+' · Solo Defense';
    $('wave').textContent=s.wave+' / '+Keep.MAX;$('coins').textContent=s.coins;$('gate').textContent=s.gate+' / '+s.maxGate;$('kills').textContent=s.kills;
    $('pause').hidden=game.kind==='online'||end;
    $('pause').textContent=paused?'Resume':'Pause';
    $('match-share').hidden=game.kind!=='online';
    const forfeited=game.kind==='online'&&room.players[view]?.forfeit;
    const label=paused?'Paused':forfeited?'Defense forfeited':s.phase==='prep'?'Prepare for wave '+s.wave:s.phase==='wave'?(s.elapsed<.8?'Raid approaching':'Wave '+s.wave+' underway'):s.phase==='won'?'Keep defended':'Gate overrun';
    const status=offlineMessage&&game.kind==='online'?offlineMessage:paused?'Resume to continue the defense.':end||forfeited?(game.kind==='online'&&room.phase==='playing'?'Waiting for the other defender to finish.':s.cleared+' of '+Keep.MAX+' waves cleared.'):s.phase==='prep'?(spectator?'Waiting for the defender to start.':s.wave===1?'Choose a defense and protect the lane before starting.':'Spend the wave bonus or start when you’re ready.'):count+' raiders left in this wave.';
    if($('phase').textContent!==label)$('phase').textContent=label;
    if($('status').textContent!==status)$('status').textContent=status;
    $('ready').hidden=forfeited&&room?.phase!=='ended'||spectator&&room?.phase!=='ended'||(!end&&s.phase==='wave')||(game.kind==='online'&&end&&room.phase!=='ended');
    if(game.kind==='online' && room.phase==='ended')$('ready').hidden=false;
    $('ready').disabled=paused||busy;
    $('ready').textContent=end||room?.phase==='ended'?(game.kind==='pass'&&game.turn===0?'Pass to '+game.names[1]:'View results'):'Start wave '+s.wave;
    $('workbench').hidden=spectator||end||forfeited;
    kinds.forEach(kind=>$('tool-'+kind).setAttribute('aria-pressed',String(choice===kind)));
    $('shop-desc').textContent=choice?Keep.towers[choice].info+' · Select a tile.':'Choose a defense, or select a built tower to upgrade it.';
    $('inspect').hidden=!t||spectator;
    if(t&&!spectator){
      $('inspect-title').textContent=Keep.towers[t.kind].name+' · Level '+t.lv;
      $('inspect-detail').textContent=Keep.towers[t.kind].info;
      $('upgrade').textContent=t.lv<3?'Upgrade · '+Keep.price(t):'Max level';
      $('upgrade').disabled=t.lv===3||s.coins<Keep.price(t)||paused||end||busy||forfeited;
      $('sell').textContent='Sell · '+Keep.sell(t);
      $('sell').disabled=s.phase!=='prep'||paused||busy||forfeited;
    }
    if(performance.now()>noteUntil){
      const note=spectator?'Spectating '+room.players[view].name+'.':'Build on grass. Place barricades on the marked lane.';
      if($('board-note').textContent!==note)$('board-note').textContent=note;
    }
    const mapKey=s.map+s.side+Object.entries(s.towers).map(([i,t])=>i+':'+t.kind+':'+t.lv).join('|');
    if(mapKey!==labelKey){
      labelKey=mapKey;
      tiles.forEach((tile,i)=>{
        const x=i%8,y=Math.floor(i/8), tower=s.towers[i];
        const road=s.path.findIndex(([a,b])=>a===x&&b===y);
        const name=tower?Keep.towers[tower.kind].name+' level '+tower.lv:road<0?'Grass':road===0?'Raid entrance':road===s.path.length-1?'Gate':'Lane';
        tile.setAttribute('aria-label',String.fromCharCode(65+x)+(1+y)+' · '+name);
      });
    }
    $('opponents').hidden=game.kind!=='online';
    if(game.kind==='online'){
      const rivalsKey=JSON.stringify([view,room.me,room.players.map(p=>p&&[p.name,p.run?.wave,p.run?.gate,p.run?.phase,p.forfeit])]);
      if(uiKey!==rivalsKey){
        uiKey=rivalsKey;
        $('rivals').innerHTML=room.players.map((p,i)=>p?'<div class="rival"><button class="secondary" type="button" data-view="'+i+'" aria-pressed="'+(view===i)+'">'+esc(p.name)+(room.me===i?' (you)':'')+' · '+(p.forfeit?'Forfeit':'Wave '+p.run.wave+' · Gate '+p.run.gate)+'</button></div>':'').join('');
      }
    }
  }
  $('rivals').onclick=e=>{
    const button=e.target.closest('[data-view]');
    if(!button||!room)return;
    view=Number(button.dataset.view);run=room.players[view].run;selection=null;choice=null;heard=null;
    render();
  };
  function statusSummary(s){
    return s.cleared+' / '+Keep.MAX+' waves · '+s.kills+' defeated · '+s.gate+' gate health';
  }
  function handleEnd(force=false) {
    if(!game||!run||game.kind==='online'||!Keep.finished(run))return;
    const key=game.kind+game.turn+game.opts.seed;
    if(!force&&shownEnd===key)return;
    shownEnd=key;
    if(game.kind==='daily'){
      const results=local.read('daily',{});
      if(!results[game.day]||Keep.compare(run,results[game.day])>0){
        const {cleared,elapsed,gate,kills,phase}=run;
        results[game.day]={cleared,elapsed,gate,kills,phase};
        local.write('daily',results);
      }
    }
    saveRun();
    const pass=game.kind==='pass';
    if(pass&&game.turn===0){
      modal('result','Pass to '+game.names[1],'<p>'+esc(game.names[0])+' finished their defense. Hand over the device for the same raid.</p>'+buttons([['next-player','Begin second defense','primary'],['results-home','Home']]));
      $('next-player').onclick=()=>{
        game.first=run;game.turn=1;game.run=Keep.newRun(game.opts);
        enter(game.run,0);saveRun();
      };
    } else {
      let title=run.phase==='won'?'Keep defended':'Gate overrun';
      let detail='<p>'+statusSummary(run)+'</p>';
      if(pass){
        const winner=Keep.compare(game.first,run);
        title=winner===0?'Duel tied':game.names[winner>0?0:1]+' wins';
        detail=game.names.map((name,i)=>'<p><b>'+esc(name)+'</b> · '+statusSummary(i?run:game.first)+'</p>').join('');
      }
      modal('result',title,detail+buttons([['retry','Play again','primary'],['results-home','Home']]));
      $('retry').onclick=()=>startLocal(game.kind,{...game.opts,seed:game.kind==='daily'?game.opts.seed:randomSeed()},game.names,game.day);
    }
    $('results-home').onclick=home;
  }
  const routeBase=document.querySelector('meta[name="rampart-server"]').content.trim().replace(/\/$/,'');
  const roomCode=value=>{
    const raw=String(value||'').toUpperCase().trim().replace(/[^A-Z0-9]/g,'').slice(0,6);
    return raw.length>3?raw.slice(0,3)+'-'+raw.slice(3):raw;
  };
  function roomLink(code){
    const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',code);return url.href;
  }
  async function api(path,{method='GET',data,token}={}){
    if(location.protocol==='file:')throw new Error('Open the hosted game to use online rooms. Solo and Pass & Play work in this file.');
    let response;
    try {
      response=await fetch(routeBase+'/api'+path,{method,cache:'no-store',signal:AbortSignal.timeout(5500),
        headers:{...(method==='POST'?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},
        body:data?JSON.stringify(data):undefined});
    } catch {throw new Error('Could not reach the room server. Check your connection and try again.');}
    if(!response.headers.get('content-type')?.includes('application/json')){
      throw new Error('Online rooms are unavailable on this copy. Open the hosted game connected to a room server.');
    }
    const parsed=await response.json();
    if(!response.ok)throw Object.assign(new Error(parsed.error||'The request failed.'),{status:response.status});
    return parsed;
  }
  function roomSession(info) {
    session=info;
    local.write('room',session,sessionStorageSafe());
  }
  function authPath(op) {return '/rooms/'+session.code+'/'+op;}
  function onlineMenu(code='') {
    const savedCode=session && session.code;
    modal('online','Play With Friends','<p>Defend separate keeps against the same raid. Compare how far each of you gets, or watch as a spectator.</p>'
      +'<form id="join-room"><label>Display name<input name="name" required maxlength="20" value="'+esc(prefs.name)+'" autocomplete="nickname"></label>'
      +'<label>Room code<input name="code" placeholder="123-ABC" autocomplete="off" maxlength="7" value="'+esc(code)+'"></label>'
      +'<div class="row"><button class="primary" name="role" value="player">Join room</button><button class="secondary" name="role" value="watch">Spectate</button></div>'
      +'<p class="error" id="online-error" role="status"></p></form>'
      +buttons([[ 'host-room','Host a room'],...(savedCode?[['reconnect','Rejoin '+esc(savedCode)]]:[])]));
    const form=$('join-room');
    form.elements.code.oninput=e=>{e.target.value=roomCode(e.target.value);};
    form.onsubmit=async e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(form)),code=roomCode(data.code);
      if(!/^\d{3}-[A-Z]{3}$/.test(code)){$('online-error').textContent='Enter a room code in the format 123-ABC.';return;}
      databaseForm(form,()=>{
        if(session?.code===code && e.submitter?.value!=='watch'){
          return api(authPath('state'),{token:session.token}).then(state=>({state,token:session.token}));
        }
        return api('/rooms/'+code+'/join',{method:'POST',data:{name:data.name,watch:e.submitter?.value==='watch'}});
      },data.name);
    };
    $('host-room').onclick=()=>hostMenu(form.elements.name.value);
    if(savedCode)$('reconnect').onclick=()=>databaseForm(form,()=>api(authPath('state'),{token:session.token}).then(state=>({state,token:session.token})));
  }
  function hostMenu(name){
    modal('host','Host a room','<p>Set the raid for both defenders. Share the room code once the lobby opens.</p><form id="hosting">'
      +'<label>Display name<input name="name" required maxlength="20" value="'+esc(name)+'" autocomplete="nickname"></label>'
      +difficulty(prefs.mode)+formFields()+'<button class="primary">Create room</button><p class="error" id="online-error" role="status"></p></form>');
    const form=$('hosting');wireDifficulty(form);
    form.onsubmit=e=>{
      e.preventDefault();const opts=Object.fromEntries(new FormData(form));
      const name=opts.name;
      if(opts.side==='random')opts.side=randomSeed()%2?'west':'east';
      databaseForm(form,()=>api('/rooms',{method:'POST',data:{name,opts}}),name);
    };
  }
  async function databaseForm(form,request,name){
    if(form.dataset.pending)return;
    form.dataset.pending='true';
    const initial=popup, buttons=form.querySelectorAll('button');
    buttons.forEach(button=>button.disabled=true);
    try {
      const result=await request();
      if(!dialog.open || popup!==initial || !form.isConnected)return;
      if(name){prefs.name=name.trim();savePrefs();}
      roomSession({code:result.state.code,token:result.token});onlineActive=true;offlineMessage='';
      pollGeneration++;
      applyRoom(result.state);
    }catch(err){
      if(err.status===401||err.status===404){
        if(initial==='online'&& session && (form.elements.code.value===session.code||!form.elements.code.value))roomSession(null);
      }
      if(form.isConnected)$('online-error').textContent=err.message;
    }finally{
      delete form.dataset.pending;
      buttons.forEach(button=>button.disabled=false);
    }
  }
  function shareMarkup(code) {
    return '<div class="code">'+esc(code)+'</div>'+buttons([['copy-code','Copy code'],['copy-link','Copy invite link']])+'<label>Invite link<input id="invite-url" readonly value="'+esc(roomLink(code))+'"></label><p id="copy-note" class="muted" role="status"></p>';
  }
  function wireShare(code){
    const copy=async(value,label)=>{
      try {await navigator.clipboard.writeText(value);$('copy-note').textContent=label+' copied.';}
      catch {
        if(value===code){
          const span=modalBody.querySelector('.code'),range=document.createRange();range.selectNodeContents(span);
          getSelection()?.removeAllRanges();getSelection()?.addRange(range);
        }else $('invite-url').select();
        $('copy-note').textContent='Selected for copying.';
      }
    };
    $('copy-code').onclick=()=>copy(code,'Code');$('copy-link').onclick=()=>copy(roomLink(code),'Invite link');
  }
  let lobbyKey='';
  function lobby(){
    const {code,players,opts,watchers,me}=room;
    const key=JSON.stringify([code,players.map(p=>p?.name),watchers,me,room.phase]);
    if(popup==='lobby'&&key===lobbyKey)return;
    lobbyKey=key;
    modal('lobby','Room lobby',shareMarkup(code)
      +'<p>'+esc(Keep.maps[opts.map].name)+' · '+Keep.levels[opts.mode].name+' · '+(opts.side==='west'?'West':'East')+' entrance</p>'
      +'<div>'+players.map((p,i)=>'<p><b>'+(p?esc(p.name):'Waiting for defender')+'</b>'+(i===0?' · Host':'')+(me===i?' · You':'')+'</p>').join('')+'</div>'
      +'<p class="muted">'+watchers+' watching</p><p id="room-error" class="error" role="status"></p>'
      +buttons([...(me===0?[['launch-room','Start duel','primary']]:[]),['leave-room','Leave room']]));
    wireShare(code);
    if(me===0){$('launch-room').disabled=players.some(p=>!p);$('launch-room').onclick=()=>mutate('start',{});}
    $('leave-room').onclick=()=>mutate('leave',{});
  }
  function share(){
    if(!room)return;
    modal('share','Invite to room',shareMarkup(room.code)+'<p id="room-error" class="error" role="status"></p>'
      +buttons([['leave-room',room.phase==='playing'&&!room.watch?'Forfeit &amp; leave room':'Leave room']]));
    wireShare(room.code);
    $('leave-room').onclick=()=>{
      if(room.phase==='playing'&&!room.watch){
        modal('forfeit','Forfeit this duel?','<p>Leaving now counts as a loss if your defense is still active.</p><p id="room-error" class="error" role="status"></p>'
          +buttons([['back-share','Go back'],['leave-room','Forfeit &amp; leave','primary']]));
        $('back-share').onclick=share;$('leave-room').onclick=()=>mutate('leave',{});
      }else mutate('leave',{});
    };
  }
  function applyRoom(next){
    const old=room;
    room=next;
    netUpdate=performance.now();
    if(next.phase==='lobby'){
      if(game?.kind==='online'){$('game').hidden=true;$('home').hidden=false;document.body.classList.remove('in-game');game=null;run=null;}
      lobby();return;
    }
    const init=game?.kind!=='online'||old?.round!==next.round||old?.code!==next.code;
    if(init){
      const index=next.me>=0?next.me:0;
      game={kind:'online'};
      popup='';
      enter(next.players[index].run,index);
    } else {
      if(!next.players[view]?.run)view=next.me>=0?next.me:next.players.findIndex(p=>p?.run);
      run=next.players[view]?.run;
      render();
    }
    if(next.phase==='ended'&&(init||old?.phase!=='ended'))showOnlineResult();
  }
  function showOnlineResult(){
    if(!room||room.phase!=='ended')return;
    const winner=room.winner===-1?'Duel tied':(room.players[room.winner]?.name||'Defender')+' wins';
    modal('duel-result',winner,room.players.filter(p=>p?.run).map(p=>'<p><b>'+esc(p.name)+'</b> · '+(p.forfeit?'Forfeited':statusSummary(p.run))+'</p>').join('')
      +'<p id="room-error" class="error" role="status"></p>'
      +buttons([...(room.me===0&&room.players.every(Boolean)&&room.players.every(p=>!p.departed)?[['rematch','Start rematch','primary']]:[]),['show-tally','Standings'],['duel-home','Home']]));
    if($('rematch'))$('rematch').onclick=()=>mutate('start',{});
    $('show-tally').onclick=()=>standings(room.code);
    $('duel-home').onclick=home;
  }
  async function mutate(op,data){
    if(busy||!session)return;
    busy=true;pollGeneration++;
    const code=session.code;
    try{
      const value=await api(authPath(op),{method:'POST',data,token:session.token});
      if(session?.code!==code||!onlineActive)return;
      offlineMessage='';
      if(op==='leave'){
        roomSession(null);home();
      }else applyRoom(value);
    }catch(err){
      if($('room-error')&&dialog.open)$('room-error').textContent=err.message;
      else report(err.message);
    }finally{busy=false;if(run)render();}
  }
  async function poll(){
    if(!onlineActive||!session||polling||busy)return;
    const generation=pollGeneration;
    polling=true;
    try{
      const next=await api(authPath('state'),{token:session.token});
      if(generation===pollGeneration&&onlineActive&&!busy){offlineMessage='';applyRoom(next);}
    }catch(err){
      if(generation!==pollGeneration)return;
      offlineMessage=err.message;
      if($('room-error')&&dialog.open)$('room-error').textContent=err.message;
      if(err.status===401||err.status===404){onlineActive=false;roomSession(null);}
      if(run)render();
    }finally{polling=false;}
  }
  function standings(code=room?.code||session?.code||''){
    modal('standings','Friend Standings','<p>Completed duels are ranked by wins within their room.</p><form id="lookup"><label>Room code<input name="code" value="'+esc(code)+'" placeholder="123-ABC" maxlength="7" required></label><button class="primary">View standings</button></form><div id="tally" role="status"></div>');
    const form=$('lookup');
    form.elements.code.oninput=e=>{e.target.value=roomCode(e.target.value);};
    form.onsubmit=async e=>{
      e.preventDefault();
      const val=roomCode(form.elements.code.value);
      if(!/^\d{3}-[A-Z]{3}$/.test(val)){$('tally').textContent='Enter a room code in the format 123-ABC.';return;}
      form.querySelector('button').disabled=true;
      try{
        const {matches,rows}=await api('/rooms/'+val+'/standings');
        if(!form.isConnected)return;
        $('tally').innerHTML=matches?'<p>'+matches+' completed '+(matches===1?'duel':'duels')+'</p><table><thead><tr><th>Defender</th><th>Wins</th><th>Losses</th><th>Ties</th><th>Best wave</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+r.wins+'</td><td>'+r.losses+'</td><td>'+r.ties+'</td><td>'+r.best+'</td></tr>').join('')+'</tbody></table>':'No completed duels in this room yet.';
      }catch(err){if(form.isConnected)$('tally').textContent=err.message;}
      finally{form.querySelector('button').disabled=false;}
    };
    if(code)form.requestSubmit();
  }
  function open(type){
    if(type==='home')homeRequest();
    if(['solo','pass','daily','hard'].includes(type))setup(type);
    if(type==='rules')rules();
    if(type==='settings')settings();
    if(type==='online')onlineMenu(roomCode(new URLSearchParams(location.search).get('room')));
    if(type==='standings')standings();
    if(type==='share')share();
    if(type==='resume'){
      const saved=local.read('save',null);
      if(saved){game=saved;enter(game.run,0);}
    }
  }
  document.addEventListener('click',e=>{
    const item=e.target.closest('[data-open]');
    if(item)open(item.dataset.open);
  });
  $('download').onclick=()=>{
    const url=URL.createObjectURL(new Blob([source],{type:'text/html;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='index.html';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  };
  function animate(now){
    const elapsed=Math.min(.25,Math.max(0,(now-lastDraw)/1000));
    lastDraw=now;
    if(run && game){
      const localGame=game.kind!=='online';
      if(localGame&&!paused&&run.phase==='wave'){
        stepDebt+=elapsed;
        while(stepDebt>=Keep.STEP){Keep.tick(run,Keep.STEP);stepDebt-=Keep.STEP;}
        if(now-lastSave>2200||run.phase!=='wave')saveRun();
      } else stepDebt=0;
      if(heard!==view+':'+(localGame?game.opts.seed+':'+game.turn:room.code+':'+room.round)){
        heard=view+':'+(localGame?game.opts.seed+':'+game.turn:room.code+':'+room.round);
        heardId=run.serial;
      }
      for(const f of run.fx){
        if(f.id<=heardId)continue;
        heardId=f.id;
        if(f.type!=='shot')sound(f.type);
        else if(now-lastShot>74){lastShot=now;sound(f.kind);}
      }
      boardPainter.draw(run,prefs.theme,selection,choice,prefs.motion,localGame?stepDebt:Math.min(.17,(now-netUpdate)/1000),heard);
      if(now-(animate.lastUI||0)>150){animate.lastUI=now;render();}
      if(localGame&&!dialog.open&&Keep.finished(run))handleEnd();
    }
    requestAnimationFrame(animate);
  }
  new ResizeObserver(()=>boardPainter.resize()).observe(field);
  let resizePending=false;
  function resizeScene(){
    if(resizePending)return;
    resizePending=true;requestAnimationFrame(()=>{resizePending=false;paintScene($('scenery'));});
  }
  window.addEventListener('resize',resizeScene);
  window.addEventListener('pagehide',saveRun);
  updateMute();refreshHome();resizeScene();
  document.fonts.ready.then(()=>{if(run)boardPainter.resize();});
  requestAnimationFrame(animate);setInterval(poll,240);
  const fromInvite=roomCode(new URLSearchParams(location.search).get('room'));
  if(/^\d{3}-[A-Z]{3}$/.test(fromInvite))onlineMenu(fromInvite);
});
