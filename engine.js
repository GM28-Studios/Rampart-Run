'use strict';
const Keep = (() => {
  const towers = {
    arrow:{name:'Archer', icon:'➶', cost:45, range:2.65, rate:.52, damage:13, color:'#efd18a', info:'Fast shots at the lead raider'},
    mortar:{name:'Mortar', icon:'✹', cost:75, range:2.85, rate:1.46, damage:31, color:'#f1a271', info:'Blast damage to clustered raiders'},
    frost:{name:'Frost', icon:'❄', cost:55, range:2.15, rate:.79, damage:7, color:'#9de4ed', info:'Slows raiders for 1.4 seconds'},
    spikes:{name:'Barricade', icon:'▥', cost:35, range:.44, rate:.88, damage:17, color:'#c9abf2', info:'Lane trap that slows and damages passing raiders'}
  };
  const levels = {
    scout:{name:'Scout', hp:.78, speed:.92, coins:165, gate:23, extra:0},
    guard:{name:'Guard', hp:1, speed:1, coins:145, gate:18, extra:0},
    siege:{name:'Siege', hp:1.29, speed:1.09, coins:130, gate:15, extra:2},
    iron:{name:'Iron', hp:1.57, speed:1.14, coins:120, gate:12, extra:3}
  };
  const maps = {
    pine:{name:'Pine Pass', bends:[[0,2],[2,2],[2,5],[5,5],[5,2],[7,2]]},
    frost:{name:'Frost Ford', bends:[[0,5],[1,5],[1,2],[4,2],[4,4],[6,4],[6,6],[7,6]]}
  };
  const MAX = 15, STEP = .05;
  function hash(s) {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  }
  function random(seed) {
    let n = seed >>> 0;
    return () => {
      n = (n + 0x6d2b79f5) >>> 0;
      let z = Math.imul(n ^ (n >>> 15), n | 1);
      z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };
  }
  function path(map, side) {
    const bends = maps[map].bends;
    const result = [bends[0].slice()];
    for (const [x,y] of bends.slice(1)) {
      let [a,b] = result[result.length-1];
      while (a !== x || b !== y) {
        a += Math.sign(x-a);
        b += Math.sign(y-b);
        result.push([a,b]);
      }
    }
    return result.map(([x,y]) => [side === 'east' ? 7-x : x,y]);
  }
  function newRun(opts = {}) {
    const mode = Object.hasOwn(levels,opts.mode) ? opts.mode : 'guard';
    const map = Object.hasOwn(maps,opts.map) ? opts.map : 'pine';
    const side = opts.side === 'east' ? 'east' : 'west';
    return {mode,map,side,seed:opts.seed >>> 0, path:path(map,side), wave:1, cleared:0,
      coins:levels[mode].coins, gate:levels[mode].gate, maxGate:levels[mode].gate,
      kills:0, phase:'prep', clock:0, elapsed:0, towers:{}, mobs:[], queue:[], fx:[], serial:0};
  }
  const price = (t) => Math.round(towers[t.kind].cost * (t.lv === 1 ? .78 : 1.02));
  const range = (t) => towers[t.kind].range + (t.kind === 'spikes' ? 0 : .27*(t.lv-1));
  const sell = (t) => Math.floor(t.spent*.65);
  function event(s,type,extra={}) {
    s.fx.push({id:++s.serial,type,at:s.clock,...extra});
    if (s.fx.length > 40) s.fx.shift();
  }
  function start(s) {
    if (s.phase !== 'prep') return 'Wait for the current wave to end.';
    const r = random(s.seed ^ hash('wave-'+s.wave));
    const d = levels[s.mode];
    let time = .85+r()*.45;
    const count = 7 + s.wave*2 + d.extra;
    for (let i=0;i<count;i++) {
      const roll = r();
      const kind = s.wave % 5 === 0 && i === count-1 ? 'boss' :
        s.wave >= 4 && roll < .23 ? 'heavy' : s.wave >= 2 && roll < .51 ? 'runner' : 'raider';
      const base = {raider:[31,1.23,1,3], runner:[22,1.94,1,3], heavy:[78,.82,2,5],boss:[265,.68,4,13]}[kind];
      const hp = Math.round(base[0]*(1+.22*(s.wave-1)+.016*(s.wave-1)**2)*d.hp*(.92+r()*.16));
      s.queue.push({kind,time,hp,max:hp,speed:base[1]*d.speed*(1+s.wave*.012),loss:base[2],reward:base[3]});
      time += Math.max(.29,.82-s.wave*.033)*(.68+r()*.63);
    }
    s.elapsed = 0;
    s.phase = 'wave';
    event(s,'start');
    return null;
  }
  function action(s,a) {
    if (!s || !a || !['prep','wave'].includes(s.phase)) return 'This defense has ended.';
    if (a.type === 'start') return start(s);
    const {x,y} = a;
    if (![x,y].every(v=>Number.isInteger(v) && v>=0 && v<8)) return 'Select a tile on the board.';
    const key = y*8+x;
    const t = s.towers[key];
    if (a.type === 'build') {
      if (!Object.hasOwn(towers,a.kind)) return 'Choose a defense.';
      const road = s.path.findIndex(([a,b])=>a===x && b===y);
      if (t) return 'That tile already has a defense.';
      if (a.kind === 'spikes' ? road<=0 || road===s.path.length-1 : road>=0) {
        return a.kind === 'spikes' ? 'Place barricades on the lane between the entrance and gate.' : 'Build towers on grass beside the lane.';
      }
      const cost = towers[a.kind].cost;
      if (s.coins < cost) return 'You need more coins.';
      s.towers[key] = {kind:a.kind,x,y,lv:1,wait:.2,spent:cost};
      s.coins -= cost;
      event(s,'build',{x,y});
      return null;
    }
    if (!t) return 'Select an existing defense.';
    if (a.type === 'upgrade') {
      if (t.lv === 3) return 'This defense is already level 3.';
      const cost = price(t);
      if (s.coins < cost) return 'You need more coins.';
      t.lv++;
      t.spent += cost;
      s.coins -= cost;
      event(s,'upgrade',{x,y});
      return null;
    }
    if (a.type === 'sell' && s.phase === 'prep') {
      s.coins += sell(t);
      delete s.towers[key];
      event(s,'sell',{x,y});
      return null;
    }
    return 'You can sell defenses between waves.';
  }
  function position(s,m) {
    const p = Math.max(0,Math.min(m.p,s.path.length-1));
    const i = Math.floor(p), t = p-i;
    const [x,y] = s.path[i], [a,b] = s.path[i+1] || s.path[i];
    return [x+(a-x)*t,y+(b-y)*t];
  }
  function tick(s,dt) {
    if (s.phase !== 'wave') return;
    s.clock += dt;
    s.elapsed += dt;
    while (s.queue.length && s.queue[0].time<=s.elapsed) {
      s.mobs.push({...s.queue.shift(),p:-.28,slow:0,id:++s.serial});
    }
    for (const m of s.mobs) {
      m.p += m.speed*dt*(m.slow>0 ? .56 : 1);
      m.slow = Math.max(0,m.slow-dt);
      if (m.p >= s.path.length-1) {
        s.gate = Math.max(0,s.gate-m.loss);
        m.leaked = true;
        event(s,'leak');
      }
    }
    s.mobs = s.mobs.filter(m=>!m.leaked);
    if (!s.gate) {
      s.phase = 'lost';
      event(s,'lost');
      return;
    }
    for (const t of Object.values(s.towers)) {
      t.wait = Math.max(0,t.wait-dt);
      if (t.wait > 0) continue;
      const r = range(t), specs = towers[t.kind];
      const target = s.mobs.reduce((best,m)=>{
        if (m.hp<=0 || (best && best.p>=m.p)) return best;
        const [x,y] = position(s,m);
        return Math.hypot(x-t.x,y-t.y)<=r ? m : best;
      },null);
      if (!target) continue;
      const damage = Math.round(specs.damage*(1+.66*(t.lv-1)));
      t.wait = specs.rate*(1-.10*(t.lv-1));
      target.hp -= damage;
      const [x,y] = position(s,target);
      if (t.kind === 'mortar') {
        for (const m of s.mobs) if (m!==target && m.hp>0) {
          const [a,b] = position(s,m);
          if (Math.hypot(a-x,b-y)<=.86+.11*t.lv) m.hp -= Math.round(damage*.75);
        }
      }
      if (t.kind === 'frost' || t.kind === 'spikes') target.slow = t.kind==='frost' ? 1.4 : .58;
      event(s,'shot',{kind:t.kind,x:t.x,y:t.y,a:x,b:y});
    }
    s.mobs = s.mobs.filter(m=>{
      if (m.hp>0) return true;
      s.kills++;
      s.coins += m.reward;
      return false;
    });
    if (!s.queue.length && !s.mobs.length) {
      s.cleared++;
      s.coins += 23+5*s.wave;
      event(s,'clear');
      if (s.wave === MAX) {
        s.phase = 'won';
        event(s,'won');
      } else {
        s.wave++;
        s.phase = 'prep';
      }
    }
  }
  const finished = (s) => s.phase === 'lost' || s.phase === 'won';
  function compare(a,b) {
    const distance = Math.sign(a.cleared-b.cleared);
    if (distance) return distance;
    if (a.phase==='lost' && b.phase==='lost' && Math.abs(a.elapsed-b.elapsed)>.05) {
      return Math.sign(a.elapsed-b.elapsed);
    }
    return Math.sign(a.gate-b.gate) || Math.sign(a.kills-b.kills);
  }
  return {towers,levels,maps,MAX,STEP,hash,random,price,sell,range,newRun,action,tick,position,finished,compare};
})();
