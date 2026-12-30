const MUSIC = '' // 可填同目录下自有音频的相对路径
let trackRequest;
function fetchTrack(){
 if(!trackRequest)trackRequest=fetch(MUSIC,{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{
 if(!r.ok)throw Error('music');return r.arrayBuffer()
 }).catch(()=>{trackRequest=null;return null})
 return trackRequest
}
if(MUSIC) requestAnimationFrame(()=>setTimeout(fetchTrack,0))
function openArchive(){
if("scrollRestoration" in history)history.scrollRestoration="manual";const $=id=>document.getElementById(id),set=$('set'),stage=$('stage'),vault=$('vault'),book=$('book'),pick=$('pick'),flap=$('flap'),sheet=$('sheet'),rm=matchMedia('(prefers-reduced-motion:reduce)').matches
const lily='<svg viewBox="0 0 100 85" fill="none" stroke="currentColor" stroke-width="1"><path d="M42 83Q58 61 46 50Q25 29 4 53Q15 24 46 49Q39 26 26 25Q43 23 49 45Q40 21 67 5Q78 28 51 47Q83 22 97 51Q71 40 51 51Q79 46 78 72Q66 56 50 53Q49 76 42 83M48 50Q54 25 65 10M53 49Q73 36 88 46M44 49Q23 39 12 47M49 51L40 13M48 50L31 17M52 47L56 18"/><path stroke-width="3" stroke-linecap="round" d="M40 13l-1 -4M31 17l-2 -3M56 18l1 -4"/></svg>'
const report=JSON.parse($('records').textContent), chapters=report.chapters, N=chapters.length
document.title=report.owner+' · '+report.year+'｜'+report.title
$('who').textContent=report.owner
$('when').textContent=report.year
const digits=JSON.parse($('digits').textContent)
const wrap=n=>(n%N+N)%N, nr=i=>String(i+1).padStart(2,'0'),clr=chapters.map(c=>c.color)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
$('head').querySelector('h1').textContent=report.title
function print(i){return '<i>'+nr(i)+'</i><span>PRIVATE<br>ARCHIVE</span><strong>'+esc(chapters[i].name)+'</strong><small>'+report.year+'</small>'+lily}
for(let y of [0,8])for(let [dy,col,width] of [[0,'#494647',8],[-.5,'#aaa7a7',6],[-1.6,'#eeedef',3],[-2,'#fff',1],[2,'#625e5d',1]])$('rim').innerHTML+='<ellipse cx="200" cy="'+(49+y+dy)+'" rx="191" ry="40" stroke="'+col+'" stroke-width="'+width+'"/>'
let files=clr.map((c,i)=>{let a=document.createElement('div');a.className='file';a.dataset.n=i;a.title=chapters[i].name;a.style.setProperty('--c',c);a.innerHTML='<svg class="hook" viewBox="0 0 120 74"><rect x="51" y="-9" width="18" height="22" rx="2" fill="#484748" stroke="#222"/><circle cx="60" cy="1" r="3" fill="#d7d7d2"/><path d="M49 26 C49 6 79 13 69 27 Q60 32 60 43 L15 75 M60 43L105 75" stroke="#514d49" stroke-width="2" fill="none"/><path d="M49 26 C49 6 79 13 69 27 Q60 32 60 43 L15 75 M60 43L105 75" stroke="#ede9e5" stroke-width=".8" fill="none"/></svg><div class="paper">'+print(i)+'</div>';set.append(a);return a})
let ctx,muted=false,lastTick=-1,stopAt=0
const sound=$('sound')
let musicSource=null,musicGain=null,loadingMusic=false,nextMusicTry=0
let soundBus=null,hasGesture=false,stopTimer
function ramp(param,value,seconds){
 const t=ctx.currentTime
 if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t)
 else{
  const old=param.value
  param.cancelScheduledValues(t)
  param.setValueAtTime(old,t)
 }
 param.linearRampToValueAtTime(value,t+seconds)
}
const musicLevel=.46
async function startMusic(){
 if(!MUSIC)return
 if(!ctx||!hasGesture||musicSource||loadingMusic||muted||document.hidden||Date.now()<nextMusicTry)return
 loadingMusic=true
 try{
  const raw=await fetchTrack();if(!raw)throw Error('music');const bytes=raw.slice(0)


  const buf=await new Promise((resolve,reject)=>ctx.decodeAudioData(bytes,resolve,reject))
  if(buf.duration<301.5)throw Error('Incomplete music')
  // One second of cyclic audio on both sides protects the loop from MP3 padding.
  const rate=buf.sampleRate,overlap=Math.round(.6*rate)
  for(let c=0;c<buf.numberOfChannels;c++){
   const pcm=buf.getChannelData(c)
   for(let i=0;i<overlap;i++){
    const weight=.5-.5*Math.cos(Math.PI*i/(overlap-1))
    const end=301*rate-overlap+i,lead=rate-overlap+i
    pcm[end]+=(pcm[lead]-pcm[end])*weight
   }
  }
  if(ctx.state==='closed')return
  const src=ctx.createBufferSource()
  src.onended=()=>{if(musicSource===src){musicSource=null;if(audible())recover()}}
  src.buffer=buf
  src.loop=true
  src.loopStart=1
  src.loopEnd=301
  musicGain=ctx.createGain()
  musicGain.gain.value=0
  src.connect(musicGain)
  musicGain.connect(soundBus)
  src.start(0,src.loopStart)
  musicSource=src
  ramp(musicGain.gain,musicLevel,.85)
 }catch{
  trackRequest=null;nextMusicTry=Date.now()+5000
 }finally{loadingMusic=false}
}
function quietMusic(type){
 if(!musicSource||type==='tick')return
 const t=ctx.currentTime,g=musicGain.gain
 ramp(g,musicLevel*.56,.045)
 g.setValueAtTime(musicLevel*.56,t+(type==='paper'?.45:.16))
 g.linearRampToValueAtTime(musicLevel,t+(type==='paper'?.96:.58))
}
function arm(){
 if(!audible())return
 try{
  if(!ctx||ctx.state==='closed'){
   musicSource=null;musicGain=null;nextMusicTry=0
   ctx=new (window.AudioContext||window.webkitAudioContext)()
   soundBus=ctx.createGain()
   soundBus.connect(ctx.destination)
   const own=ctx
   own.onstatechange=()=>{
    if(own!==ctx||!audible())return
    if(own.state==='running'){restoreGain();startMusic()}
    else if(!recovering)recover()
   }
  }
  clearTimeout(stopTimer)
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  if(stopTimer||soundBus.gain.value<1)restoreGain()
  stopTimer=undefined
  startMusic()
 }catch{}
}
let away=false,recovering=false,retries=[],generation=0
function audible(){return hasGesture&&!muted&&!document.hidden&&!away}
function restoreGain(){
 if(!audible()||!soundBus)return
 const gain=soundBus.gain,now=ctx.currentTime,level=gain.value
 gain.cancelScheduledValues(now)
 gain.setValueAtTime(level,now)
 gain.linearRampToValueAtTime(1,now+.12)
}
function cancelRecovery(){
 generation++;retries.forEach(clearTimeout);retries=[];recovering=false
}
function recover(){
 if(!audible())return
 cancelRecovery();recovering=true
 const token=generation
 const attempt=()=>{
  if(token!==generation||!audible())return
  arm();restoreGain()
 }
 attempt()
 const current=ctx,clock=ctx?.currentTime
 for(const ms of [180,700,1600])retries.push(setTimeout(()=>{
  if(token!==generation||!audible())return
  if(ms===700&&current&&ctx===current&&ctx.state==='running'&&ctx.currentTime===clock){
   current.suspend().then(attempt).catch(attempt)
  }else if(ctx?.state!=='running'||!musicSource||soundBus.gain.value<.01)attempt()
  if(ms===1600)recovering=false
 },ms))
}
function pauseAudio(){
 cancelRecovery()
 if(!ctx)return
 clearTimeout(stopTimer)
 ramp(soundBus.gain,0,.065)
 stopTimer=setTimeout(()=>{
  if(!audible())ctx.suspend().then(()=>{if(audible())recover()}).catch(()=>{})
 },90)
}
function gesture(e){
 hasGesture=true
 if(!sound.contains(e.target))arm()
}
for(const event of ['pointerdown','pointerup','touchend','click','keydown']){
 document.addEventListener(event,gesture,{passive:true,capture:true})
}
document.addEventListener('visibilitychange',()=>document.hidden?pauseAudio():recover())
window.addEventListener('pagehide',()=>{away=true;pauseAudio()})
window.addEventListener('pageshow',()=>{away=false;recover()})
window.addEventListener('focus',recover)
document.addEventListener('resume',recover)
sound.onclick=()=>{
 hasGesture=true
 muted=!muted
 sound.setAttribute('aria-pressed',String(!muted))
 sound.setAttribute('aria-label',muted?'打开音效':'关闭音效')
 if(muted)pauseAudio()
 else recover()
}
let lastAudio=-1
function fx(type,retry=true){
 if(muted)return
 if(retry&&(!ctx||ctx.state!=='running')){
 arm();ctx?.resume().then(()=>fx(type,false)).catch(()=>{});return
 }
 if(ctx&&ctx.currentTime-lastAudio<.08&&type!=='correct'&&type!=='slip')return
 if(ctx){lastAudio=ctx.currentTime;quietMusic(type)}
 const t=ctx?.currentTime||0; if(ctx?.state==='running'&&type==='unlock'){layer(620,.043,.083);layer(2320,.079,.05,0,true);layer(1040,.026,.14,.075)}
 if(ctx?.state==='running'&&type==='correct'){layer(912,.041,.16);layer(1368,.03,.21,.072)}
 if(muted||!ctx||ctx.state!=='running')return
 
 function layer(freq,vol,dur,delay=0,noise=false){
 let g=ctx.createGain(),a=t+delay,n
 if(noise){
 let buf=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*dur),ctx.sampleRate),v=buf.getChannelData(0)
 for(let i=0;i<v.length;i++)v[i]=(Math.random()*2-1)*(.75+.25*Math.sin(i*.0014))
 n=ctx.createBufferSource();n.buffer=buf
 let f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.setValueAtTime(freq,a);f.frequency.exponentialRampToValueAtTime(freq*.45,a+dur);f.Q.value=.65;n.connect(f);f.connect(g)
 }else{n=ctx.createOscillator();n.frequency.value=freq;n.connect(g)}
 g.connect(soundBus);g.gain.setValueAtTime(.00001,a);g.gain.linearRampToValueAtTime(vol,a+(noise?dur*.24:.002));g.gain.exponentialRampToValueAtTime(.00001,a+dur)
 n.start(a);n.stop(a+dur+.01)
 }
 if(type==='tick'){if(t<stopAt)return;stopAt=t+.085;layer(1030,.028,.076);layer(1630,.009,.1);layer(2900,.05,.04,0,true)}
 if(type==='lift'){layer(360,.035,.16);layer(1540,.12,.42,0,true)}
 if(type==='paper'){layer(1400,.16,.65,0,true);layer(3200,.07,.48,.19,true)}
 if(type==='slip'){layer(3650,.104,.115,0,true);layer(1950,.068,.16,.065,true);layer(475,.022,.084,.075)}
 if(type==='turn')layer(1750,.062,.24,0,true)
}


const activeIndex=0;let pos=0,sel=0,raf,drag,idx=0
function paint(){const tick=Math.round(pos);if(lastTick!==tick&&lastTick!==-1)fx("tick");lastTick=tick;files.forEach((a,i)=>{let t=(i-pos)*2*Math.PI/N,z=Math.cos(t),s=.52+.53*Math.max(0,z),x=Math.sin(t);a.style.left=(35.25-45.5*x)+'%';a.style.top=(41.5+5.68*z)+'%';a.style.zIndex=Math.round(50+41*z);a.style.transform='perspective(700px) rotateY('+(-65*x)+'deg) scale('+s+')';a.style.opacity=.74+.26*z})}
function label(){
 pick.innerHTML='<span>ARCHIVE '+nr(idx)+'　/　'+String(N).padStart(2,'0')+'</span><b>'+esc(chapters[idx].name)+'</b><small>开启档案 →</small>'
 files.forEach((f,i)=>f.classList.toggle('selected',idx===i))
}
function move(to){cancelAnimationFrame(raf);let begin=performance.now(),d=pos;idx=sel=wrap(to);label();function frame(t){let k=rm?1:Math.min(1,(t-begin)/510);pos=d+(to-d)*(1-(1-k)**4);paint();if(k<1)raf=requestAnimationFrame(frame)}raf=requestAnimationFrame(frame)}
set.onpointerdown=e=>{if(e.target.closest('button'))return;cancelAnimationFrame(raf);drag={x:e.clientX,p:pos,last:e.clientX,t:e.timeStamp,v:0,n:e.target.closest('.file')?.dataset.n};set.setPointerCapture(e.pointerId)}
set.onpointermove=e=>{if(!drag)return;if(e.timeStamp>drag.t){drag.v=.45*drag.v+.55*(e.clientX-drag.last)/(e.timeStamp-drag.t);drag.t=e.timeStamp;drag.last=e.clientX}pos=drag.p+(e.clientX-drag.x)/(set.clientWidth*.34);paint()}
set.onpointerup=e=>{if(!drag)return;let {x,n,t,v}=drag;drag=null;if(Math.abs(e.clientX-x)<6&&n!=null){if(sel===+n)return enter();move(+n+N*Math.round((pos-n)/N))}else move(Math.round(pos+(rm||e.timeStamp-t>90?0:Math.max(-1.15,Math.min(1.15,v*110/(set.clientWidth*.34))))))}
set.onpointercancel=()=>{drag=null;move(Math.round(pos))}
pick.onclick=enter
function step(offset){move(idx+offset+N*Math.round((pos-idx)/N))}
$('stepL').onclick=()=>step(1)
$('stepR').onclick=()=>step(-1)
const homeKeys=document.onkeydown=e=>{if(!stage.hidden&&!stage.className){if(e.key==='ArrowRight'||e.key==='ArrowLeft')step(e.key==='ArrowRight'?1:-1);if(e.key==='Enter'&&e.target===document.body)pick.click()}}
label();paint()
const pause=ms=>new Promise(r=>setTimeout(r,rm?0:ms))
async function closeBook(){
 if(book.classList.contains('returning'))return
 book.classList.add('returning')
 document.activeElement?.blur()
 sound.classList.remove('reading')
 stage.hidden=false;stage.style.display=''
 stage.inert=true
 const folder=$('folder')
 const a=sheet.getBoundingClientRect(),b=book.getBoundingClientRect()
 const m='translate('+(a.left-b.left)+'px,'+(a.top-b.top-a.height*1.04)+'px) rotate(-4deg) scale('+a.width/b.width+','+a.height/b.height+')'
 book.style.transformOrigin='top left'
 fx('turn')
 await book.animate([{transform:'none'},{transform:m}],{duration:rm?0:550,easing:'cubic-bezier(.43,0,.26,1)',fill:'forwards'}).finished
 sheet.style.opacity=1
 book.hidden=true
 fx('paper')
 await sheet.animate([{transform:'translateY(-104%) rotate(-4deg)'},{transform:'translateY(0)'}],{duration:rm?0:570,easing:'cubic-bezier(.22,.6,.28,1)'}).finished
 stage.classList.remove('open')

 await pause(650)
 const src=folder.getBoundingClientRect()
 const dest=files[idx].querySelector('.paper').getBoundingClientRect()
 const sy=set.getBoundingClientRect().height
 const target='translate('+(dest.left+dest.width/2-src.left-src.width/2)+'px,'+(dest.top+dest.height/2+stage.clientHeight*.25-src.top-src.height/2)+'px) scale('+dest.width/src.width+')'
 files[idx].style.visibility='hidden'
 stage.classList.remove('lock')
 let fade=vault.animate([{opacity:1},{opacity:1}],{duration:rm?0:560})
 await folder.animate([{transform:'none'},{transform:target}],{duration:rm?0:560,easing:'cubic-bezier(.2,.6,.25,1)'}).finished
 fade.cancel();files[idx].style.visibility='';fx('tick')
 vault.inert=true;set.inert=false;stage.inert=false
 flap.innerHTML='';sheet.innerHTML=''
 sheet.getAnimations().forEach(a=>a.cancel());book.getAnimations().forEach(a=>a.cancel())
 book.innerHTML='';book.className='';book.removeAttribute('style')

 document.onkeydown=homeKeys
}
function medalArt(id){
 const p=d=>'<path d="'+d+'"/>',circle=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
 const star=(x,y,s)=>'<path transform="translate('+x+' '+y+') scale('+s+')" d="M0-10Q0 0 7 0Q0 0 0 10Q0 0-7 0Q0 0 0-10Z" fill="#9b88a4" stroke="none"/>'
 const group=(tr,s)=>'<g transform="'+tr+'">'+s+'</g>'
 const ticket=()=>p('M-44-24H44V-7a7 7 0 0 0 0 14V24H-44V7a7 7 0 0 0 0-14Z M21-24V24 M-35-16H13 M-35 16H13 M28-12V12 M32-12V12 M37-12V12')+p('M-13-11L-10-4L-2-3L-8 2L-6 10L-13 6L-20 10L-18 2L-24-3L-16-4Z')
 const face=(wink)=>'<rect x="-30" y="-30" width="60" height="60" rx="10" fill="#f6fbf8"/>'+circle(0,0,22)+(wink?p('M-14-5L-7-3L-14 0 M7-3Q11-9 15-3M-10 6Q0 6 10 3Q6 20-4 13Z'):p('M-15-4Q-11-10-7-4 M7-4Q11-10 15-4M-12 4Q0 22 12 4 M-13 10L-16 13 M13 10L16 13'))
 const art=typeof id==='object' ?
 '<g transform="translate(-50 -50)" stroke-dasharray="none"><path fill="#d9e5d7" stroke="none" d="'+esc(id.wash||'')+'"/><path fill="#eccdb5" stroke="none" d="'+esc(id.accent||'')+'"/><path stroke-width="1.65" stroke="#53694f" d="'+esc(id.ink)+'"/></g>' : [
 p('M-11 7H-22L-39 20L-36 5C-62-10-44-39-11-39Q27-39 29-13 M-31-16H4 M-27-7H-15 M26-13C61-11 64 22 39 30L43 42L26 33C-21 36-23-14 26-13Z M36 8H5L14 0M5 8L14 16 M-1-24L7-16L0-8'),
 group('translate(-21 -7) rotate(-13)',face(false))+group('translate(20 10) rotate(12)',face(true))+p('M10-31L15-43 M18-27L28-35 M-23 31L-30 40'),
 p('M-41-28Q-41-36-32-36H32Q41-36 41-27V20Q41 29 31 29H-8L-25 42L-22 29H-32Q-41 29-41 20Z')+'<text x="0" y="13" text-anchor="middle" font-family="ZhuqueFangsong,serif" font-size="47" fill="#63765d" stroke="none">字</text>',
 '<rect x="-48" y="-24" width="96" height="62" rx="10"/><rect x="-43" y="-19" width="86" height="52" rx="6"/>'+p('M-32-24L21-44 M-34-7H11M-34-1H11M-34 5H11M-34 11H11M-34 17H11M-35 25H35 M24-1L28-6')+circle(26,3,10)+circle(21,-44,1.7),
 p('M-21 18H21L17 43H-17Z M-25 11H25V18H-25Z M-3 11Q6-13-8-29 M-3 3Q-39 2-43-23Q-15-23-3 3 Q-21-12-31-14 M0-6Q9-32 42-27Q35-3 0-6L30-21 M-6-24Q-22-30-14-46Q3-36-6-24 M-13 25H13 M-11 30H11 M-9 35H9')+group('translate(25 2)',p('M0-6Q-7 1 0 4Q6 2 0-6Z')),
 group('translate(-7 -9) rotate(-18)',ticket())+group('translate(7 12) rotate(12)','<path fill="#f6fbf8" d="M-44-24H44V24H-44Z" stroke="none"/>'+ticket()),
 group('rotate(-16)',p('M-39-16H-15L30-36V22L-15 5H-39Q-46-6-39-16Z M-15-16V5 M-29 6L-24 32H-9L-15 6 M-38-10H-23 M-38-5H-23 M-38 0H-23 M30-15Q44-8 30 2 M43-7H56M41-18L51-25 M42 5L52 11')+'<ellipse cx="30" cy="-7" rx="6" ry="29"/>'),
 p('M-10 18V-27L25-35V9 M-10-18L25-26 M-26-19Q-42-5-30 10 M-34-27Q-56-6-39 17 M37-18Q48-7 38 5 M44-25Q61-9 47 12 M-26 36Q0 43 26 32')+'<ellipse cx="-20" cy="19" rx="10" ry="7" transform="rotate(-18 -20 19)"/><ellipse cx="15" cy="11" rx="10" ry="7" transform="rotate(-18 15 11)"/>'
 ][id]
 const sprig=p('M-7 73Q-75 66-87 6 M-21 70Q-40 56-51 50Q-47 64-21 70 M-38 65Q-55 66-67 61Q-57 74-38 65 M-53 56Q-69 42-79 44Q-73 55-53 56 M-65 44Q-61 29-71 22Q-73 35-65 44 M-78 29Q-95 26-98 9Q-84 14-78 29 M-86 10Q-93-3-83-15Q-78-1-86 10')
 return '<svg '+(typeof id==='object'?'role="img" aria-label="'+esc(id.alt)+'"':'aria-hidden="true"')+' xmlns="http://www.w3.org/2000/svg" viewBox="-118 -93 236 182" stroke="#71836a" stroke-linecap="round" stroke-linejoin="round" fill="none"><g stroke-width="1.25" stroke-dasharray=".12 3.15">'+circle(0,0,62)+p('M-78-23Q-61-68-12-74 M78-23Q61-68 12-74')+sprig+group('scale(-1 1)',sprig)+'</g>'+star(0,-75,1.15)+star(-86,-33,.72)+star(86,-33,.72)+star(0,73,.76)+'<g stroke-dasharray=".45 2.45" stroke-width="1.65" stroke="#52664e">'+art+'</g></svg>'
}

const fmt=n=>n.toLocaleString('en-US'), html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
function num(n){return '<span class="num" aria-label="'+n+'">'+[...String(n)].map(c=>digits[c]?'<img alt="" width="1" height="1" style="width:'+digits[c].w+'em" src="'+digits[c].url+'">':'<small>'+c+'</small>').join('')+'</span>'}
let icon=x=>'<svg viewBox="0 0 150 95" class="illustration">'+x+'</svg>'
let bubbles=icon('<path d="M74 49Q43 66 16 62L4 70L10 54C-12 4 93 -10 91 32M120 80L137 89L133 74C184 10 39 17 62 62Q78 88 120 80Z"/><path stroke-width="4" stroke-dasharray="3 8" d="M26 33H62 M86 57H119"/>')


// Section cover and original folder choreography.
function coverFace(){
 return `<div class="leaf"><div class="brand">${esc(report.owner)}</div>${num(report.year)}<div class="botanical"></div>
 <div class="leafTitle"><small>ARCHIVE　${nr(idx)}</small><h2>${esc(chapters[idx].name)}</h2><time>${esc(report.period)}</time></div>
 <div class="start">开始阅读　→</div></div>`
}
async function enter(){
 if(stage.className||stage.hidden)return
 cancelAnimationFrame(raf)
 pos=idx;paint();arm();fx('lift')
 stage.className='lock';set.inert=true;vault.inert=true
 $('folder').style.background=clr[idx];flap.style.setProperty('--c',clr[idx])
 flap.innerHTML=print(idx);sheet.innerHTML=coverFace();sheet.style.opacity=1
 await pause(775)
 fx('unlock');stage.className='lock open';stage.inert=true
 await pause(800)
 const fly=sheet.cloneNode(true);fly.id='fly'
 $('folder').insertBefore(fly,flap);sheet.style.opacity=0
 fx('paper')
 await fly.animate([{transform:'translateY(0)'},{transform:'translateY(-99%) rotate(-5deg)'}],{duration:rm?0:870,fill:'forwards',easing:'cubic-bezier(.35,0,.25,1)'}).finished
 const r=fly.getBoundingClientRect();fly.remove()
 book.hidden=false;book.inert=true;book.style.visibility='hidden'
 renderChapter()
 const b=book.getBoundingClientRect()
 book.style.visibility=''
 await book.animate([{transform:`translate(${r.x-b.x}px,${r.y+r.width*.086-b.y}px) rotate(-5deg) scale(${r.width/b.width},${r.height/b.height})`},{transform:'none'}],{duration:rm?0:760,easing:'cubic-bezier(.25,.65,.26,1)'}).finished
 stage.hidden=true;stage.style.display='none';book.inert=false
}
const percent=(n,total)=>(100*n/total).toFixed(1)+'%'
const val=v=>typeof v==='number'?fmt(v):esc(v)
const grid=(head,rows)=>`<table><thead><tr>${head.map(v=>`<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${val(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const strips=a=>`<div class="strips">${a.map(([k,n])=>`<div class="line"><span class="${k.length>9?'long':''}">${esc(k).replace(/(\[[^\]]+\])/g,'<i>$1</i>')}</span><div><b style="width:${n/Math.max(1,...a.map(r=>r[1]))*100}%"></b></div><strong>${fmt(n)}</strong></div>`).join('')}</div>`
const messages=a=>`<div>${a.map(([time,name,text])=>`<div class="msg ${name==='我'?'me':''}"><small>${esc(name)}　${esc(time)}</small><span>${esc(text)}</span></div>`).join('')}</div>`
function section([type,a,b,c,d],index){
 switch(type){
 case 'award':return `<figure>${medalArt(a)}<div class="center"><h2>${esc(b)}</h2><h3>—　${esc(c)}　—</h3></div><p class="center">${esc(d).replaceAll('\n','<br>')}</p></figure>`
 case 'big':return `<div class="center hero">${num(a)}<p>${esc(b)}</p></div>`
 case 'duo':return `<div class="duo"><div>${num(a)}<p>${esc(b)}</p></div><div>${num(c)}<p>${esc(d)}</p></div></div>`
 case 'share':return `<div><div class="row"><span>我发出　${fmt(a)}</span><span>收到　${fmt(b-a)}</span></div><div class="bar" style="--w:${percent(a,b)}"><span>${percent(a,b)}</span><span>${percent(b-a,b)}</span></div></div>`
 case 'events':return `<div>${a.map(([date,k,t])=>`<div class="event"><h3><em>${esc(date)}</em>${esc(k)}</h3><p>${esc(t)}</p></div>`).join('')}</div>`
 case 'rows':return `<div>${a.map(([x,y])=>`<div class="data"><span>${esc(x)}</span><em>${esc(y)}</em></div>`).join('')}</div>`
 case 'chat':return messages(a)
 case 'tags':return `<div class="tags">${a.map(([x,n])=>`<span class="tag">${esc(x)}　${n}</span>`).join('')}</div>`
 case 'lead':return `<p>${esc(a)}</p>`
 case 'bubbles':return '<div>'+bubbles+'</div>'
 case 'caption':return `<div class="dialogueCaption">${esc(a)}</div>`
 case 'bars':return strips(a)
 case 'quote':return `<blockquote>${esc(a)}<small>${esc(b)}</small></blockquote>`
 case 'table':return grid(a,b)
 default:return `<div data-widget="${index}" class="${type}"></div>`
 }
}
function selector(labels,i,handler){
 return `<div class="switch">${labels.map((l,j)=>`<button data-action="${handler}" data-index="${j}" aria-pressed="${j===i}">${esc(l)}</button>`).join('')}</div>`
}
// Shared scale for the columns, separate vertical scale for the aligned daily averages.
function graph(a,i,kol=0){
 const max=Math.max(1,...a)
 return `<div class="graph ${kol?'short':''}">${a.map((n,j)=>`<button data-action="month" data-index="${j}" aria-label="${j+1} 月，${fmt(n)} 条" aria-pressed="${i===j}" class="${i===j?'top':''}"><i style="height:${n/max*100}%"></i><label>${j+1}</label></button>`).join('')}</div>`
}
function curve(values,i){
 const max=Math.max(...values),min=Math.min(...values)
 const y=v=>49-36*(v-min)/(max-min||1)
 const pts=values.map((v,j)=>[12+24*j,y(v)])
 return `<div class="curve"><svg viewBox="0 0 288 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 13H288M0 31H288M0 49H288" stroke="#d7ceda" stroke-width=".65" stroke-dasharray="2 3"/><polyline points="${pts.join(' ')}" stroke="#9977a4" stroke-width="1.55" fill="none" stroke-linejoin="round"/>${pts.map(([x,y],j)=>`<circle cx="${x}" cy="${y}" r="${i===j?3.8:2.45}" fill="${i===j?'#875b91':'#faf8fb'}" stroke="#9977a4" stroke-width="1.2"/>`).join('')}</svg>${values.map((v,j)=>`<button aria-label="${j+1} 月日均 ${v} 条" data-action="month" data-index="${j}"></button>`).join('')}</div>`
}
function widget(el,[kind,a,b]){
 let mode=0,i=0
 function draw(){
 let r=a[i],content=''
 if(kind==='friends'){
 content=`<div class="rankhead"><span>排名　好友</span><span>收发</span><span>占比</span></div>${a.map(([name,n],j)=>`<button class="rankrow" data-action="row" data-index="${j}" aria-pressed="${i===j}"><span><i>${nr(j)}</i>${esc(name)}</span><span>${fmt(n)}</span><span>${percent(n,b)}</span><b style="width:${n/a[0][1]*100}%"></b></button>`).join('')}<div class="detail" aria-live="polite">${esc(r[0])}　·　我发出 ${fmt(r[2])} 条<br>互发 ${r[4]} 天　我先 ${r[5]} 天　对方先 ${r[6]} 天</div>`
 }else if(kind==='switchBars'){
 content=selector(a.map(x=>x[0]),mode,'mode')+strips(a[mode][1])
 }else if(kind==='months'){
 content=selector(['单聊收发','单聊发出'],mode,'mode')+`<div class="row key"><span>${i+1} 月</span><em>收发 ${fmt(r[1])}　发出 ${fmt(r[0])}</em></div>`+graph(a.map(t=>t[1-mode]),i,1)+`<div class="row key"><span>全部会话 · 日均发出</span><em>${r[2]} 条</em></div>`+curve(a.map(t=>t[2]),i)+``
 }else if(kind==='moments'){
 const options=['动态','点赞','他人留言','自己评论']
 content=selector(options,mode,'mode')+graph(a.map(t=>t[[0,3,4,5][mode]]),i)+`<h3><em>${i+1} 月</em>　${r[0]} 条动态</h3><div class="detail" aria-live="polite">普通图位 ${r[1]} 个　·　无正文 ${r[2]} 条<br>赞 ${r[3]}　他人留言 ${r[4]}　自己评论 ${r[5]}</div>`
 }else if(kind==='topics'){
 const [title,values]=a[mode]
 content=selector(a.map(t=>t[0]),mode,'mode')+graph(values,i)+`<div class="row key"><h3>${i+1} 月　${esc(title)}</h3><em>${values[i]} 条</em></div>`
 }else if(kind==='cards'){
 content=`<div class="slips"><h3><mark>${esc(r[0])}</mark></h3>${r[1].map(([date,txt,list])=>`<div class="moment"><time>${esc(date)}</time>　${esc(txt)}${messages(list.map(([name,msg])=>['',name,msg]))}</div>`).join('')}</div><div class="row"><button data-action="prev">← 上一张</button><small>${i+1} / ${a.length}</small><button data-action="next">下一张 →</button></div>`
 }
 el.innerHTML=content
 }
 if(kind==='topics')i=a[0][1].indexOf(Math.max(...a[0][1]))
 draw()
 el.onclick=e=>{
 const ui=e.target.closest('[data-action]');if(!ui)return
 const {action,index}=ui.dataset
 if(action==='mode'){
 mode=Number(index)
 if(kind==='topics')i=a[mode][1].indexOf(Math.max(...a[mode][1]))
 }else if(action==='prev'||action==='next'){
 i=(i+(action==='prev'?-1:1)+a.length)%a.length;fx('slip')
 }else i=Number(index)
 const kb=e.detail===0
 el.classList.add('updated');draw()
 if(kb)el.querySelector(`[data-action="${action}"]${index!=null?'[data-index="'+index+'"]':''}`)?.focus({preventScroll:true})
 }
}
function renderChapter(){
 const {name,pages}=chapters[idx]
 book.innerHTML=`<button class="return coverBack">← 档案馆</button><button id="cover" aria-label="开始阅读">${coverFace()}</button>
 <header><button class="return">← 档案馆</button><span>${nr(idx)}　${esc(name)}</span></header>`+
 pages.map(({title,blocks},j)=>`<section data-page="${j}" class="page ${blocks[0][0]==='award'?'honors':''}"><h2>${esc(title)}</h2>${blocks.map(section).join('')}<footer>${lily}</footer></section>`).join('')
 const timelineIndex=pages.findIndex(p=>p.timeline)
 if(timelineIndex>=0){
  const panel=book.querySelector('[data-page="'+timelineIndex+'"]')
  panel.classList.add('yearline')
  const list=panel.querySelector('.event').parentElement
  list.className='monthList'
  list.setAttribute('aria-label','全年时间轴')
  list.tabIndex=0
  
  Array.from(list.children).forEach((row,i)=>{
   const j=pages.findIndex(p=>p.month===i+1)
   if(j<0)return
   const btn=document.createElement('button')
   btn.className='jumpMonth'
   btn.dataset.jump=j+1
   btn.setAttribute('aria-label','查看'+(i+1)+'月对话')
   row.append(btn)
   book.querySelector('[data-page="'+j+'"] h2').insertAdjacentHTML('afterend','<button class="toMonths" data-jump="'+(timelineIndex+1)+'">← 全年时间轴</button>')
  })
 }
 book.querySelectorAll('[data-widget]').forEach(el=>widget(el,pages[el.closest('.page').dataset.page].blocks[el.dataset.widget]))
 bindPages()
}

function bindPages(){
function leave(){dispose();document.onkeydown=null;closeBook()}
book.querySelectorAll('.return').forEach(el=>el.onclick=leave)
const cover=$('cover'),head=book.querySelector('header')
const panels=[cover,...book.querySelectorAll('.page,.end')]
const nav=document.createElement('nav')
nav.innerHTML='<button aria-label="上一页">←</button><output aria-live="polite"></output><button aria-label="下一页">→</button>'
const [prevPage,indicator,nextPage]=nav.children
const view=document.createElement('div');view.id='view'
const rail=document.createElement('div');rail.id='pages'
view.append(rail);book.append(view,nav)
panels.forEach(el=>{let frame=document.createElement('div');frame.className='frame';frame.append(el);rail.append(frame)})
const seen=new Set();let pageNo=0,x0,y0,dx=0,lock='',fitFrame
function fit(){
 const panel=panels[pageNo],frame=panel.parentElement
 if(!pageNo)return
 const H=frame.clientHeight
 if(!H)return
 panel.style.transform=''
 panel.classList.remove('compact','dense')
 for(let c of ['compact','dense']){
 if(panel.scrollHeight<=H+1)break
 panel.classList.add(c)
 }
 for(const number of panel.querySelectorAll('.hero .num,.duo .num')){
 number.style.fontSize=''
 const ratio=(number.parentElement.clientWidth-6)/Math.max(1,number.scrollWidth)
 if(ratio<1)number.style.fontSize=(parseFloat(getComputedStyle(number).fontSize)*ratio*.97)+'px'
 }
 const k=Math.min(1,H/panel.scrollHeight,frame.clientWidth/panel.scrollWidth)
 frame.classList.toggle('longpage',k<.86)
 if(k<.86)return
 panel.style.transform='scale('+k+')'
}
function schedule(){cancelAnimationFrame(fitFrame);fitFrame=requestAnimationFrame(fit)}
const observer=new MutationObserver(schedule)
function show(n,silent=false){
 n=Math.max(0,Math.min(panels.length-1,n))
 const change=n!==pageNo
 if(change&&document.activeElement instanceof HTMLElement)document.activeElement.blur()
 if(change&&!silent)fx('turn')
 pageNo=n;view.style.setProperty('--edge',0)
 if(!seen.has(n)){
 seen.add(n)
 panels[n].querySelectorAll('.graph button,.bar,.line b').forEach((bar,i)=>bar.style.setProperty('--delay',Math.min(i*24,260)+'ms'))
 panels[n].classList.add('reveal')
 }
 book.classList.toggle('reading',n>0)
 head.inert=nav.inert=!n;book.querySelector('.coverBack').hidden=!!n
 sound.classList.toggle('reading',n>0)
 indicator.textContent=String(n).padStart(2,'0')+' / '+(panels.length-1)
 nextPage.textContent=n===panels.length-1?'收藏 ←':'→';nextPage.setAttribute('aria-label',n===panels.length-1?'重新收藏':'下一页')
 for(let [i,p] of panels.entries()){p.parentElement.inert=i!==n;p.parentElement.setAttribute('aria-hidden',String(i!==n))}
 observer.disconnect();observer.observe(panels[n],{childList:true,subtree:true,characterData:true})
 rail.style.transition=(silent||rm)?'none':'transform .42s cubic-bezier(.2,.75,.24,1)'
 rail.style.transform='translate3d('+(-100*n)+'%,0,0)'
 fit()
}
function backPage(){show(pageNo-1)}
book.querySelectorAll('[data-jump]').forEach(btn=>btn.onclick=()=>show(Number(btn.dataset.jump)))
function forwardPage(){show(pageNo+1)}
prevPage.onclick=backPage
nextPage.onclick=()=>pageNo===panels.length-1?leave():forwardPage()
cover.onclick=forwardPage
let moved=false
view.addEventListener('touchstart',e=>{
 lock='';dx=0;moved=false
 if(e.touches.length!==1||e.target.closest('textarea,input[type=text]'))return
 x0=e.touches[0].clientX;y0=e.touches[0].clientY;lock='pending'
},{passive:true})
view.addEventListener('touchmove',e=>{
 if(!lock||e.touches.length!==1)return
 dx=e.touches[0].clientX-x0
 const dy=e.touches[0].clientY-y0
 if(lock==='pending'){
 if(Math.max(Math.abs(dx),Math.abs(dy))<7)return
 if(Math.abs(dx)<Math.abs(dy)){lock='';return}
 lock='horizontal';rail.style.transition='none';moved=true
 }
 if(e.cancelable)e.preventDefault()
 if(!rm)view.style.setProperty('--edge',Math.min(.8,Math.abs(dx)/125));if(!rm)rail.style.transform='translate3d('+(-pageNo*view.clientWidth+dx*((pageNo===0&&dx>0||pageNo===panels.length-1&&dx<0)?.14:1))+'px,0,0)'
},{passive:false})
function endSwipe(e){
 if(lock==='horizontal'){
 show(pageNo+(e.type==='touchend'&&Math.abs(dx)>Math.min(46,view.clientWidth*.115)?-Math.sign(dx):0))
 setTimeout(()=>moved=false,300)
 }
 lock=''
}
view.addEventListener('touchend',endSwipe);view.addEventListener('touchcancel',endSwipe)
view.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation()}},true)
document.onkeydown=e=>{
 if(book.inert)return
 if(e.key==='Escape')leave();if(e.key==='ArrowRight')forwardPage()
 if(e.key==='ArrowLeft')backPage()
}
window.addEventListener('resize',schedule)
const ro=window.ResizeObserver?new ResizeObserver(schedule):null;ro?.observe(view);function dispose(){document.fonts.removeEventListener("loadingdone",schedule);observer.disconnect();ro?.disconnect();cancelAnimationFrame(fitFrame);window.removeEventListener('resize',schedule)}
document.fonts.ready.then(schedule);document.fonts.addEventListener("loadingdone",schedule)
show(0,true)



}

}
