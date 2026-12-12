import {Chess} from './chess.js'
import {search,cancel} from './engine.js'
import {analyze,project} from './analyzer.js'
import {inspectHardware} from './hardware.js'
import {ResourceScheduler} from './resource-scheduler.js'
import {conciseProjection, narrativeContext, projectionFitsLore, projectionPrompt} from './narrative.js'
import {characterLore, mittensOutcome, proceduralEnding, readLoreJournal, rememberEnding} from './character-lore.js'
import {bindModelControls, neural} from './model-controls.js'
const scheduler = new ResourceScheduler()
let hardware
let summaryText = ''
let resumeSearch = false
const newGameId = () => globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random()
let gameId = newGameId()
let closing = null
function preemptProjection() {
 scheduler.cancelBackground()
 neural.cancel()
}
function showSpeech(text, source = '') {
 $('speech').textContent = $('mode').value === 'Silencioso' ? '' : text
 $('projection-source').textContent = $('speech').textContent ? source : ''
}
const $=id=>document.getElementById(id), ids=['side','mode','profile','ms','depth','hash','theme','provider','threads','intensity','frequency','length','difficulty','appearance']
let elapsed={w:0,b:0},tick=Date.now()
let game=new Chess(), rows=[], end='', selected='', busy=false, epoch=0, side='w', pending=null
$('character-story').textContent=characterLore.history
const glyph={p:'♟',r:'♜',n:'♞',b:'♝',q:'♛',k:'♚'}
function save(){try{localStorage.setItem('nexus1',JSON.stringify({pgn:game.pgn(),elapsed,end,side,rows,pending,gameId,closing,settings:Object.fromEntries(ids.map(id=>[id,$(id).value]))}))}catch{$('speech').textContent='Almacenamiento local lleno.'}}
try{const s=JSON.parse(localStorage.nexus1);game.loadPgn(s.pgn);elapsed=s.elapsed||elapsed;({rows,end,side,pending}=s);gameId=s.gameId||gameId;closing=s.closing||null;for(const id of ids)if(s.settings?.[id]!==undefined)$(id).value=s.settings[id]}catch{}
function terminal(){return end||(game.isCheckmate()?'Jaque mate':game.isStalemate()?'Ahogado':game.isDraw()?'Tablas':'')}
function paint(){
 const squares=game.board().flatMap((rank,i)=>rank.map((piece,j)=>({piece,s:String.fromCharCode(97+j)+(8-i),dark:(i+j)%2})))
 document.documentElement.dataset.appearance=$('appearance').value
 const last=game.history({verbose:true}).at(-1)
 const targets=selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[]
 $('board').replaceChildren(...(side==='b'?squares.reverse():squares).map(({piece,s,dark})=>{
 const b=document.createElement('button');b.className=['sq',dark?'dark':'',selected===s?'selected':'',last&&(last.from===s||last.to===s)?'last':'',targets.includes(s)?'target':'',piece?.color==='w'?'white':''].join(' ')
 b.textContent=piece?glyph[piece.type]:'';b.setAttribute('aria-label',s);b.dataset.square=s
 if(s[0]===(side==='w'?'a':'h')||s[1]===(side==='w'?'1':'8')){const coord=document.createElement('small');coord.textContent=s;b.append(coord)}
 b.onclick=()=>click(s);b.draggable=piece?.color===side;b.ondragstart=e=>e.dataTransfer.setData('text/plain',s);b.ondragover=e=>e.preventDefault();b.ondrop=e=>{e.preventDefault();move(e.dataTransfer.getData('text/plain'),s)}
 return b}))
 $('status').textContent=terminal()||(busy?'Mittens está pensando…':game.isCheck()?'Tu rey está en jaque':'Tu turno')
 $('cat').classList.toggle('thinking',busy)
 $('history').textContent=game.history().map((m,i)=>(i%2?'':Math.floor(i/2+1)+'. ')+m).join(' ')||'Sin movimientos'
 const captured=game.history({verbose:true}).filter(m=>m.captured).map(m=>glyph[m.captured]).join(' ')
 $('taken').textContent=captured?'Capturas · '+captured:''
 const r=rows.at(-1);
 const mood=busy?'thinking':terminal()?(game.isCheckmate()?(game.turn()===side?'victory':'defeat'):'sad'):({BRILLIANT:'brilliant',BLUNDER:'surprise',MISTAKE:'confused',GREAT:'smile',MISSED_OPPORTUNITY:'sad'}[r?.category]||($('mode').value==='Proyectada atómica'?'atomic':'neutral'))
 $('cat').dataset.mood=mood
 $('review').textContent=rows.map(r=>r.move+' · '+r.category).join(' / ')
 $('score').textContent=r?'Evaluación tras '+r.move+' · '+(r.current/100).toFixed(2):''
 const colors={'Sakura':['#f1cfdb','#ac7a94'],'Midnight':['#acbbcf','#505a7c'],'Oscuro':['#989598','#59545a'],'Clásico':['#e6d5af','#9a805e'],'Broken Gambit':['#d8c7b7','#91717c']}[$('theme').value]
 if(colors){document.body.style.setProperty('--a',colors[0]);document.body.style.setProperty('--b',colors[1])}
}
function click(s){if(busy||terminal()||game.turn()!==side)return
 if(game.get(s)?.color===side){selected=selected===s?'':s;paint()}else if(selected)move(selected,s)}
function move(from,to){if(busy||terminal()||game.turn()!==side)return
 const choices=game.moves({square:from,verbose:true}).filter(m=>m.to===to)
 if(!choices.length)return
 if(choices[0].promotion){
  const dialog=$('promotion')
  const token=epoch
  dialog.returnValue=''
  dialog.addEventListener('close',()=>{
   if(token===epoch&&choices.some(m=>m.promotion===dialog.returnValue)){
    commitMove(from,to,dialog.returnValue)
   }
  },{once:true})
  dialog.showModal()
  return
 }
 commitMove(from,to)
}
function commitMove(from,to,promotion){
 preemptProjection()
 const previous=position(),legal=game.moves().length,m=game.move({from,to,promotion})
 pending={previous,legal,move:m};selected='';save();run()}
function position(){const hist=game.history({verbose:true});return 'fen '+(hist[0]?.before||game.fen())+(hist.length?' moves '+hist.map(m=>m.lan).join(' '):'')}
const number=(id,min,max)=>Math.min(max,Math.max(min,Math.floor(Number($(id).value)||min)))
async function run(){
 const token=++epoch;preemptProjection();cancel();busy=Boolean(pending||!terminal()&&game.turn()!==side);$('retry').hidden=true;paint()
 if(!busy){if(terminal())finishProjection(token,false);else if($('mode').value==='Silencioso')showSpeech('');return}
 const automatic=$('profile').value==='Automático'
 const full=$('profile').value==='Mittens Killer'
 const opts={ms:automatic?(hardware?.wasm.simd?650:450):number('ms',100,30000),
 depth:automatic?20:number('depth',1,99),
 hash:automatic?(hardware?.logicalCores>=8?24:12):number('hash',1,128),
 threads:number('threads',1,Math.min(16,navigator.hardwareConcurrency||1)),
 full,skill:full?20:number('difficulty',0,20)}
 let projection

 try{
 let after
 if(pending){
 const before=await search(pending.previous,{...opts,skill:20});if(token!==epoch)return
 const critical=before.pv[2]&&before.pv[1]&&
  (before.pv[1].type==='mate'||Math.abs(before.pv[1].value-before.pv[2].value)>=120)
 const responseOptions={...opts,ms:automatic&&critical?1000:opts.ms}
 after=terminal()?null:await search(position(),{...responseOptions,skill:20});if(token!==epoch)return
 const r=analyze(pending.move,before,after,pending.legal,game)
 Object.assign(r,{fen:pending.move.before,ply:game.history().length,uci:pending.move.lan,
  color:pending.move.color,reply:after?.best})
 rows.push(r);pending=null
 projection={row:r,fen:game.fen()}
 if(opts.skill<20)after=null
 save()
 }
 if(!terminal()&&game.turn()!==side){after??=await search(position(),opts);if(token!==epoch)return
 const m=game.moves({verbose:true}).find(x=>x.lan===after.best);if(!m)throw Error('Respuesta UCI ilegal')
 game.move(m)
 if(projection)Object.assign(projection.row,{actualReplySan:m.san,actualReplyUci:m.lan})
 save()}
 }catch(e){if(token===epoch){showSpeech(e.message+'. Puedes elegir Móvil y reintentar.');$('retry').hidden=false}}
 finally{if(token===epoch){busy=false;paint()}}
 if(token!==epoch)return
 if(terminal())finishProjection(token)
 else if(projection&&$('retry').hidden)comment(projection,token)
}
function comment({row,fen}, token){
 const mode=$('mode').value
 if(mode==='Silencioso'||rows.length%Number($('frequency').value))return
 const intensity=Number($('intensity').value), length=$('length').value
 const context=narrativeContext(rows,row,fen,game.history().slice(0,row.ply),side)
 showSpeech(project(row,mode,rows.length,intensity,context),'Procedural')
 neuralComment(context,token,{mode,intensity,length,journal:readLoreJournal(localStorage),gameId})
 if($('provider').value==='Proveedor configurado'&&$('speech').textContent){
  scheduler.background(async signal=>{
   const timeout=setTimeout(()=>{if(!signal.aborted&&epoch===token)scheduler.cancelBackground()},9000)
   try {
    const response=await fetch('./api/projection',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({evento:row,modo:mode,reciente:context.recentSan.slice(-3)}),signal})
    if(!response.ok)return
    const {phrase}=await response.json()
    if(!signal.aborted&&epoch===token&&typeof phrase==='string'&&projectionFitsLore(phrase,context)){
     showSpeech(phrase.slice(0,280),'Proveedor configurado')
    }
   } finally {clearTimeout(timeout)}
  }).catch(()=>{})
 }

}
function finalContext(){
 const result=game.isCheckmate()?(game.turn()==='w'?'0-1':'1-0'):
  game.isDraw()?'1/2-1/2':game.getHeaders().Result
 const history=game.history({verbose:true})
 const last=history.at(-1)
 const context=narrativeContext(rows,rows.at(-1),game.fen(),history.map(move=>move.san),side)
 return {...context,outcome:mittensOutcome(result,side),result:terminal(),lastMove:last?
  {san:last.san,uci:last.lan,side:last.color}:null}
}
function finishProjection(token, fresh=true){
 if(end?.startsWith('Partida importada'))return
 const context=finalContext()
 if(!context.outcome)return
 if(fresh)rememberEnding(localStorage,gameId,context.outcome)
 if(closing?.outcome!==context.outcome||!closing.text){
  closing={outcome:context.outcome,text:proceduralEnding(context.outcome),source:'Procedural · Cierre de Mittens'}
  save()
 }
 showSpeech(closing.text,closing.source)
 if(fresh&&$('mode').value!=='Silencioso'){
  neuralComment(context,token,{
   mode:$('mode').value,intensity:Number($('intensity').value),length:$('length').value,
   journal:readLoreJournal(localStorage),gameId
  },true)
 }
}
function neuralComment(context,token,settings,final=false){
 if($('provider').value!=='Modelo local'||!neural.ready||!neural.projectionEligible)return
 scheduler.background(async signal=>{
  const messages=projectionPrompt(context,settings)
  const output=await neural.generate(messages,settings.length==='Breve'?32:44,{interactive:true})
  const phrase=conciseProjection(output,messages)
  if(signal.aborted||epoch!==token)return
  if(projectionFitsLore(phrase,context,{compact:true})){
   const text=phrase.trim().slice(0,420)
   const source='Modelo local · '+Math.round(neural.metrics().lastMs)+' ms'
   if(final){closing={outcome:context.outcome,text,source};save()}
   showSpeech(text,source)
  }else{
   $('model-status').textContent='La respuesta neuronal no pasó la revisión automática. Se conservó la proyectada procedural.'
  }
 }).catch(error=>{
  if(epoch===token&&error.name!=='AbortError')$('model-status').textContent=error.message+'. Se mostró la proyectada procedural.'
 }).finally(()=>{if(epoch===token&&$('viewer').open)showReview()})
}

function reset(g){
 summaryText='';closing=null;gameId=newGameId();scheduler.newGame();elapsed={w:0,b:0};tick=Date.now();epoch++
 preemptProjection();cancel();game=g;pending=null;rows=[];selected='';side=$('side').value
 const result=g.getHeaders().Result
 end=['1-0','0-1','1/2-1/2'].includes(result)?'Partida importada · '+result:
  g.isGameOver()?'Partida importada · '+(g.isCheckmate()?'Jaque mate':'Tablas'):''
 showSpeech('Otra posición. Otra posibilidad.');save();run()
}
$('fresh').onclick=()=>reset(new Chess());$('retry').onclick=run
for(const [id,msg] of [['resign','Rendición'],['draw','Tablas acordadas']])$(id).onclick=()=>{if(terminal())return;epoch++;preemptProjection();cancel();pending=null;busy=false;end=msg;game.setHeader('Result',id==='draw'?'1/2-1/2':side==='w'?'0-1':'1-0');save();paint();finishProjection(epoch)}
$('fen').onclick=()=>$('notation').value=game.fen();$('pgn').onclick=()=>$('notation').value=game.pgn()
$('load').onclick=()=>{try{const g=new Chess(),s=$('notation').value.trim();if(!s)throw Error();if(s.split(' ')[0].split('/').length===8)g.load(s);else g.loadPgn(s);reset(g)}catch{$('speech').textContent='La notación no es válida.'}}
ids.forEach(id=>$(id).onchange=()=>{
 if(['mode','provider','intensity','frequency','length'].includes(id))preemptProjection()
 if($('mode').value==='Silencioso')showSpeech('')
 else if(id==='mode'&&terminal())finishProjection(epoch,false)
 if(id==='profile'&&$('profile').value==='Mittens Killer'){
  $('ms').value=4000
  $('depth').value=32
  $('hash').value=hardware?.logicalCores>=6?64:32
  $('threads').value=hardware?.isolated&&hardware.sharedArrayBuffer?Math.min(4,hardware.logicalCores||1):1
 }
 save();paint()
})
document.addEventListener('visibilitychange',()=>{
 tick=Date.now()
 if(document.hidden){
  if(busy){resumeSearch=true;epoch++;cancel()}
  preemptProjection();save()
 }else if(resumeSearch){
  resumeSearch=false
  run()
 }
})
bindModelControls(()=>!busy).catch(error=>{$('model-status').textContent=error.message})
let touch
$('board').addEventListener('touchstart',e=>{touch=e.target.closest('.sq')?.dataset.square},{passive:true})
$('board').addEventListener('touchend',e=>{const t=e.changedTouches[0],to=document.elementFromPoint(t.clientX,t.clientY)?.closest('.sq')?.dataset.square;if(touch&&to&&touch!==to){e.preventDefault();move(touch,to)}},{passive:false})
run()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
inspectHardware().then(h=>{
 hardware=h
 const gpu=h.webgpu.device?'WebGPU: dispositivo creado':h.webgpu.adapter?'WebGPU: adaptador disponible':'WebGPU: no disponible'
 $('hardware-status').textContent=`Tier ${h.tier} · ${h.profile} · ${gpu}`
 $('hardware-details').textContent=JSON.stringify({wasm:h.wasm,sharedArrayBuffer:h.sharedArrayBuffer,crossOriginIsolated:h.isolated,logicalCores:h.logicalCores,microbenchmark:h.microbenchmark,storage:h.storage,webgpu:h.webgpu,notes:h.notes},null,2)
}).catch(()=>{$('hardware-status').textContent='Detección no disponible; juego en perfil universal.'})
let branchStep=0,variationIndex=0
function variations(row){return row?.variants?.length?row.variants:row?.line?.length?[{line:row.line}]:[]}
function showReview(){
 const hist=game.history({verbose:true}),i=Number($('ply').value),m=hist[i-1]
 const pos=new Chess(m?.after||hist[0]?.before||game.fen())
 const row=m&&rows.find(r=>r.ply===i||r.ply==null&&r.fen===m.before)
 const choices=variations(row)
 const branch=choices[variationIndex]
 if(branchStep&&branch){pos.load(m.before);for(const lan of branch.line.slice(0,branchStep))pos.move(lan)}
 $('variant-choice').replaceChildren(...choices.map((variant,index)=>{
  const first=new Chess(m.before).move(variant.line[0]).san
  const score=variant.type==='mate'?' · mate '+variant.value:variant.type==='cp'?' · '+variant.value+' cp':''
  return new Option(first+score,index)
 }))
 $('variant-choice').value=String(variationIndex)
 $('variant-choice').disabled=choices.length<2
 const result=rows.length?Math.round(rows.reduce((n,r)=>n+100*Math.exp(-r.loss/150),0)/rows.length):null
 $('caption').textContent=(m?.san||'Inicio')+(row?' · '+row.category:'')+(branchStep?' · Variante '+branchStep:'')
 $('summary').textContent=result===null?'Sin análisis del jugador':'Precisión estimada '+result+'%. Mayor pérdida: '+rows.reduce((a,b)=>a.loss>=b.loss?a:b).move+'.'
 const final=terminal()
 const decisive=rows.reduce((a,b)=>!a||a.loss<b.loss?b:a,null)
 $('strategic-summary').textContent=final&&decisive?
  final+' · '+rows.filter(row=>row.loss>=100).length+' jugadas con pérdida de 100 cp o más. Mayor pérdida: '+decisive.move+'.':''
 $('narrative-summary').textContent=summaryText
 $('summarize').disabled=!final||!rows.length||!neural.ready||!neural.projectionEligible||neural.generating||$('mode').value==='Silencioso'
 $('alternatives').textContent=row?'Mejor alternativa (UCI) '+(row.best||'—')+' · Pérdida '+row.loss+' cp':''
 const chart=$('evaluation-chart'),ctx=chart.getContext('2d')
 ctx.clearRect(0,0,chart.width,chart.height)
 ctx.strokeStyle='#938798';ctx.beginPath();ctx.moveTo(0,chart.height/2);ctx.lineTo(chart.width,chart.height/2);ctx.stroke()
 ctx.strokeStyle='#ce7797';ctx.beginPath()
 rows.forEach((row,index)=>{
  const x=5+index/Math.max(1,rows.length-1)*(chart.width-10)
  const y=chart.height/2*(1-Math.tanh(((row.color||side)==='b'?-row.current:row.current)/400))
  if(index)ctx.lineTo(x,y);else ctx.moveTo(x,y)
 })
 ctx.stroke()
 $('variation').disabled=!branch?.line.length
 $('diagram').replaceChildren(...pos.board().flatMap((rank,i)=>rank.map((p,j)=>{const el=document.createElement('span');el.className='sq '+((i+j)%2?'dark ':'')+(p?.color==='w'?'white':'');el.textContent=p?glyph[p.type]:'';return el})))
}
$('inspect').onclick=()=>{$('ply').max=game.history().length;$('ply').value=$('ply').max;branchStep=variationIndex=0;showReview();$('viewer').showModal()}
$('summarize').onclick=()=>{
 const final=terminal()
 if(!final||!rows.length||!neural.ready||!neural.projectionEligible||neural.generating||$('mode').value==='Silencioso')return
 const token=epoch
 const context=finalContext()
 const messages=projectionPrompt(context,{mode:$('mode').value,intensity:2,length:'Media',
  journal:readLoreJournal(localStorage),gameId,summary:true})
 $('summarize').disabled=true
 $('narrative-summary').textContent='Generando resumen…'
 scheduler.background(async signal=>{
  const result=conciseProjection(await neural.generate(messages,44,{interactive:true}),messages)
  if(token===epoch&&!signal.aborted&&$('mode').value!=='Silencioso')summaryText=projectionFitsLore(result,context,{compact:true})?result.trim().slice(0,600):'La respuesta neuronal no pasó la revisión automática.'
 }).catch(error=>{
  if(token===epoch&&error.name!=='AbortError')summaryText=error.message
 }).finally(()=>{if(token===epoch)showReview()})
}
$('closeReview').onclick=()=>$('viewer').close()
$('ply').oninput=()=>{branchStep=variationIndex=0;showReview()}
$('variant-choice').onchange=()=>{
 variationIndex=Number($('variant-choice').value);branchStep=0;showReview()
}
$('variation').onclick=()=>{const i=Number($('ply').value),m=game.history({verbose:true})[i-1],row=rows.find(r=>r.ply===i||r.ply==null&&r.fen===m.before);branchStep=(branchStep+1)%(variations(row)[variationIndex].line.length+1);showReview()}

setInterval(()=>{const now=Date.now();if(!terminal()&&!document.hidden)elapsed[game.turn()]+=Math.min(1500,now-tick);tick=now;const fmt=t=>new Date(t).toISOString().slice(11,19);$('clocks').textContent='Blancas '+fmt(elapsed.w)+' · Negras '+fmt(elapsed.b)},500)

const archiveKey='nexus-v3-archive'
function archiveEntries(){
 try{return JSON.parse(localStorage.getItem(archiveKey))||[]}catch{return []}
}
function refreshArchive(){
 $('archive').replaceChildren(new Option('Seleccionar partida',''),...archiveEntries()
  .map(entry=>new Option(entry.label,entry.id)))
}
$('archive-save').onclick=()=>{
 try {
  const pgn=game.pgn(),entries=archiveEntries()
  const match=entries.find(entry=>entry.pgn===pgn)
  if(!match)entries.unshift({id:crypto.randomUUID(),label:new Date().toLocaleString()+' · '+game.history().length+' medias jugadas',
   pgn,side,end,elapsed,rows,pending,gameId,closing})
  localStorage.setItem(archiveKey,JSON.stringify(entries))
  refreshArchive();$('archive-status').textContent='Partida guardada.'
 }catch{$('archive-status').textContent='No se pudo guardar la partida.'}
}
$('archive-open').onclick=()=>{
 const entry=archiveEntries().find(entry=>entry.id===$('archive').value)
 if(!entry)return
 const restored=new Chess()
 try{restored.loadPgn(entry.pgn)}catch{$('archive-status').textContent='PGN archivado inválido.';return}
 epoch++;preemptProjection();cancel()
 summaryText='';closing=entry.closing||null;gameId=entry.gameId||newGameId();game=restored;({side,end,elapsed,rows,pending}=entry);selected='';tick=Date.now()
 $('side').value=side;save();run()
}
refreshArchive()
