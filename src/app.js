(()=>{
const el=id=>document.getElementById(id), entry=el('entry'),upload=el('upload'),err=el('error'),records=el('records'),demo=JSON.parse(records.textContent)
el('set').append(entry)
el('who').textContent='YOUR ARCHIVE'
el('when').textContent='✧'
el('head').querySelector('h1').textContent=demo.title
const promptText=window.REPORT_PROMPT
const form=el('packForm'), panel=el('builder'), msg=el('pkgMsg'), enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0})
function crc(bytes){let c=-1;for(let x of bytes)c=(c>>>8)^crcTable[(c^x)&255];return (c^-1)>>>0}
function assertPack(test,why){if(!test)throw Error(why)}
function view(bytes){return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)}
async function extract(file,chat){
 const err=chat?'聊天记录':'朋友圈',bad=err+' ZIP 无法读取，请重新导出标准、未加密的 ZIP。'
 assertPack(file.size>=22&&file.size<2147483648,bad)
 const bytes=async(i,n)=>new Uint8Array(await file.slice(i,i+n).arrayBuffer())
 let tail=await bytes(Math.max(file.size-65557,0),65557),v=view(tail),i=tail.length-22
 for(;i>=0&&v.getUint32(i,true)!==0x06054b50;i--){}
 assertPack(i>=0,bad)
 const count=v.getUint16(i+10,true),size=v.getUint32(i+12,true),at=v.getUint32(i+16,true)
 assertPack(count<65535&&size<24000000&&at+size<=file.size,bad)
 let dir=await bytes(at,size),d=view(dir),list=[],total=0
 for(let j=0,p=0;j<count;j++){
  assertPack(d.getUint32(p,true)===0x02014b50,bad)
  const n=d.getUint16(p+28,true),name=new TextDecoder().decode(dir.subarray(p+46,p+46+n))
  if(!/(^|\/)__MACOSX\/|(^|\/)\._/.test(name)&&(chat?/\.csv$/i:/(^|[\\/])data\.json$/i).test(name)){
   let m=d.getUint16(p+10,true),off=d.getUint32(p+42,true),len=d.getUint32(p+20,true),raw=d.getUint32(p+24,true),sum=d.getUint32(p+16,true)
   total+=raw
   assertPack(!(d.getUint16(p+8,true)&1)&&[0,8].includes(m)&&off+len<=at,bad)
   assertPack(total<110*1024*1024&&len<=115343360&&list.length<6000,'文件过大，请缩小导出范围后重试。')
   list.push(async()=>{
    const h=view(await bytes(off,30));assertPack(h.getUint32(0,true)===0x04034b50,bad)
    let start=off+30+h.getUint16(26,true)+h.getUint16(28,true)
    let stream=file.slice(start,start+len).stream()
    if(m)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
    let reader=stream.getReader(),out=new Uint8Array(raw),pos=0
    for(;;){let a=await reader.read();if(a.done)break;assertPack(pos+a.value.length<=raw,bad);out.set(a.value,pos);pos+=a.value.length}
    assertPack(pos===raw&&crc(out)===sum,bad)
    return dec.decode(out)
   })
  }
  p+=46+n+d.getUint16(p+30,true)+d.getUint16(p+32,true)
 }
 assertPack(chat?list.length:list.length===1,chat?'未找到聊天 CSV，请确认没有选反，聊天记录需导出为 CSV 压缩包。':'朋友圈 ZIP 需要含一份 data.json，请检查导出内容。')
 return list
}
async function zipPack(files){
 let parts=[],dir=[],offset=0,ds=0
 const header=n=>{let a=new Uint8Array(n),d=view(a);return [a,(i,v)=>d.setUint16(i,v,true),(i,v)=>d.setUint32(i,v,true)]}
 for(let [name,value] of Object.entries(files)){
  let key=enc.encode(name),raw=enc.encode(value),body=raw,method=0
  try{let stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));body=new Uint8Array(await new Response(stream).arrayBuffer());method=8}catch{}
  let [a,w,l]=header(30);l(0,0x04034b50);w(4,20);w(6,2048);w(8,method);w(12,33);l(14,crc(raw));l(18,body.length);l(22,raw.length);w(26,key.length)
  let [b,u,g]=header(46);g(0,0x02014b50);u(4,20);b.set(a.subarray(4),6);g(42,offset)
  parts.push(a,key,body);dir.push(b,key);ds+=46+key.length;offset+=30+key.length+body.length
 }
 let [z,w,l]=header(22);l(0,0x06054b50);w(8,dir.length/2);w(10,dir.length/2);l(12,ds);l(16,offset)
 return new Blob([...parts,...dir,z],{type:'application/zip'})
}
function parseRows(s,cb){
 let row=[],field='',q=false
 for(let i=0;i<=s.length;i++){
  let c=s[i]??'\n'
  if(c==='"'){if(q&&s[i+1]==='"'){field+='"';i++}else q=!q}
  else if(!q&&(c===','||c==='\n'||c==='\r')){
   row.push(field);field=''
   if(c!==','){if(row.some(x=>x!==''))cb(row);row=[]}
  }else field+=c
 }
 assertPack(!q,'CSV 有未闭合引号，请重新导出。')
}
const valOf=id=>el(id).value.trim()
let objectURL,working=false
function clearResult(){
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL=null;el('donePack').hidden=true;el('savePack').removeAttribute('href');msg.textContent='';el('makePack').hidden=false
}
el('packOpen').onclick=()=>{panel.showModal();panel.scrollTop=0}
panel.oncancel=e=>{if(working)e.preventDefault()}
el('packClose').onclick=()=>panel.close()
el('toReport').onclick=()=>{panel.close();if(entry.classList.contains('hasSaved'))el('imp').click();else el('selectFile').focus()}
el('clearPack').onclick=()=>{form.reset();clearResult();panel.scrollTop=0}
form.oninput=clearResult
el('copyPack').onclick=async()=>{try{await navigator.clipboard.writeText(el('askAI').value);el('copyPack').textContent='已复制'}catch{el('askAI').select();el('copyPack').textContent='已选中，请手动复制'}}
form.onsubmit=async e=>{
 e.preventDefault();if(working)return
 clearResult();working=true;el('inputsPack').disabled=el('packClose').disabled=true
 try{
 const year=valOf('yr'),me=valOf('sender'),owner=valOf('display')
 assertPack(me&&owner,'请填好微信昵称和报告显示名。')
 const reportProgress=t=>msg.textContent=t
 reportProgress('核对两份压缩包…')
 const chat=await extract(el('chats').files[0],true),mom=await extract(el('moments').files[0],false)
 const data=JSON.parse(await mom[0]())
 assertPack(Array.isArray(data.items)&&(!data.category||data.category==='moments'),'请使用 Moect 朋友圈导出的 data.json。')
 const dateOf=x=>{let s=x.time_str||'';if(!/^\d{4}-\d{2}/.test(s)&&Number(x.create_time)>0)s=new Date(Number(x.create_time)*(x.create_time>1e12?1:1000)+28800000).toISOString();assertPack(/^\d{4}-\d{2}/.test(s),'部分动态缺少可识别日期，无法按年筛选。');return s}
 const items=data.items.filter(x=>dateOf(x).startsWith(year+'-'))
 const fields='时间,会话,发送者,类型,内容,消息ID'.split(',')
 const csv=['\ufeff来源序号,'+fields.join(',')+'\r\n'],months=Array(12).fill(0)
 let files=0,mine=0,first='',last=''
 for(let [idx,read] of chat.entries()){
  if(idx%30===0)reportProgress('整理聊天记录 '+(idx+1)+' / '+chat.length)
  let columns,used=false
  parseRows(await read(),r=>{
   if(!columns){columns=fields.map(h=>r.findIndex(v=>v.trim()===h));assertPack(columns.every(i=>i>=0),'聊天 CSV 字段不全，请用 Moect 导出含消息ID的 CSV。');return}
   let a=columns.map(i=>r[i]),t=a[0]?.trim(),m=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(t)
   assertPack(m&&+m[2]>=1&&+m[2]<=12&&a.every(v=>v!==undefined),'发现日期或字段异常的聊天记录，请检查 CSV。')
   if(m[1]!==year)return
   if(!used){used=true;files++}
   months[+m[2]-1]++;if(a[2].trim()===me)mine++
   if(!first||t<first)first=t;if(t>last)last=t
   csv.push((idx+1)+','+a.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')+'\r\n')
  })
 }
 const rows=csv.length-1
 assertPack(rows,'聊天记录中没有所选年份的数据，请核对年份。')
 reportProgress('生成分析包…')
 let options=[owner,year,me,valOf('exclude'),valOf('omit'),valOf('rename'),valOf('preference')]
 let prompt=promptText.split('—— 从这里复制 ——').pop().trim()
 let i=0
 prompt=prompt.replace(/^(我的昵称|年份|本人在聊天 CSV 中的发送者名|屏蔽人物|屏蔽事件或话题|好友改名|隐私偏好)：.*$/gm,(_,k)=>k+'：'+JSON.stringify(options[i++]||'无'))
 prompt+='\n输入核对.json 仅供核对原始覆盖量，不能当作去重和屏蔽后的正式结果。按来源序号核对每份 CSV 是否读全，发现内容不完整时明确告知。'
 assertPack(i===7,'提示词版本不匹配。')
 prompt=prompt.replace('读取 ZIP 内所有会话 CSV','读取聊天记录.csv，按来源序号区分原会话文件，保留同名不同会话').replace('resources、media_diagnostics','resources、media_diagnostics，仅含类型和状态，不含媒体原件')
 const stats={年份:+year,聊天CSV文件数:files,聊天原始行数:rows,按月原始行数:months,昵称精确匹配行数:mine,首条时间:first,末条时间:last,动态条数:items.length,点赞条数:items.reduce((n,x)=>n+(x.likes?.length||0),0),评论条数:items.reduce((n,x)=>n+(x.comments?.length||0),0),说明:'仅核对输入范围，尚未去重、排除群聊或执行屏蔽。实际年报请按提示词重算。'}
 const clean=JSON.stringify({owner:data.owner,partial_local_cache:data.partial_local_cache,time_zone:data.time_zone,items},(k,v)=>['resources','media_diagnostics'].includes(k)?(Array.isArray(v)?v.map(x=>({kind:x?.kind,status:x?.status,role:x?.role})):[]):['avatar','author_avatar','media_status','location','url'].includes(k)?undefined:v)
 const blob=await zipPack({'数据分析提示词.txt':prompt,'report.template.json':JSON.stringify(demo,null,2),'输入核对.json':JSON.stringify(stats,null,2),'聊天记录.csv':csv.join(''),'data.json':clean})
 const link=el('savePack');link.href=objectURL=URL.createObjectURL(blob);link.download=year+'年度报告_AI分析包.zip'
 msg.textContent=year+' 年 · '+files+' 份 CSV · '+rows.toLocaleString()+' 条消息 · '+items.length+' 条动态。'+(!mine?' 未匹配到你的微信昵称，请核对后再发送。':'')+(!items.length?' 当年没有可用动态。':data.partial_local_cache?' 朋友圈仅含本机已缓存的部分。':'')
 el('makePack').hidden=true;el('donePack').hidden=false;el('copyPack').textContent='复制指令'
 link.textContent='下载 AI 分析包 · '+(blob.size/1048576).toFixed(2)+' MB'
 requestAnimationFrame(()=>panel.scrollTop=panel.scrollHeight)
 }catch(x){msg.textContent=x.name==='Error'?x.message:'读取失败。请使用新版浏览器，检查 ZIP 是否完整、未加密，CSV 是否为 UTF-8。'}
 finally{working=false;el('inputsPack').disabled=el('packClose').disabled=false}
}
el('selectFile').onclick=()=>{if(allowed&&!busy&&!privacy.open)upload.click()}
upload.onchange=()=>{loadFile(upload.files[0]);upload.value=''}
for(const ev of ['dragover','drop','dragleave'])document.addEventListener(ev,e=>{
 if(panel.open){if(e.target.type!=="file")e.preventDefault();return}e.preventDefault();if(!allowed||privacy.open||busy||started||passBox.open)return
 entry.classList.toggle('over',ev==='dragover')
 if(ev==='drop')loadFile(e.dataTransfer.files[0])
})
function check(d){
 let at='报告'
 const need=(ok,msg)=>{if(!ok)throw Error(at+'：'+msg)}
 const text=x=>typeof x==='string'&&x.length<=2000
 const n=x=>Number.isSafeInteger(x)&&x>=0
 const num=x=>n(x)||(text(x)&&/^\d{1,10}(\.\d{1,3})?%?$/.test(x))
 const val=x=>text(x)||Number.isFinite(x)
 const list=(a,f,max=60)=>Array.isArray(a)&&a.length>0&&a.length<=max&&a.every(f)
 const row=(...fs)=>r=>Array.isArray(r)&&r.length===fs.length&&fs.every((f,i)=>f(r[i]))
 const pairs=a=>list(a,row(text,n)), months=a=>list(a,n)&&a.length===12
 const modern=d?.schemaVersion===2
 const seenArt=new Set()
 function pathOK(s){
  if(typeof s!=='string'||s.length>4000||!/^M[0-9MLHVQCZ.,\s]+$/.test(s))return false
  let drawn=false
  for(const seg of s.split(/(?=[MLHVQCZ])/)){
   const cmd=seg[0],args=seg.slice(1).trim(),size={M:2,L:2,H:1,V:1,Q:4,C:6,Z:0}[cmd]
   if(cmd==='Z'){if(args)return false;continue}
   if(!/^\d+(?:\.\d+)?(?:(?:\s*,\s*|\s+)\d+(?:\.\d+)?)*$/.test(args))return false
   const values=args.split(/[\s,]+/)
   if(!size||values.length%size||values.some(v=>Number(v)>100))return false
   if(cmd!=='M'||values.length>2)drawn=true
  }
  return drawn
 }
 const artOK=a=>!modern&&n(a)&&a<8||a&&typeof a==='object'&&text(a.alt)&&a.alt.trim()&&pathOK(a.ink)&&[a.wash,a.accent].every(v=>v===undefined||v===''||pathOK(v))
 const types={
 lead:row(text),note:row(text),bubbles:row(),quote:row(text,text),big:row(num,text),duo:row(num,text,num,text),share:row(n,n),
 rows:row(a=>list(a,row(text,val))),bars:row(pairs),tags:row(pairs),chat:row(a=>list(a,row(text,text,text))),
 events:row(a=>list(a,row(text,text,text))),table:row(a=>list(a,text),a=>list(a,r=>list(r,val))),
 award:row(artOK,text,text,text),switchBars:row(a=>list(a,row(text,pairs))),
 friends:row(a=>list(a,row(text,n,n,n,n,n,n,n)),n),
 months:row(a=>list(a,row(n,n,x=>Number.isFinite(x)&&x>=0))&&a.length===12),
 moments:row(a=>list(a,row(n,n,n,n,n,n))&&a.length===12),
 topics:row(a=>list(a,row(text,months))),
 cards:row(a=>list(a,row(text,b=>list(b,row(text,text,c=>list(c,row(text,text)))))))
 }
 need(d&&list(d.chapters,Boolean,6)&&d.chapters.length===6,'需要六章，请选择按模板生成的 report.json，不要选择微信原始文件。')
 need(n(d.year)&&d.year>=1000&&d.year<=9999,'year 请填四位整数')
 for(const k of ['owner','title','period'])need(text(d[k])&&d[k].trim(),k+' 不能为空')
 d.chapters.forEach((c,i)=>{
 at='第 '+(i+1)+' 章'
 need(text(c.name)&&c.name.trim()&&list(c.pages,Boolean,80),'缺少章节名称或页面')
 c.color=demo.chapters[i].color
 c.pages.forEach((p,j)=>{
 at='第 '+(i+1)+' 章第 '+(j+1)+' 页'
 need(text(p.title)&&list(p.blocks,Array.isArray,20),'请检查 title 和 blocks')
 if(p.timeline)need(p.blocks.some(b=>b[0]==='events'),'时间轴缺少 events')
 p.blocks.forEach((b,k)=>{
 at='第 '+(i+1)+' 章第 '+(j+1)+' 页第 '+(k+1)+' 块'
 const [t,...args]=b
 if(t==='award'){
  need(artOK(b[1]),'请检查奖项插画的 alt 和 ink，路径只使用大写 M L H V Q C Z 和 0 至 100 的坐标。')
  if(modern){
   need(i===5&&p.blocks.length===1&&b.slice(2).every(x=>text(x)&&x.trim()),'请在第六章每页单独填写一个奖项、获奖人和颁奖词。')
   const key=b[1].ink.replace(/[\s,]+/g,' ').trim()
   need(!seenArt.has(key),'请为每个奖项设计不同的主线稿。')
   seenArt.add(key)
  }
 }
 need(text(t)&&Object.hasOwn(types,t)&&types[t](args),'请对照模板检查 '+String(t).slice(0,24)+' 的类型、列数和数据')
 if(t==='share')need(b[2]>0&&b[1]<=b[2],'发出数不能大于总数，总数须大于零')
 if(t==='friends')need(b[2]>0&&b[1][0][1]>0&&b[1].every(r=>r[2]<=r[1]&&r[1]<=b[2]&&r[5]+r[6]===r[4]&&r[4]<=r[3]),'请核对收发量和互发日的先后手天数')
 if(t==='table')need(b[2].every(r=>r.length===b[1].length),'表头与数据列数不一致')
 })
 })
 })
 at='年度颁奖典礼'
 if(modern)need(seenArt.size>=5&&seenArt.size<=8,'新版报告需要 5—8 项奖，每项都要有独立插画。')
}
let started=false, db, busy=false

function openDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('ChatArchiveReader-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('reports')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=req.onblocked=()=>reject(Error('本机存储不可用'))
 })
}
function transaction(mode,fn){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('reports',mode), s=tx.objectStore('reports')
  const result=fn(s)
  tx.oncomplete=()=>resolve(result?.result)
  tx.onabort=tx.onerror=()=>reject(Error('保存失败，请检查浏览器存储空间。'))
 })
}
const readKey=key=>transaction('readonly',s=>s.get(key))
const keyFor=d=>JSON.stringify([d.year,d.owner.trim()])
function readingCopy(source){
 const d=JSON.parse(JSON.stringify(source))
 for(const c of d.chapters){
  for(const p of c.pages){
   p.blocks=p.blocks.flatMap(([type,...args],i,blocks)=>{
    if(type!=='note')return [[type,...args]]
    if(blocks[i+1]?.[0]==='chat'&&/^与.{1,60}的对话/.test(args[0]))return [['caption',args[0]]]
    return []
   })
  }
  c.pages=c.pages.filter(p=>p.blocks.length && !(c===d.chapters[0] && p.title.replace(/[\s，,。？！?!：:、·「」《》]/g,'')==='这一册收进了什么'))
  if(!c.pages.length)c.pages=[{title:c.name,blocks:[['bubbles']]}]
 }
 return d
}
const privacy=el('privacy'),library=el('library'),passBox=el('passBox')
let allowed=false
privacy.addEventListener('cancel',e=>e.preventDefault())
privacy.showModal()
let init
el('accept').onclick=()=>{allowed=true;privacy.close();init??=initStorage();init.then(()=>{if(!started&&!panel.open&&!el('opts').open)(library.querySelector('button')||el('packOpen')).focus({preventScroll:true})})}
el('privacyLink').onclick=()=>privacy.showModal()
el('once').checked=true
const available=!!(window.isSecureContext&&window.crypto?.subtle)
const mode=()=>document.querySelector('input[name=keep]:checked').value
function hint(){
 el('retention').textContent=({once:'不写入本机档案。刷新或退出后需重新导入。',plain:'未加密。同一浏览器的其他使用者也能打开。',secure:'仅加密浏览器内的副本。密码无法找回，请保管好原文件。'})[mode()]
}
hint();el('modes').onchange=hint
el('secure').disabled=!available
const showError=s=>{err.textContent=s;err.scrollIntoView({block:'nearest'})}
function password(newOne,action){
 return new Promise(resolve=>{
 const form=el('passForm'),a=el('pass'),b=el('again'),feedback=el('passwordError'),ok=el('submitPass'),cancel=el('cancelPass')
 let working=false,result
 form.reset();feedback.textContent=''
 b.hidden=!newOne;b.disabled=!newOne;b.style.display=newOne?'block':'none'
 el('passTitle').textContent=newOne?'为这份档案设置密码':'解锁本机档案'
 el('passTip').textContent=newOne?'建议使用独立长密码，至少 10 个字符。密码无法找回。原始 JSON 仍是明文，请单独保管。':'请输入保存时设置的密码。解锁只对本次阅读有效。'
 const label=newOne?'加密并保存':'解锁阅读'
 ok.textContent=label;ok.disabled=cancel.disabled=false
 passBox.oncancel=e=>{if(working)e.preventDefault()}
 cancel.onclick=()=>passBox.close()
 passBox.onclose=()=>{form.reset();form.onsubmit=null;passBox.onclose=null;passBox.oncancel=null;resolve(result)}
 form.onsubmit=async e=>{
 e.preventDefault();if(working)return
 if(newOne&&Array.from(a.value.trim()).length<10){feedback.textContent='请至少输入 10 个字符。';return}
 if(newOne&&a.value!==b.value){feedback.textContent='两次密码不一致，请重新输入。';return}
 feedback.textContent='';working=ok.disabled=cancel.disabled=true;ok.textContent='处理中…'
 try{result=await action(a.value);passBox.close()}
 catch{feedback.textContent=newOne?'加密失败，未保存，请检查浏览器支持。':'密码错误或档案损坏。请核对密码或重新导入原文件。';a.value=b.value='';a.focus()}
 finally{working=ok.disabled=cancel.disabled=false;ok.textContent=label}
 }
 passBox.showModal();a.focus()
 })
}
const bytes=new TextEncoder()
async function derive(p,salt){
 const base=await crypto.subtle.importKey('raw',bytes.encode(p),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
const random=n=>crypto.getRandomValues(new Uint8Array(n))
async function seal(d,p,key){
 const salt=random(16),iv=random(12)
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes.encode(key)},await derive(p,salt),bytes.encode(JSON.stringify(d)))
 return {version:1,salt,iv,ciphertext}
}
async function unseal(box,p,key){
 if(box.version!==1)throw Error()
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv,additionalData:bytes.encode(key)},await derive(p,box.salt),box.ciphertext)
 return JSON.parse(new TextDecoder().decode(data))
}
async function storeLocked(d,oldKey){
 if(!available)throw Error('加密需要支持 Web Crypto 的安全浏览器和 HTTPS。')
 const id=Array.from(random(12),b=>b.toString(16).padStart(2,'0')).join('')
 const key='locked:'+d.year+':'+id
 const box=await password(true,p=>seal(d,p,key))
 if(!box)return false
 await transaction('readwrite',s=>{
  const commit=()=>{s.add(box,key);if(oldKey){s.delete(oldKey);const r=s.get('current');r.onsuccess=()=>{if(r.result===oldKey)s.delete('current')}}}
  if(!oldKey)return commit()
  const req=s.get(oldKey)
  req.onsuccess=()=>{if(JSON.stringify(req.result)!==JSON.stringify(d))s.transaction.abort();else commit()}
 })
 return true
}
async function run(fn){
 if(busy||started||!allowed||privacy.open)return
 busy=true;entry.classList.add('busy');err.textContent=''
 try{await init;await fn()}
 catch(e){showError(e instanceof SyntaxError?'JSON 格式错误，请检查引号、逗号和代码围栏。':e.message||'操作失败，请重新尝试。')}
 finally{busy=false;entry.classList.remove('busy')}
}
async function listSaved(){
 const keys=await transaction('readonly',s=>s.getAllKeys())
 const reports=[]
 for(const key of keys){
 if(typeof key!=='string'||key==='current')continue
 if(key.startsWith('locked:'))reports.push({key,year:Number(key.split(':')[1]),name:'已加密 · '+key.slice(-5),locked:true})
 else try{const [year,name]=JSON.parse(key);reports.push({year,name,key})}catch{}
 }
 library.replaceChildren();entry.classList.toggle('hasSaved',!!reports.length)
 entry.querySelector('h2').textContent=reports.length?'我的本机档案':'开启你的年度档案'
 library.classList.remove('editing')
 el('manage').textContent='管理'
 el('manage').setAttribute('aria-expanded','false')
 el('once').checked=true;hint()
 if(reports.length){
 el('packOpen').textContent='制作 AI 分析包'
 el('opts').append(el('modes'),el('retention'),el('selectFile'))
 el('selectFile').textContent='选择报告 JSON　↑'
 el('imp').onclick=()=>{
  el('once').checked=true;hint();err.textContent=''
  el('opts').showModal();el('once').focus({preventScroll:true})
 }
 el('exitOpt').onclick=()=>el('opts').close()
 el('manage').onclick=()=>{
  const state=library.classList.toggle('editing')
  el('manage').textContent=state?'完成':'管理'
  el('manage').setAttribute('aria-expanded',String(state))
 }
 }else{
  el('trial').before(el('modes'),el('retention'),el('selectFile'))
  el('selectFile').textContent='②　导入报告 JSON　↑'
  el('packOpen').textContent='①　制作 AI 分析包　→'
 }
 for(const {year,name,key,locked} of reports.sort((a,b)=>b.year-a.year)){
 const line=document.createElement('div'),open=document.createElement('button'),remove=document.createElement('button')
 const label=year+' · '+name
 open.innerHTML='<strong></strong><span></span><em>打开档案　→</em><svg viewBox="0 0 100 72" fill="none" stroke="#e8edcf" stroke-width=".95"><path d="M74 -5Q55 10 51 35Q43 12 20 13Q35 20 33 31Q38 42 49 38Q25 28 11 51Q21 44 31 50Q43 53 50 39Q43 52 57 68Q54 58 61 50Q63 41 53 39Q69 49 90 34Q78 35 74 27Q68 25 53 36Q63 17 86 13Q66 11 53 32M51 38L68 18M51 38L35 23M51 38L29 42M51 38L56 54M51 38L73 35M51 38Q47 21 55 8M51 38L62 23"/><path d="M14 16v12m-6-6h12M83 47v14m-7-7h14"/></svg>'
 open.querySelector('strong').textContent=year
 open.querySelector('span').textContent=name
 open.title=label;open.setAttribute('aria-label','打开档案 '+label)
 open.onclick=()=>run(async()=>{
  let d=await readKey(key)
  if(!d){await listSaved();throw Error('档案已移除。')}
  if(locked){
   if(!available)throw Error('当前浏览器不支持解锁，请在原安全环境打开。')
   d=await password(false,p=>unseal(d,p,key))
  }
  if(d)start(d)
 })
 line.append(open)
 if(!locked){
  const convert=document.createElement('button')
  convert.textContent='加密';convert.className='convert';convert.disabled=!available
  convert.onclick=()=>run(async()=>{
   const d=await readKey(key);check(d)
   if(!confirm('加密成功后将替换这份未加密的本机档案。原始 JSON 不变，密码无法找回。继续吗？'))return
   if(await storeLocked(d,key)){await listSaved();showError('已将本机档案转为加密保存。')}
  })
  line.append(convert)
 }
 remove.textContent='删除';remove.className='remove'
 remove.onclick=()=>run(async()=>{
  if(!confirm('删除本机档案「'+label+'」？此操作无法撤销，不影响原始 JSON。'))return
  await transaction('readwrite',s=>{s.delete(key);const r=s.get('current');r.onsuccess=()=>{if(r.result===key)s.delete('current')}})
  await listSaved()
 })
 remove.setAttribute('aria-label','删除 '+label);line.append(remove);library.append(line)
 }
}
async function initStorage(){
 try{db=await openDB();await listSaved()
 if(!available)err.textContent='当前环境不支持密码加密。请使用 HTTPS 和支持 Web Crypto 的浏览器。'}
 catch{el('once').checked=true;el('secure').disabled=el('plain').disabled=true;hint();err.textContent='本机存储不可用，仍可仅本次阅读。'}
}
function start(d){
 check(d);form.reset();clearResult()
 const visible=readingCopy(d)
 records.textContent=JSON.stringify(visible)
 started=true;document.body.classList.add('ready')
 library.replaceChildren();entry.remove();document.getElementById('stage').scrollTop=0
 openArchive();records.textContent='';document.activeElement?.blur()
}
el('reset').onclick=()=>{
 document.body.style.visibility='hidden';location.reload()
}
window.addEventListener('pageshow',e=>{if(e.persisted&&started)document.body.style.visibility=''})
window.addEventListener('pagehide',()=>{if(started)document.body.style.visibility='hidden'})
el('trial').onclick=()=>run(()=>start(demo))
function loadFile(f){
 if(!f)return
 const choice=mode();if(el('opts').open)el('opts').close()
 return run(async()=>{
  if(f.size>5242880||!f.name.toLowerCase().endsWith('.json'))throw Error('请选择不超过 5 MB 的报告 JSON。')
  const d=JSON.parse((await f.text()).replace(/^\uFEFF/,''));check(d)
  const key=keyFor(d)
  if(choice==='plain'){
   if(await readKey(key)&&!confirm('已保存同名同年明文报告，确认替换吗？'))return
   await transaction('readwrite',s=>s.put(d,key))
  }else if(choice==='secure'){
   const old=await readKey(key)
   if(old&&JSON.stringify(old)!==JSON.stringify(d))throw Error('已有同名同年但内容不同的明文档案。请先用列表中的「加密」保护旧版，再导入新版。')
   if(old&&!confirm('同名同年已有未加密档案。继续将用本次新档案加密后替换旧明文，取消则不做更改。'))return
   if(!await storeLocked(d,old?key:null))return
  }
  start(d)
 })
}

})()
