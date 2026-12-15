function paintScene(canvas) {
  const ctx = canvas.getContext('2d');
  const {width:w,height:h} = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1,2);
  canvas.width = Math.round(w*dpr);
  canvas.height = Math.round(h*dpr);
  if (!w || !h) return;
  const scale = Math.max(w/1600,h/920);
  const left = (w-1600*scale)*(w/h<1.15?.81:.5);
  const top = (h-920*scale)*.43;
  ctx.setTransform(scale*dpr,0,0,scale*dpr,left*dpr,top*dpr);
  const rng = Keep.random(928151);
  const rand = (a,b)=>a+(b-a)*rng();
  function poly(points,color) {
    ctx.fillStyle=color;
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fill();
  }
  function ellipse(x,y,rx,ry,color) {
    ctx.fillStyle=color;
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
  }
  const sky=ctx.createLinearGradient(0,0,0,550);
  sky.addColorStop(0,'#344857'); sky.addColorStop(.48,'#78827a');sky.addColorStop(1,'#e5b67f');
  ctx.fillStyle=sky;ctx.fillRect(0,0,1600,920);
  const glow=ctx.createRadialGradient(1270,164,10,1270,164,355);
  glow.addColorStop(0,'#fadc928c');glow.addColorStop(1,'#ffdc8000');
  ctx.fillStyle=glow;ctx.fillRect(0,0,1600,600);
  ellipse(1270,164,45,45,'#f7db9d');
  for (let i=0;i<42;i++) {
    const x=rand(-80,1630),y=rand(25,299),length=rand(35,280);
    poly([[x,y],[x+length*.44,y-3],[x+length,y+1],[x+length*.73,y+3],[x+13,y+4]],i%3?'#f7dcad14':'#ffe2af27');
  }
  const ridges=[
    {y:327,r:137,c:'#647681',f:'#798184',targets:[.17,.37,.27,.54,.29,.48,.54,.87,.72,.46,.32,.27,.61,.76,.26,.13,.33,.41]},
    {y:410,r:148,c:'#4b626c',f:'#566c75',targets:[.45,.78,.7,.39,.29,.66,.56,.43,.57,.26,.43,.62,.74,.63,.37,.79,.45,.23]},
    {y:509,r:146,c:'#3a555a',f:'#426266',targets:[.2,.28,.54,.69,.41,.35,.13,.53,.38,.25,.41,.63,.52,.72,.53,.43,.32,.49]},
    {y:596,r:148,c:'#34544e',f:'#3b5c53',targets:[.5,.31,.62,.32,.37,.22,.24,.31,.64,.42,.45,.4,.47,.65,.62,.47,.35,.48]}
  ];
  ridges.forEach(({y,r,c,f,targets},layer)=>{
    const crest=targets.map((v,i)=>[-60+i*101,y-v*r]);
    const points=[];
    for (let i=0;i<crest.length-1;i++) {
      points.push(crest[i],[(crest[i][0]+crest[i+1][0])*.5,(crest[i][1]+crest[i+1][1])*.5+rand(-24,21)]);
    }
    points.push(crest.at(-1));
    poly([...points,[1660,920],[-60,920]],c);
    for(let i=1;i<points.length-1;i+=2) {
      const [x,z]=points[i];
      poly([[x,z],points[i+1],[x+rand(40,150),z+rand(20,98)],[x-35,z+rand(20,110)]],i%3===0?f:c);
    }
    const mist=ctx.createLinearGradient(0,y-46,0,y+68);
    mist.addColorStop(0,'#d0c6a400'); mist.addColorStop(.65,layer===0?'#e9cea94a':'#e9cea923');mist.addColorStop(1,'#d0c6a400');
    ctx.fillStyle=mist;ctx.fillRect(0,y-46,1600,114);
  });
  poly([[0,550],[169,522],[342,549],[483,595],[635,603],[808,534],[918,514],[1091,528],[1327,457],[1600,504],[1600,920],[0,920]],'#405747');
  poly([[0,645],[242,585],[428,612],[605,670],[773,681],[965,583],[1137,569],[1352,529],[1600,563],[1600,920],[0,920]],'#54634c');
  poly([[0,781],[198,748],[410,774],[611,726],[732,753],[942,701],[1129,632],[1280,628],[1600,701],[1600,920],[0,920]],'#384e3e');
  const ground=['#51664c','#384e40','#475e46','#637051','#465747','#667057','#324c41','#435843'];
  for(let i=0;i<420;i++) {
    const x=rand(-80,1605),y=rand(548,930),sz=10+(y-510)*.21;
    poly([[x,y],[x+rand(.4,2)*sz,y-rand(0,.24)*sz],[x+rand(1,2.4)*sz,y+rand(.2,.75)*sz],[x+rand(.1,1)*sz,y+rand(.15,.58)*sz]],ground[i%ground.length]+(i%3?'71':'ae'));
  }
  poly([[838,920],[886,870],[974,820],[1040,797],[1038,772],[1107,733],[1174,704],[1201,700],[1170,728],[1072,779],[1079,799],[1040,824],[956,854],[909,920]],'#827759');
  poly([[850,920],[898,870],[973,827],[1048,801],[1044,778],[1114,736],[1187,706],[1168,721],[1057,778],[1067,801],[1038,818],[951,853],[899,920]],'#ae9972');
  function tree(x,y,s,i) {
    ellipse(x+s*.38,y+s*.04,s*.59,s*.13,'#132a254a');
    poly([[x-s*.057,y],[x+s*.07,y],[x+s*.05,y-s*.36],[x-s*.04,y-s*.36]],'#5d5140');
    for(const k of [0,.25,.49]) {
      const a=y-s*(.16+k), b=x+s*k*.16, z=s*(.38-k*.27);
      poly([[b-z,a],[b+z*.94,a+s*.045],[b,a-s*.55]],i%4===0?'#4e6853':'#355846');
      poly([[b,a-s*.55],[b+z*.94,a+s*.045],[b+z*.18,a+s*.08]],i%3===0?'#2a493d':'#234339');
    }
  }
  const trees=[];
  for(let i=0;i<640;i++){
    const x=rand(-15,1615),y=rand(507,935);
    if (y<549 && x<755 || x>828 && x<1100 && y>768 && Math.abs(x-(1030-(y-790)*1.2))<59) continue;
    if (x>925 && x<1500 && y>560 && y<803) continue;
    if (i%3!==0 && Math.sin(x*.020+y*.033)<-.28) continue;
    const s=rand(.53,1.6)*(8+Math.max(0,y-516)*.14);
    trees.push({x,y,s,i});
  }
  trees.sort((a,b)=>a.y-b.y);
  trees.filter(t=>t.y<790).forEach(t=>tree(t.x,t.y,t.s,t.i));

  // The keep is projected from a simple set of stone volumes.
  const project=(x,y,z=0)=>[1236+24*x-20*y,650+7*x+10*y-26*z];
  const shape=(points,c)=>poly(points.map(p=>project(...p)),c);
  const stone=['#8c8e76','#646f62','#b9ad89'];
  const roof=['#44616a','#304853','#5e777a'];
  function box(x,y,wide,deep,z,high,colors=stone,detail=false) {
    const a=x+wide,b=y+deep,t=z+high;
    shape([[x,b,z],[a,b,z],[a,b,t],[x,b,t]],colors[0]);
    shape([[a,y,z],[a,b,z],[a,b,t],[a,y,t]],colors[1]);
    shape([[x,y,t],[a,y,t],[a,b,t],[x,b,t]],colors[2]);
    if(!detail)return;
    for(let c=z+.36;c<t-.05;c+=.38){
      shape([[x,b,c],[a,b,c],[a,b,c+.035],[x,b,c+.035]],'#283d392b');
      shape([[a,y,c],[a,b,c],[a,b,c+.035],[a,y,c+.035]],'#22382e42');
      const n=Math.floor(c*10)%2;
      for(let m=x+.39+n*.29;m<a-.10;m+=.63)shape([[m,b,c-.33],[m+.025,b,c-.33],[m+.025,b,c],[m,b,c]],'#253b3436');
    }
  }
  function window(x,y,z,side=false) {
    if(side) {
      shape([[x,y,z],[x,y+.20,z],[x,y+.20,z+.31],[x,y+.10,z+.43],[x,y,z+.31]],'#30413a');
      return;
    }
    shape([[x,y,z],[x+.23,y,z],[x+.23,y,z+.31],[x+.115,y,z+.45],[x,y,z+.31]],'#2b3d39');
    shape([[x+.045,y,z+.055],[x+.18,y,z+.055],[x+.18,y,z+.27],[x+.11,y,z+.34],[x+.045,y,z+.27]],'#f6bd6f');
  }
  function battlements(x,y,w,d,h) {
    box(x-.07,y-.07,w+.14,d+.14,h-.15,.19);
    for(let i=.02;i<=w-.20;i+=.39)box(x+i,y+d-.18,.22,.22,h,.24);
    for(let i=.03;i<d-.22;i+=.4)box(x+w-.18,y+i,.22,.22,h,.24);
  }
  function wall(x,y,w,d,h) {
    box(x,y,w,d,0,h,stone,true);
    battlements(x,y,w,d,h);
  }
  function tower(x,y,h,w=1.35) {
    box(x-.10,y-.10,w+.2,w+.2,0,.27);
    box(x,y,w,w,0,h,stone,true);
    box(x-.095,y-.095,w+.19,w+.19,h-.23,.17);
    battlements(x,y,w,w,h);
    window(x+w*.42,y+w,h-.97);
    window(x+w,y+w*.37,h-.91,true);
  }
  function flag(x,y,z,color) {
    const [a,b]=project(x,y,z);
    ctx.strokeStyle='#d6c49a';ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a,b-47);ctx.stroke();
    poly([[a,b-46],[a+30,b-39],[a+43,b-43],[a+44,b-22],[a+22,b-20],[a,b-24]],color);
    poly([[a+19,b-40],[a+30,b-39],[a+43,b-43],[a+44,b-22],[a+22,b-20]],'#401f2529');
    poly([[a+9,b-34],[a+15,b-32],[a+16,b-25],[a+10,b-27]],'#f4ce8a');
  }
  shape([[-6.2,-4.1,-.46],[6.5,-4.1,-.45],[6.5,5.2,-.45],[-6.2,5.2,-.45]],'#1f352c70');
  const rock=['#716d54','#8b8063','#525d4a'];
  box(-5.9,-3.8,11.65,8.05,-.82,.82,rock);
  shape([[-5.8,-3.7,.015],[5.7,-3.7,.015],[5.7,4.21,.015],[-5.8,4.21,.015]],'#7c7e60');
  for(let i=0;i<105;i++){
    const x=rand(-5.7,5.0),y=rand(-3.65,3.9),a=rand(.13,.54);
    shape([[x,y,.019],[x+a,y-.01,.019],[x+a*.9,y+a*.42,.019]],i%2?'#6c7559':'#9a8d67');
  }
  wall(-5.35,-3.35,10.2,.62,1.64);
  wall(-5.45,-3.34,.62,6.92,1.7);
  tower(-5.65,-3.56,2.95);
  tower(4,-3.58,3.34);
  box(-1.45,-1.96,3.20,2.54,0,2.85,stone,true);
  box(-1.55,-2.05,3.4,2.7,2.70,.19);
  shape([[-1.64,.74,2.89],[1.95,.74,2.89],[1.58,-.67,4.35],[-1.24,-.67,4.35]],roof[0]);
  shape([[1.95,-2.12,2.89],[1.95,.74,2.89],[1.58,-.67,4.35]],roof[1]);
  shape([[-1.64,-2.12,2.89],[1.95,-2.12,2.89],[1.58,-.67,4.35],[-1.24,-.67,4.35]],roof[2]);
  flag(-.3,-.67,4.35,'#d68558');
  window(-1,.58,1.95);window(.17,.58,1.95);window(1.19,.58,1.95);
  wall(4.64,-2.20,.62,5.97,1.72);
  wall(-5.38,3.1,4.5,.72,1.64);
  wall(.86,3.10,4.06,.72,1.64);
  box(-.99,3.06,2.08,.78,1.3,.64);
  battlements(-.99,3.06,2.08,.78,1.94);
  shape([[-.88,3.83,0],[.91,3.83,0],[.91,3.83,1.31],[-.88,3.83,1.31]],'#28352e');
  for(let i=-.81;i<.94;i+=.16)shape([[i,3.84,.18],[i+.045,3.84,.18],[i+.045,3.84,1.31],[i,3.84,1.31]],'#876a4b');
  tower(-5.68,2.56,3.05,1.52);
  tower(4.08,2.62,3.45,1.54);
  flag(4.79,3.06,3.69,'#c99452');
  const torchPoints=[project(-1.16,3.84,.84),project(1.17,3.84,.84),project(-4.82,4.08,1.49),project(4.67,4.17,1.72)];
  for(const [x,y] of torchPoints){
    const fire=ctx.createRadialGradient(x,y,1,x,y,32);
    fire.addColorStop(0,'#ffc0768c');fire.addColorStop(1,'#fca44700');
    ellipse(x,y,32,32,fire);
    poly([[x-3,y+2],[x+2,y+4],[x+4,y-2],[x+1,y-9],[x-2,y-5]],'#ffd696');
  }
  trees.filter(t=>t.y>=790).forEach(t=>tree(t.x,t.y,t.s,t.i));
  for(let i=0;i<35;i++){
    const x=rand(760,1580),y=rand(330,908),r=rand(.6,1.65);
    ellipse(x,y,r,r,'#f7d5a66f');
  }
}
