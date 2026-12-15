const boardPainter = (() => {
  const canvas = document.querySelector('#field');
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = base.height = 800;
  const ground = base.getContext('2d');
  let key = '', cell = {}, previous = [], visual = new Map(), lastFx = 0;
  function poly(g,pts,color) {
    g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=color;g.fill();
  }
  function oval(g,x,y,rx,ry,color) {
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=color;g.fill();
  }
  function resize() {
    const {width,height} = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio||1,3);
    canvas.width = Math.round(width*dpr);
    canvas.height = Math.round(height*dpr);
  }
  function terrain(s,theme) {
    const r = Keep.random(Keep.hash(s.map+theme));
    const snow=theme==='winter'||(theme==='natural'&&s.map==='frost'), dusk=theme==='dusk';
    const land=snow?['#58767a','#678489','#5c797c','#68858a']:dusk?['#464553','#53505f','#4a4857','#5c5363']:['#385944','#45664b','#3a5c4a','#4b6a50'];
    cell = {lane:snow?'#a6a69a':dusk?'#8a746c':'#a18b64',edge:snow?'#697e7c':dusk?'#6b5b60':'#635b43'};
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const a=x*100,b=y*100;
      ground.fillStyle=land[(x+y)%2+(r()>.58?2:0)];
      ground.fillRect(a,b,100,100);
      poly(ground,[[a,b],[a+100,b],[a+38,b+80]],'#dde4b008');
      poly(ground,[[a+100,b+10],[a+100,b+100],[a+2,b+100]],'#0a21151c');
      for(let i=0;i<6;i++){
        const u=a+7+r()*86,v=b+6+r()*88;
        poly(ground,[[u-4,v+3],[u+2,v-3],[u+5,v+4]],i%2?'#faf3d127':'#0b33272b');
      }
    }
    ground.lineCap='round';ground.lineJoin='round';
    const route=s.path.map(([x,y])=>[x*100+50,y*100+50]);
    const [ex,ey]=route[0], [gx,gy]=route.at(-1);
    route.unshift([ex<400?-20:820,ey]);
    route.push([gx<400?-20:820,gy]);
    for(const [width,color] of [[81,cell.edge],[69,cell.lane],[4,'#eed7a523']]){
      ground.lineWidth=width;ground.strokeStyle=color;ground.beginPath();
      route.forEach(([x,y],i)=>i?ground.lineTo(x,y):ground.moveTo(x,y));
      ground.stroke();
    }
    for(let i=1;i<route.length-2;i++){
      const [x,y]=route[i], [u,v]=route[i+1], mx=(x+u)/2,my=(y+v)/2;
      const angle=Math.atan2(v-y,u-x);
      ground.save();ground.translate(mx,my);ground.rotate(angle);
      poly(ground,[[-7,-7],[4,0],[-7,7],[-2,0]],'#332f2560');
      ground.restore();
    }
    ground.lineWidth=1;ground.strokeStyle='#142e295c';
    for(let j=1;j<8;j++){
      ground.beginPath();ground.moveTo(j*100,0);ground.lineTo(j*100,800);ground.moveTo(0,j*100);ground.lineTo(800,j*100);ground.stroke();
    }
    for(const [x,y,label,c] of [[ex,ey,'IN','#e0a67c'],[gx,gy,'GATE','#f4d789']]){
      ground.fillStyle='#182a25';ground.fillRect(x-34,y-26,68,52);
      ground.strokeStyle=c;ground.lineWidth=2;ground.strokeRect(x-34,y-26,68,52);
      ground.fillStyle=c;ground.font='700 24px Barlow, sans-serif';ground.textAlign='center';ground.textBaseline='middle';
      ground.fillText(label,x,y+1);
    }
  }
  function tower(t) {
    const x=t.x*100+50,y=t.y*100+56,c=Keep.towers[t.kind].color;
    oval(ctx,x+6,y+15,31,13,'#14232279');
    if(t.kind==='spikes'){
      poly(ctx,[[x-33,y-9],[x+25,y-17],[x+35,y+9],[x-27,y+17]],'#5c463c');
      for(let i=-24;i<=28;i+=12){
        poly(ctx,[[x+i-7,y+10],[x+i+5,y+10],[x+i-2,y-19]],c);
        poly(ctx,[[x+i-2,y-19],[x+i+5,y+10],[x+i+11,y+6]],'#6d598e');
      }
    } else {
      poly(ctx,[[x-29,y+8],[x-20,y-14],[x+17,y-22],[x+28,y-1],[x+24,y+19],[x-14,y+21]],'#263d36');
      poly(ctx,[[x-23,y-2],[x-23,y-28],[x+5,y-16],[x+5,y+11]],'#a3a492');
      poly(ctx,[[x+5,y+11],[x+24,y-1],[x+24,y-29],[x+5,y-16]],'#5b7167');
      poly(ctx,[[x-23,y-28],[x-7,y-40],[x+24,y-29],[x+5,y-16]],c);
      if(t.kind==='arrow'){
        poly(ctx,[[x-16,y-32],[x-11,y-45],[x+19,y-38],[x+18,y-30],[x+2,y-34],[x-5,y-27]],'#6f4a2d');
        poly(ctx,[[x-16,y-37],[x+20,y-49],[x+15,y-40],[x+21,y-35]],'#fff0c0');
      } else if(t.kind==='mortar'){
        poly(ctx,[[x-8,y-32],[x+3,y-50],[x+21,y-42],[x+13,y-25]],'#414a43');
        oval(ctx,x+13,y-45,10,6,c);oval(ctx,x+13,y-45,6,3,'#2a3934');
      } else {
        poly(ctx,[[x-11,y-31],[x+1,y-56],[x+17,y-37],[x+5,y-22]],'#baf3ff');
        poly(ctx,[[x+1,y-56],[x+17,y-37],[x+5,y-22]],'#518fbb');
      }
    }
    for(let i=0;i<t.lv;i++)oval(ctx,x+(i-(t.lv-1)/2)*10,y+26,3.3,3.3,c);
  }
  function draw(s,theme,sel,kind,motion,projectTime,viewKey) {
    if(!canvas.width||!canvas.height||!s)return;
    const next=s.map+s.side+theme;
    if(next!==key){key=next;terrain(s,theme);}
    if(previous[0]!==viewKey || s.serial<previous[1]){visual.clear();lastFx=0;}
    previous=[viewKey,s.serial];
    ctx.setTransform(canvas.width/800,0,0,canvas.height/800,0,0);
    ctx.drawImage(base,0,0);
    const tile=sel && s.towers[sel[1]*8+sel[0]];
    if(sel){
      const [a,b]=sel, x=a*100+50,y=b*100+50;
      ctx.fillStyle='#f8d47d29';ctx.fillRect(x-49,y-49,98,98);
      ctx.strokeStyle='#f7d68c';ctx.lineWidth=3;ctx.strokeRect(x-47,y-47,94,94);
      if(tile || kind){
        const r=Keep.range(tile||{kind,lv:1})*100;
        oval(ctx,x,y,r,r,'#ffe3a015');
        ctx.strokeStyle='#f6d4868a';ctx.lineWidth=2;ctx.setLineDash([6,6]);ctx.stroke();ctx.setLineDash([]);
      }
    }
    Object.values(s.towers).sort((a,b)=>a.y-b.y).forEach(tower);
    if(!motion && s.phase==='wave')projectTime=0;
    const now=performance.now();
    for(const fx of s.fx) if(fx.id>lastFx){
      lastFx=fx.id;
      if(motion && fx.type==='shot' && s.clock-fx.at<.34)visual.set(fx.id,{fx,now});
    }
    for(const [id,trail] of visual){
      const v=(now-trail.now)/230;
      if(v>1 || !motion){visual.delete(id);continue;}
      const f=trail.fx,x=f.x*100+50,y=f.y*100+39,a=f.a*100+50,b=f.b*100+48;
      ctx.globalAlpha=1-v;ctx.strokeStyle=Keep.towers[f.kind].color;ctx.lineWidth=f.kind==='mortar'?4:2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
      oval(ctx,a,b,4+v*(f.kind==='mortar'?32:9),4+v*(f.kind==='mortar'?32:9),Keep.towers[f.kind].color);
      ctx.globalAlpha=1;
    }
    for(const m of s.mobs){
      const p = s.phase==='wave'?m.p+projectTime*m.speed*(m.slow>0?.56:1):m.p;
      const [a,b]=Keep.position(s,{p});
      const x=a*100+50,y=b*100+51;
      const size={runner:13,raider:17,heavy:21,boss:28}[m.kind];
      oval(ctx,x+3,y+size*.65,size*.98,size*.41,'#14251e76');
      const c=m.slow>0?'#83c8dc':{runner:'#ecb574',raider:'#c97758',heavy:'#cf8f89',boss:'#ffee8e'}[m.kind];
      poly(ctx,[[x-size,y+size*.62],[x-size*.76,y-size*.5],[x,y-size],[x+size*.78,y-size*.5],[x+size,y+size*.62],[x,y+size*.8]],c);
      poly(ctx,[[x,y-size],[x+size*.78,y-size*.5],[x+size,y+size*.62],[x,y+size*.8]],'#291c335e');
      poly(ctx,[[x-size*.53,y-size*.22],[x+size*.48,y-size*.22],[x+size*.4,y+size*.12],[x-size*.47,y+size*.12]],'#2f332b');
      ctx.fillStyle='#202d24';ctx.fillRect(x-size,y-size-9,size*2,4);
      ctx.fillStyle='#f6dc94';ctx.fillRect(x-size,y-size-9,size*2*Math.max(0,m.hp/m.max),4);
    }
  }
  return {resize,draw};
})();
