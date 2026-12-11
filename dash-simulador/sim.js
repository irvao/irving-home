(function(){
"use strict";
var W=1074,H=600,stage=document.getElementById('stage'),wrap=document.getElementById('wrap'),sub=document.getElementById('sub');
var G='DashG2Gauge_';
// canais conhecidos (número = "DataSourceId" do arquivo)
var CH=[
 {id:'97',n:'Velocidade',u:'km/h',min:0,max:280,st:1,v:0},
 {id:'rpm',n:'Giro do motor',u:'rpm',min:0,max:7000,st:50,v:900},
 {id:'69',n:'Marcha',u:'',min:0,max:6,st:1,v:0},
 {id:'475',n:'Modo de condução',u:'',min:0,max:2,st:1,v:0,names:['ECO','Comfort','Sport']},
 {id:'6',n:'Turbo',u:'bar',min:-1,max:2,st:.01,v:-0.6,d:2},
 {id:'322',n:'Lambda',u:'',min:.6,max:1.4,st:.01,v:1,d:2},
 {id:'61',n:'Pressão do óleo',u:'bar',min:0,max:8,st:.1,v:3.5,d:1},
 {id:'58',n:'Pressão do combustível',u:'bar',min:0,max:6,st:.1,v:3,d:1},
 {id:'18',n:'Temperatura do ar',u:'°C',min:0,max:80,st:1,v:32},
 {id:'19',n:'Temperatura do motor',u:'°C',min:40,max:130,st:1,v:88},
 {id:'199',n:'Combustível',u:'%',min:0,max:100,st:1,v:62},
 {id:'9',n:'Bateria',u:'V',min:10,max:15,st:.1,v:13.8,d:1},
 {id:'435',n:'Consumo agora',u:'km/l',min:0,max:25,st:.1,v:0,d:1},
 {id:'434',n:'Consumo médio',u:'km/l',min:0,max:25,st:.1,v:9.4,d:1},
 {id:'1108',n:'Odômetro',u:'km',min:0,max:300000,st:1,v:48213},
 {id:'1109',n:'Trip',u:'km',min:0,max:999,st:.1,v:127.4,d:1}
];
var TG=[{id:'273',n:'Seta esquerda',blink:1},{id:'272',n:'Seta direita',blink:1},{id:'267',n:'Farol alto'},{id:'268',n:'Farol baixo'}];
var val={},unit={},tog={},els=[],demo=false,raf=0,extra=[],cur=null,curLabel='',curPage=0,ghosts=false,SIMTYPES={Image:1,BitmapPointer:1,Gif:1,Digital:1,HorizontalDigital:1,Text:1,DateTime:1};
CH.forEach(function(c){val[c.id]=c.v;unit[c.id]=c.u;});
TG.forEach(function(t){tog[t.id]=false;val[t.id]=0;});

function css(c,def){ if(!c||!c.k||!c.s||!c.s[0])return def; var h=c.s[0][0]; if(/^#[0-9a-f]{8}$/i.test(h)){return 'rgba('+parseInt(h.substr(3,2),16)+','+parseInt(h.substr(5,2),16)+','+parseInt(h.substr(7,2),16)+','+(parseInt(h.substr(1,2),16)/255).toFixed(3)+')';} return h; }
function mime(b){ return b.slice(0,4)==='iVBO'?'image/png':b.slice(0,4)==='R0lG'?'image/gif':'image/jpeg'; }
function chan(e){ if(String(e.d.DataSourceId)==='1')return 'rpm'; if(e.type==='BitmapPointer'&&String(e.d.DataSourceId)==='97'&&e.d.RotateValue2>1000)return 'rpm'; return String(e.d.DataSourceId); }
function get(id){ if(id==='1')return val.rpm; return (id in val)?val[id]:0; }
function fmt(v,dec){ return Number(v).toFixed(dec||0); }

function gifFrames(b64){
  var bin=atob(b64),u=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  var r=new GifReader(u),w=r.width,h=r.height,buf=new Uint8ClampedArray(w*h*4),out=[],prev=null;
  for(var f=0;f<r.numFrames();f++){
    var info=r.frameInfo(f);
    if(prev&&prev.disposal===2){ for(var y=prev.y;y<prev.y+prev.height;y++)buf.fill(0,(y*w+prev.x)*4,(y*w+prev.x+prev.width)*4); }
    r.decodeAndBlitFrameRGBA(f,buf);
    var c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf),w,h),0,0);
    out.push(c); prev=info;
  }
  return out;
}

function build(theme,label,pi){
  if(theme!==cur)badImgs=[];
  cancelAnimationFrame(raf); stage.innerHTML=''; els=[]; cur=theme; curLabel=label; curPage=pi=pi||0; var probs=[];
  W=theme.width||1074; H=theme.height||600; stage.style.width=W+'px'; stage.style.height=H+'px'; wrap.style.aspectRatio=W+'/'+H;
  var pg=theme.pages[pi]||theme.pages[0];
  stage.style.background=css(pg.Background&&pg.Background.BgColor,'#1a1a1a');
  var keys=Object.keys(pg).filter(function(k){return k.indexOf(G)===0;});
  keys.sort(function(a,b){return (+b.match(/(\d+)$/)[1])-(+a.match(/(\d+)$/)[1]);});   // número maior fica por baixo (como o fundo do original)
  var known={'1':1}; CH.forEach(function(c){known[c.id]=1;}); TG.forEach(function(t){known[t.id]=1;}); extra=[];
  keys.forEach(function(k){
    var d=pg[k],type=k.slice(G.length).replace(/\d+$/,''),bw=d.Width*d.Scale,bh=d.Height*d.Scale,node=null,e={k:k,d:d,type:type};
    var hidden=d.Visible===0; if(hidden&&!ghosts)return;
    [d.DataSourceId,d.VisibilityDataSourceId].forEach(function(id){ if(id&&!known[String(id)]){known[String(id)]=1;extra.push(String(id));val[String(id)]=0;} });
    if(type==='Image'||type==='BitmapPointer'){
      node=new Image(); node.alt=''; node.draggable=false;
      if(!d.ImageData){ probs.push(k); } else { (function(kk){ node.onerror=function(){ markBad(kk); }; })(k); node.src='data:'+mime(d.ImageData)+';base64,'+d.ImageData; }
      node.style.objectFit=(type==='Image'&&d.PreserveAspectRatio)?'contain':'fill';
    }else if(type==='Gif'){
      node=document.createElement('canvas');
      try{ e.frames=gifFrames(d.GifContent); node.width=e.frames[0].width; node.height=e.frames[0].height; }catch(x){ e.frames=[]; probs.push(k); }
      if(d.PreserveAspectRatio&&e.frames.length){ var s=Math.min(bw/node.width,bh/node.height),nw=node.width*s,nh=node.height*s; e.off=[(bw-nw)/2,(bh-nh)/2]; bw=nw; bh=nh; }
    }else if(type==='Digital'||type==='HorizontalDigital'||type==='Text'||type==='DateTime'){
      node=document.createElement('div'); node.className='t';
      var col=css(d.FontColor||d.ValueColor||d.TextColor||d.ColorTime,'#fff'); node.style.color=col;
      if(type==='Text'){ node.textContent=d.CustomTitle||''; node.style.fontSize=(bh*.4)+'px'; if(d.Style===3){node.style.textTransform='uppercase';node.style.fontWeight=600;} }
      else if(type==='DateTime'){ node.style.fontSize=(bh*.5)+'px'; node.style.fontWeight=500; }
      else { e.v=document.createElement('span'); node.appendChild(e.v); e.fs=bh*(type==='Digital'?.56:.68); node.style.fontSize=e.fs+'px'; node.style.fontWeight=500;
        if(type==='Digital'){ node.style.alignItems='flex-start'; e.v.style.marginTop=(bh*.625-e.fs*.5)+'px'; }
        else { node.style.justifyContent='flex-start'; node.style.alignItems='baseline'; node.style.paddingTop=(bh*.5-e.fs*.36)+'px'; node.style.alignContent='flex-start'; e.v.style.width=(bw*.875)+'px'; e.v.style.textAlign='right'; e.v.style.flex='none'; e.hd=1;
          if(d.ShowUnit){ e.u=document.createElement('span'); e.u.className='u'; e.u.style.fontSize='.45em'; e.u.style.color=css(d.TitleColor,col); node.appendChild(e.u); } } }
    }
    if(!node)return;
    node.style.left=(d.X+(e.off?e.off[0]:0))+'px'; node.style.top=(d.Y+(e.off?e.off[1]:0))+'px'; node.style.width=bw+'px'; node.style.height=bh+'px';
    if(d.Rotation&&type!=='BitmapPointer')node.style.transform='rotate('+d.Rotation+'deg)';
    e.node=node; e.bw=bw; e.hidden=hidden; if(ghosts&&(hidden||offscreen(d)))node.classList.add('ghost'); stage.appendChild(node); els.push(e);
  });
  controls(); fit(); sub.textContent=label+' · '+(theme.target||'tela')+' · '+W+' x '+H+' px · '+els.length+' elementos'; sub.className=''; pagesUI(theme); check(theme,pg,probs); loop();
}

function visible(e){
  var d=e.d,m=d.VisibilityMode; if(!m)return true; var v=get(String(d.VisibilityDataSourceId)),lo=Math.min(d.VisibilityLow,d.VisibilityHigh),hi=Math.max(d.VisibilityLow,d.VisibilityHigh);
  if(m===3)return Math.round(v)===d.VisibilityLow;
  if(m===1){ if(v>=hi)e.on=true; else if(v<=lo)e.on=false; }      // aparece acima do limite
  else if(m===2){ if(v<=lo)e.on=true; else if(v>=hi)e.on=false; } // aparece abaixo do limite
  return !!e.on;
}
function draw(){
  var now=new Date(),blink=(Date.now()%700)<350;
  TG.forEach(function(t){ val[t.id]=tog[t.id]?(t.blink?(blink?1:0):1):0; });
  els.forEach(function(e){
    var d=e.d,n=e.node; n.style.visibility=(ghosts||visible(e))?'visible':'hidden';
    var v=get(chan(e));
    if(e.type==='BitmapPointer'){
      var t=(v-d.RotateValue1)/((d.RotateValue2-d.RotateValue1)||1);   // sem trava nas pontas: o Vision também deixa o ponteiro passar da escala
      n.style.transform='rotate('+(d.RotateAngle1+(d.RotateAngle2-d.RotateAngle1)*t)+'deg)';
    }else if(e.type==='Gif'&&e.frames.length){
      var f=(v-d.ValueAtStart)/((d.ValueAtEnd-d.ValueAtStart)||1); f=Math.round(Math.max(0,Math.min(1,f))*(e.frames.length-1));
      if(f!==e.cur){ e.cur=f; var c=n.getContext('2d'); c.clearRect(0,0,n.width,n.height); c.drawImage(e.frames[f],0,0); }
    }else if(e.type==='Digital'||e.type==='HorizontalDigital'){
      var id=chan(e),s=fmt(v,d.Dec);
      if(id==='69')s=v<=0?(v<0?'R':'N'):String(Math.round(v));
      if(s!==e.txt){ e.txt=s; e.v.textContent=s; if(e.u)e.u.textContent=unit[id]||'';
        if(!e.hd){ var room=e.bw*.96,need=s.length*e.fs*.5; n.style.fontSize=(d.FontSizeDynamic&&need>room?e.fs*room/need:e.fs)+'px'; } }
    }else if(e.type==='DateTime'){
      var hh=('0'+now.getHours()).slice(-2)+':'+('0'+now.getMinutes()).slice(-2); if(hh!==e.txt){e.txt=hh;n.textContent=hh;}
    }
  });
}

// ---- voltinha automática ----
var sim={t:0,spd:0,gear:1,thr:0,last:0};
function drive(dt){
  sim.t+=dt; var ph=sim.t%46,target=ph<16?150:ph<22?150:ph<30?60:ph<38?215:0;
  var thr=target>sim.spd+3?1:target<sim.spd-3?-1:.15; sim.thr+=(thr-sim.thr)*Math.min(1,dt*4);
  sim.spd=Math.max(0,sim.spd+(sim.thr>0?sim.thr*(26-sim.spd*.07):sim.thr*30)*dt);
  var top=[0,58,95,135,180,225,300],g=sim.gear; while(g<6&&sim.spd>top[g]*.93)g++; while(g>1&&sim.spd<top[g-1]*.45)g--; sim.gear=g;
  var rpm=sim.spd<2?850+Math.sin(sim.t*3)*25:Math.max(900,sim.spd/top[g]*7000);
  val['97']=sim.spd; val.rpm=val.rpm+(rpm-val.rpm)*Math.min(1,dt*9); val['69']=sim.spd<1?0:g;
  val['6']=sim.spd<1?-.62:(sim.thr>.5?Math.min(1.35,(val.rpm-1800)/2600):-.45+sim.thr*.2);
  val['322']=sim.thr>.5?.86:sim.thr<-.2?1.2:1; val['61']=1.4+val.rpm/1500; val['58']=3+Math.max(0,val['6'])*.9;
  val['18']=32+Math.max(0,val['6'])*9; val['19']=Math.min(109,val['19']+dt*.35+(sim.thr>.5?dt*.4:-dt*.25)); if(val['19']<80)val['19']=80;
  val['199']=Math.max(4,val['199']-dt*(.05+Math.max(0,sim.thr)*.5)); val['9']=13.6+Math.sin(sim.t)*.2;
  val['435']=sim.spd<2?0:Math.max(2,16-Math.max(0,sim.thr)*11); val['1108']+=sim.spd*dt/3600*20; val['1109']+=sim.spd*dt/3600*20;
  val['475']=Math.floor(sim.t/15)%3; tog['273']=ph>22&&ph<26; tog['272']=ph>38&&ph<42; tog['267']=ph>30&&ph<36;
  sync();
}
function loop(ts){
  var dt=Math.min(.1,((ts||0)-sim.last)/1000)||0; sim.last=ts||0;
  if(demo)drive(dt); draw(); raf=requestAnimationFrame(loop);
}

// ---- controles ----
var grid=document.getElementById('grid'),chips=document.getElementById('chips'),inputs={};
function show(c){ var v=val[c.id]; if(c.names)return c.names[Math.round(v)]||''; if(c.id==='69')return v<=0?'N':String(Math.round(v)); return fmt(v,c.d)+(c.u?' '+c.u:''); }
function controls(){
  grid.innerHTML=''; chips.innerHTML=''; inputs={};
  var list=CH.concat(extra.map(function(id){return {id:id,n:'Canal '+id+' (não identificado)',u:'',min:0,max:100,st:1,v:0};}));
  list.forEach(function(c){
    var box=document.createElement('label'); box.className='ctl'; box.htmlFor='c'+c.id;
    var h=document.createElement('span'); h.className='h'; h.textContent=c.n; var o=document.createElement('output'); h.appendChild(o);
    var i=document.createElement('input'); i.type='range'; i.id='c'+c.id; i.min=c.min; i.max=c.max; i.step=c.st; i.value=val[c.id];
    i.addEventListener('input',function(){ val[c.id]=+i.value; o.textContent=show(c); });
    o.textContent=show(c); box.appendChild(h); box.appendChild(i); grid.appendChild(box); inputs[c.id]={i:i,o:o,c:c};
  });
  TG.forEach(function(t){
    var b=document.createElement('button'); b.type='button'; b.className='btn'; b.id='t'+t.id; b.textContent=t.n; b.setAttribute('aria-pressed',tog[t.id]);
    b.addEventListener('click',function(){ tog[t.id]=!tog[t.id]; b.setAttribute('aria-pressed',tog[t.id]); }); chips.appendChild(b); inputs['t'+t.id]=b;
  });
}
function sync(){ for(var k in inputs){ var x=inputs[k]; if(x.i){ x.i.value=val[x.c.id]; x.o.textContent=show(x.c); } else x.setAttribute('aria-pressed',tog[k.slice(1)]); } }
var db=document.getElementById('demo');
db.addEventListener('click',function(){ demo=!demo; db.setAttribute('aria-pressed',demo); db.textContent=demo?'Parar a volta':'Dar uma volta sozinho'; });

function fit(){ stage.style.transform='scale('+(wrap.clientWidth/W)+')'; }
if(window.ResizeObserver)new ResizeObserver(fit).observe(wrap); window.addEventListener('resize',fit);

// ---- temas ----
var btns=[].slice.call(document.querySelectorAll('[data-theme-file]'));
function press(b){ btns.forEach(function(x){x.setAttribute('aria-pressed',x===b);}); }
function fail(m){ sub.textContent=m; sub.className='err'; }
function load(b){
  press(b); sub.textContent='Carregando '+b.textContent+'...'; sub.className='';
  var dl=document.getElementById('dl'),fn=b.getAttribute('data-theme-file'); dl.href=fn; dl.download=fn.split('/').pop().replace('.json','.ftds'); dl.hidden=false;
  fetch(b.getAttribute('data-theme-file')).then(function(r){ if(!r.ok)throw new Error(r.status); return r.json(); })
   .then(function(j){ build(j,b.textContent+' (exemplo)',0); }).catch(function(){ fail('Não consegui carregar esse tema. Recarregue a página ou abra o arquivo .ftds pelo botão.'); });
}
btns.forEach(function(b){ b.addEventListener('click',function(){load(b);}); });
function openFile(f){
  if(!f)return; var rd=new FileReader();
  rd.onload=function(){ var j; try{ j=JSON.parse(rd.result); }catch(x){ return bad('Não consegui ler: o arquivo não é um .ftds válido (o conteúdo não é JSON).'); }
    if(!j||!Array.isArray(j.pages)||!j.pages.length)return bad('Esse arquivo não tem páginas de painel. Ele é mesmo um .ftds salvo no FuelTech Vision?');
    press(null); document.getElementById('dl').hidden=true; build(j,f.name,0); };
  rd.onerror=function(){ bad('Não consegui abrir o arquivo.'); };
  rd.readAsText(f);
}
function bad(m){ fail(m); stage.innerHTML=''; els=[]; verdict.textContent='Não deu pra abrir'; verdict.style.color='var(--bad)'; report.innerHTML=''; item('bad','✕',m); }
document.getElementById('file').addEventListener('change',function(ev){ openFile(ev.target.files[0]); ev.target.value=''; });
var bezel=document.getElementById('bezel'),dc=0;
document.addEventListener('dragenter',function(e){ e.preventDefault(); dc++; document.body.classList.add('drag'); bezel.classList.add('drag'); });
document.addEventListener('dragleave',function(e){ dc=Math.max(0,dc-1); if(!dc)bezel.classList.remove('drag'); });
document.addEventListener('dragover',function(e){ e.preventDefault(); });
document.addEventListener('drop',function(e){ e.preventDefault(); dc=0; bezel.classList.remove('drag'); if(e.dataTransfer.files[0])openFile(e.dataTransfer.files[0]); });

// ---- paginas ----
var pagesBox=document.getElementById('pages');
function pagesUI(theme){
  pagesBox.innerHTML=''; if(theme.pages.length<2)return;
  var sel=document.createElement('select'); sel.className='btn'; sel.setAttribute('aria-label','Página do painel');
  theme.pages.forEach(function(p,i){ var o=document.createElement('option'); o.value=i; o.textContent='Página '+(i+1)+(p.Enabled===0?' (desligada)':''); if(i===curPage)o.selected=true; sel.appendChild(o); });
  sel.addEventListener('change',function(){ build(cur,curLabel,+sel.value); }); pagesBox.appendChild(sel);
}

// ---- checagem ----
var verdict=document.getElementById('verdict'),report=document.getElementById('report');
function item(cls,ic,txt,small){ var li=document.createElement('li'); li.className=cls; var i=document.createElement('span'); i.className='ic'; i.textContent=ic; li.appendChild(i);
  var t=document.createElement('span'); t.textContent=txt; if(small){ var s=document.createElement('small'); s.textContent=small; t.appendChild(s); } li.appendChild(t); report.appendChild(li); return li; }
function nm(k,d){ var t=k.slice(G.length); return (d&&d.CustomTitle&&d.CustomTitle!=='Valor'&&d.CustomTitle!=='Imagem'&&d.CustomTitle!=='GIF')?d.CustomTitle+' ('+t+')':t; }
function offscreen(d){ var w=d.Width*d.Scale,h=d.Height*d.Scale,m=2; return d.X< -m||d.Y< -m||d.X+w>W+m||d.Y+h>H+m; }
function list(arr){ return arr.length>6?arr.slice(0,6).join(', ')+' e mais '+(arr.length-6):arr.join(', '); }
var badImgs=[];
function markBad(k){ if(badImgs.indexOf(k)<0){ badImgs.push(k); if(cur)check(cur,cur.pages[curPage],lastProbs); } }
var lastProbs=[];
function check(theme,pg,probs){
  lastProbs=probs; report.innerHTML=''; var nbad=0,nwarn=0;
  var keys=Object.keys(pg).filter(function(k){return k.indexOf(G)===0;}),types={},unk=[],off=[],hid=[],rules=0,chs={},big=[];
  keys.forEach(function(k){ var d=pg[k],t=k.slice(G.length).replace(/\d+$/,''); types[t]=(types[t]||0)+1;
    if(!SIMTYPES[t])unk.push(t); if(d.Visible===0)hid.push(nm(k,d)); else if(typeof d.X==='number'&&offscreen(d))off.push(nm(k,d));
    if(d.VisibilityMode)rules++; if(d.DataSourceId)chs[String(d.DataSourceId)]=1;
    if(d.ImageData&&d.ImageData.length>1.4e6)big.push(nm(k,d)); if(d.GifContent&&d.GifContent.length>1.4e6)big.push(nm(k,d)); });
  var tl=Object.keys(types).map(function(t){return types[t]+' '+t;}).join(', ');
  item('ok','✓','Arquivo lido: '+keys.length+' elementos na página '+(curPage+1)+' de '+theme.pages.length+'.',tl||'Nenhum elemento.');
  if(!keys.length){ nwarn++; item('warn','!','A página está vazia.'); }
  if(theme.width&&theme.height&&(theme.width!==1074||theme.height!==600))item('info','i','Tamanho '+theme.width+' x '+theme.height+' px: não é o da FT700 (1074 x 600). Normal se o painel for pra outra tela, como FT700PLUS, tablet ou celular.');
  var dead=probs.concat(badImgs);
  if(dead.length){ nbad++; item('bad','✕','Imagem ou GIF que não abre: '+list(dead.map(function(k){return nm(k,pg[k]);}))+'.','Pode ser arquivo corrompido ou formato que o Vision não aceita. Troque a imagem no Vision.'); }
  if(off.length){ nwarn++; item('warn','!','Elemento passando da borda da tela: '+list(off)+'.','Parte dele vai ficar cortada. Ligue "Mostrar elementos escondidos e fora da tela" pra ver onde está.'); }
  if(unk.length){ var u={}; unk.forEach(function(t){u[t]=(u[t]||0)+1;}); item('info','i','Tipos que este simulador ainda não desenha: '+Object.keys(u).map(function(t){return u[t]+' '+t;}).join(', ')+'.','Eles existem no arquivo, só não aparecem aqui.'); }
  if(hid.length)item('info','i','Elementos marcados como invisíveis: '+list(hid)+'.');
  if(big.length){ nwarn++; item('warn','!','Imagem bem pesada: '+list(big)+'.','Arquivos grandes deixam o painel lento pra carregar na tela. Tente diminuir a imagem.'); }
  if(rules)item('info','i',rules+' elemento(s) com regra de aparecer/sumir.','Mexa nos sensores ou dê uma volta pra ver eles entrando e saindo.');
  var unkCh=Object.keys(chs).filter(function(id){ return id!=='1'&&!CH.some(function(c){return c.id===id;})&&!TG.some(function(t){return t.id===id;}); });
  if(unkCh.length)item('info','i','Canais que o simulador não conhece pelo nome: '+unkCh.join(', ')+'.','Eles ganharam um controle genérico "Canal N" na lista de sensores.');
  verdict.textContent=nbad?'Tem problema pra resolver':nwarn?'Funciona, mas vale dar uma olhada':'Tudo certo por aqui';
  verdict.style.color=nbad?'var(--bad)':nwarn?'var(--warn)':'var(--ok)';
}
document.getElementById('ghosts').addEventListener('change',function(ev){ ghosts=ev.target.checked; if(cur)build(cur,curLabel,curPage); });
window.__sim={val:val,tog:tog,sync:sync};
load(btns[0]);
})();
