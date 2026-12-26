import {avg,clamp,nearest,sideOf,measure,restore,validRep,note} from './engine.js'
import {detect,metrics} from './squat.js'
import {timings,seekVideo,analyze,identity} from './media.js'
import {icon,fmt,demoFrame,render,chart} from './draw.js'
const $=id=>document.getElementById(id),put=(id,txt)=>$(id).textContent=txt,html=(id,txt)=>$(id).innerHTML=txt
const click=(id,fn)=>$(id).onclick=fn,on=(id,state)=>$(id).classList.toggle('on',state)
const secs=x=>fmt(x,2,'초'),num=x=>fmt(x,2,''),px=x=>fmt(x,0,'px')
const phases=['준비','하강','최저점','상승','기립'],keys=['a','b','c','d','e']
const explain='무릎은 고관절–무릎–발목, 고관절은 어깨–고관절–무릎, 발목은 무릎–발목–발끝의 화면상 내각입니다. 몸통은 어깨와 고관절을 잇는 선이 수직선과 이루는 각도입니다. 가동범위는 반복 중 무릎 최대 내각과 최소 내각의 차입니다. 픽셀 위치는 위에서 아래로 커집니다. MediaPipe 가시성 0.6 미만 또는 MoveNet 신뢰도 0.35 미만은 계산에서 제외합니다. 스페이스로 재생·정지, 좌우 방향키로 한 프레임씩 이동합니다.'
put('explain',explain);put('warning',note)
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
let timer
function toast(s){clearTimeout(timer);put('toast',s);$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4500)}
const modal=$('modal')
function open(title,body,dual=false){pause();modal.classList.toggle('dual',dual);put('modalTitle',title);html('body',body);modal.showModal()}
click('close',()=>modal.close())
modal.onclose=()=>{html('body','');if(!$('work').hidden)draw()}
function help(){open('측면 스쿼트 촬영 가이드','<h3>휴대폰을 고정하세요.</h3><p>허리 높이에서 몸의 옆면을 수평으로 촬영하세요. 거울에 다른 사람이 비치거나 원판이 몸통을 가리는 구도를 피하세요.</p><h3>한 세트를 담으세요.</h3><p>머리와 발끝 주변에 여백을 두고, 곧게 선 자세를 앞뒤로 2초씩 남기세요. 첫 테스트는 15~30초, 4~6회가 좋습니다.</p><h3>영상 선택</h3><p>기기에서 재생할 수 있는 MP4(H.264)를 권장합니다. 최대 180초 구간을 초당 약 8~12번 분석합니다.</p><button class="cta wide" id="choose">영상 선택</button>');click('choose',choose)}
click('guide',help)
click('settings',()=>{open('설정 및 도움말','<h3>프레임 간격 설정</h3><p>표시 시간표가 없는 영상에서만 근사 탐색에 사용합니다.</p><label>추정 FPS <input type="number" min="1" max="240" id="fps" value="'+fps+'"></label><p>'+explain+'</p><p>'+note+'</p><small>FORM LAB v0.4 · 로그인 없이 기기에서 처리됩니다. Google Drive 연동은 포함되지 않았습니다.</small>');$('fps').onchange=e=>{fps=clamp(+e.target.value||25,1,240);e.target.value=fps;if(state)updateAccuracy()}})
let state=null,v=null,pts=null,url='',time=0,playing=false,loop=false,segment=null,mode='',anchor=null,zoom=false,overlay=true,inverse,selected=0,history=[],rows=[],stats=[],issues=[],fps=25,tickId=0,last=0,preview=null,busy=false
const current=()=>state?.frames.length?state.frames[nearest(state.frames,time)]:null
function view(name){
 pause();$('home').hidden=name!=='home';$('work').hidden=name!=='work'
 for(const n of ['home','work'])$(n+'Nav').classList.toggle('active',name===n)
 $('resume').hidden=!state;window.scrollTo(0,0);if(name==='work')refresh()
}
click('homeNav',()=>view('home'));click('brand',()=>view('home'))
click('back',()=>view('work'));click('workNav',()=>state?view('work'):choose())
function choose(){modal.close();$('file').click()}
click('upload',choose);click('change',choose)
$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
$('drop').ondragover=e=>e.preventDefault()
$('drop').ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0])}
function reset(data,video,table,src){
 pause()
 if(url)URL.revokeObjectURL(url)
 state=data;v=video;pts=table;url=src;time=0;selected=0;history=[];zoom=loop=false;overlay=true;anchor=segment=null;mode='';preview=null
 $('tools').open=false;$('metric').value='knee';$('side').value=state.side
 $('scrub').max=state.id.duration;put('filename',state.name)
 $('setup').hidden=!v;$('lo').value=state.lo;$('hi').value=state.hi
 put('anchorText','여러 명이면 시작 장면에서 운동자의 몸통을 눌러 주세요.')
 if(v){v.onseeked=()=>{if(!busy)draw()};v.onended=()=>{if(!loop){time=v.duration;pause();draw()}}}
 updateAccuracy();view('work')
}
function updateAccuracy(){put('accuracy',pts?'영상 표시 시각 사용':'근사 탐색 · '+fps+'fps')}
function replaceOK(){return !state?.frames.length||confirm('현재 분석을 교체합니다. 저장하지 않은 작업은 사라집니다. 계속할까요?')}
async function load(file){
 if(!file||busy||!replaceOK())return
 busy=true;pause()
 const video=document.createElement('video'),src=URL.createObjectURL(file)
 video.muted=true;video.playsInline=true;video.preload='auto'
 try{
  await new Promise((ok,no)=>{
   const timeout=setTimeout(no,18000)
   video.onloadeddata=()=>{clearTimeout(timeout);ok()};video.onerror=()=>{clearTimeout(timeout);no()};video.src=src;video.load()
  })
  if(!isFinite(video.duration)||video.duration<.1||!video.videoWidth)throw Error()
  const table=await timings(file,video.duration).catch(()=>null)
  const id=await identity(file,video)
  reset({name:file.name,id,lo:0,hi:Math.min(180,id.duration),frames:[],reps:[],side:0},video,table,src)
 }catch{URL.revokeObjectURL(src);toast('영상을 열지 못했습니다. 길이와 용량을 줄이거나 H.264 MP4로 변환해 다시 시도하세요.')}
 finally{busy=false}
}
click('demo',()=>{
 if(!replaceOK())return
 const frames=Array.from({length:175},(_,i)=>demoFrame(i/12))
 reset({id:{duration:14.5,width:960,height:540,size:0,digest:'synthetic-04'},name:'예시 체험 · 모의 관절 데이터',lo:0,hi:14.5,side:1,frames,reps:detect(frames.map(f=>measure(f,1))).reps},null,null,'')
 jump(state.reps[0].c)
})
function pause(){
 playing=false;v?.pause();cancelAnimationFrame(tickId);html('play',icon('play'));$('play').ariaLabel='재생'
}
function jump(t,keep=false){
 pause();mode='';if(!keep)segment=null
 time=clamp(t,0,state.id.duration)
 if(v)v.currentTime=Math.min(time,v.duration-.0001)
 draw()
}
async function play(){
 if(playing)return pause()
 mode=''
 let a,b
 try{[a,b]=segment||(loop&&v?bounds():[0,state.id.duration])}catch(e){return toast(e.message)}
 if(time>=b-.001||time<a)jump(a,true)
 playing=true;html('play',icon('pause'));$('play').ariaLabel='일시정지'
 if(v){
  try{v.playbackRate=+$('rate').value;await v.play()}catch{if(playing)toast('재생 속도를 변경하거나 MP4로 변환해 주세요.');return pause()}
 }
 last=performance.now()
 function tick(now){
  if(!playing)return
  time=v?v.currentTime:time+(now-last)*.001*+$('rate').value;last=now
  if(time>=b-.0001||v?.ended){
   if(loop){time=a;if(v){v.currentTime=a;v.play().catch(pause)}}
   else{jump(b,true);return}
  }
  draw();tickId=requestAnimationFrame(tick)
 }
 if(playing)tickId=requestAnimationFrame(tick)
}
click('play',play);$('rate').onchange=()=>{if(playing){pause();play()}}
function step(n){
 if(pts){
  const i=nearest(pts,time,x=>x)
  jump(pts[clamp(i+n,0,pts.length-1)]+.00001)
 }else jump(time+n/(v?fps:12))
}
click('prev',()=>step(-1));click('next',()=>step(1))
$('scrub').oninput=e=>jump(+e.target.value)
click('loop',()=>{pause();loop=!loop;if(!loop)segment=null;draw()})
click('zoom',()=>{zoom=!zoom;draw()});click('overlay',()=>{overlay=!overlay;draw()})
click('full',async()=>{
 const player=$('player')
 if(document.fullscreenElement)return document.exitFullscreen()
 if(player.classList.contains('expanded'))return player.classList.remove('expanded')
 try{await player.requestFullscreen()}catch{player.classList.add('expanded')}
})
document.addEventListener('keydown',e=>{
 if(!state||busy||$('work').hidden||modal.open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return
 if(e.key==='Escape')$('player').classList.remove('expanded')
 if(['ArrowLeft','ArrowRight',' '].includes(e.key)){
  if(e.key===' '&&e.target.matches('button:focus-visible'))return
  e.preventDefault();e.key===' '?play():step(e.key==='ArrowLeft'?-1:1)
 }
})
function options(){return {side:state.side,zoom,overlay,lines:$('lines').checked,trace:$('trace').checked,joint:+$('joint').value,center:$('center').checked,anchor:mode==='target'||time===+$('lo').value?anchor:null}}
function draw(){
 if(!state||$('work').hidden)return
 const f=preview||current(),near=f&&Math.abs(f.t-time)<.135?f:null
 inverse=render($('view'),v,near,state.frames,options())
 const m=near?measure(near,state.side):{}
 html('angles',['무릎','고관절','발목','몸통 기울기'].map((k,i)=>'<div><small>'+k+'</small><b>'+fmt([m.knee,m.hip,m.ankle,m.trunk][i])+'</b></div>').join(''))
 $('scrub').value=time;put('clock',num(time)+' / '+num(state.id.duration)+'s')
 on('zoom',zoom);on('loop',loop);on('target',mode==='target');on('editPoint',mode==='point');put('overlay',overlay?'원본':'분석')
 const i=state.reps.findIndex(r=>time>=r.a&&time<=r.e),r=state.reps[i]
 const stage=!r?'':(i+1)+'회 · '+(Math.abs(time-r.a)<.03?'준비':Math.abs(time-r.e)<.03?'기립':time<r.b?'하강':time<=r.d?'최저점':'상승')
 put('phase',mode==='point'?'보정 위치를 누르세요':mode==='target'?'몸통을 누르세요':stage||(!v?'예시 체험':''))
 if(rows.length&&!busy)chart($('plot'),rows,$('metric').value,time,state.lo,state.hi,state.reps)
}
new ResizeObserver(()=>draw()).observe($('view'))
$('metric').onchange=draw
$('plot').onclick=e=>{const x=clamp((e.offsetX-42)/($('plot').clientWidth-58),0,1);jump(state.lo+x*(state.hi-state.lo))}
function bounds(){
 const lo=+$('lo').value,hi=+$('hi').value
 if(lo<0||hi>state.id.duration+.00001||hi-lo<.5||hi-lo>180.001||!$('hi').value||!$('lo').value)throw Error('영상 안에서 0.5~180초 길이의 구간을 지정하세요.')
 return [lo,Math.min(hi,state.id.duration)]
}
click('setLo',()=>{$('lo').value=time;anchor=null;segment=null});click('setHi',()=>{$('hi').value=time;segment=null})
$('lo').oninput=()=>{anchor=segment=null};$('hi').oninput=()=>segment=null
click('target',()=>{
 if(mode==='target'){mode='';draw();return}
 jump(+$('lo').value);mode='target';draw()
})
$('view').onclick=e=>{
 if(!inverse||busy)return
 if(!mode&&(!v||state.frames.length))return play()
 if(!mode&&Math.abs(time-Number($('lo').value))>.1){jump(+$('lo').value);mode='target';draw();return}
 const q=inverse(e.offsetX,e.offsetY)
 if(q.x<0||q.y<0||q.x>state.id.width||q.y>state.id.height)return toast('영상 안쪽을 눌러 주세요.')
 if(mode==='point')changePoint({...q,v:1,manual:true})
 else{anchor=q;put('anchorText','대상을 지정했습니다. 다른 사람을 따라가면 시작 위치와 대상을 다시 선택하세요.')}
 mode='';draw()
}
click('analyze',async()=>{
 let lo,hi
 try{[lo,hi]=bounds()}catch(e){return toast(e.message)}
 if(busy||!replaceOK())return
 pause();busy=true;mode='';overlay=true
 const ctl=new AbortController(),dialog=$('progress')
 dialog.showModal();put('status','관절 인식 모델을 불러오는 중…');$('bar').value=0
 const cancel=()=>ctl.abort()
 click('cancel',cancel);dialog.oncancel=e=>{e.preventDefault();cancel()}
 let msg='',end=lo
 try{
  const {frames,method}=await Promise.race([analyze(v,pts,lo,hi,anchor,(p,f,cpu)=>{
   $('bar').value=p;put('status',(cpu?'CPU 보조 분석 중 · ':'관절 추적 중 · ')+Math.round(p*100)+'%');time=f.t;preview=f;draw()
  },ctl.signal),new Promise((_,reject)=>ctl.signal.addEventListener('abort',()=>reject(ctl.signal.reason)))])
  const side=sideOf(frames)
  const reps=detect(frames.map(f=>measure(f,side))).reps
  Object.assign(state,{lo,hi,side,frames,reps,method});history=[];selected=0;segment=null;loop=false
  if(frames.at(-1).t<hi-.2)msg='운동자를 놓쳐 분석을 중단했습니다. 마지막 구간에서 대상을 다시 선택하세요.'
  else msg='분석 완료 · '+reps.length+'회 검출'
  end=reps[0]?.c??lo
 }catch(e){msg=ctl.signal.aborted?'분석을 취소했습니다. 이전 기록을 유지합니다.':e.message}
 finally{preview=null;busy=false;dialog.close();refresh();jump(end);toast(msg)}
})
function checkpoint(){
 history.push(JSON.stringify({frames:state.frames,reps:state.reps,side:state.side}))
 while(history.length>1&&(history.length>15||history.reduce((n,s)=>n+s.length,0)>16000000))history.shift()
}
click('undo',()=>{if(!history.length)return;pause();Object.assign(state,JSON.parse(history.pop()));segment=null;refresh()})
const joints={0:'코',7:'귀',11:'어깨',13:'팔꿈치',15:'손목',23:'고관절',25:'무릎',27:'발목',29:'뒤꿈치',31:'발끝',33:'바벨'}
for(const [k,name] of Object.entries(joints)){
 for(const s of [0,1]){
  if(s&&(+k===0||+k===33))continue
  $('joint').add(new Option((+k===0||+k===33?'':s?'오른쪽 ':'왼쪽 ')+name,+k+s))
 }
}
$('joint').value='26'
for(const id of ['trace','center','lines','joint'])$(id).onchange=draw
$('side').onchange=()=>{pause();checkpoint();state.side=+$('side').value;refresh()}
function changePoint(point){
 const f=current(),k=+$('joint').value
 if(!f||Math.abs(f.t-time)>.15)return toast('분석한 구간으로 이동하세요.')
 if(!point&&!f.p[k])return toast('이 시점에 표시한 점이 없습니다.')
 checkpoint();f.p[k]=point||{...f.p[k],v:0,manual:true};refresh()
}
click('editPoint',()=>{
 if(mode==='point'){mode='';return draw()}
 const f=current();if(!f||Math.abs(f.t-time)>.15)return toast('분석한 구간으로 이동하세요.')
 jump(f.t);mode='point';overlay=true;draw()
})
click('hidePoint',()=>{pause();mode='';changePoint(null)})
function review(i,repeat=false){
 selected=i;const r=state.reps[i]
 loop=repeat;segment=[r.a,r.e];jump(r.a,true);list();play();if($('player').getBoundingClientRect().bottom<160)$('player').scrollIntoView({block:'start'})
}
function list(){
 const {reps,id}=state
 selected=clamp(selected,0,Math.max(0,reps.length-1))
 html('bands',reps.map((r,i)=>'<button aria-label="'+(i+1)+'회 구간" style="left:'+100*r.a/id.duration+'%;width:'+100*(r.e-r.a)/id.duration+'%" class="'+(i===selected?'chosen':'')+'"></button>').join(''))
 Array.from($('bands').children).forEach((b,i)=>b.onclick=()=>review(i))
 html('reps',reps.length?'<div class="rep head"><span>반복</span><span>최소각</span><span>하강</span><span>상승</span><span>합계</span></div>'+stats.map((r,i)=>'<button class="rep '+(i===selected?'chosen':'')+'">'+[i+1+'회',fmt(r.min),num(r.down),num(r.up),num(r.total)].map(x=>'<span>'+x+'</span>').join('')+'</button>').join(''):'<p>'+(rows.length?'완료한 반복이 없습니다. 구간을 확인하고 직접 추가할 수 있습니다.':'분석을 시작하면 반복별 시간과 무릎 각도가 표시됩니다.')+'</p>')
 $('reps').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>review(i))
 const r=stats[selected]
 if(!r)return html('steps','')
 html('steps','<div class="stepRow">'+phases.map((name,i)=>'<button>'+name+'<small>'+num([r.a,(r.a+r.b)/2,r.c,r.d+(r.e-r.d)*.1,r.e][i])+'</small></button>').join('')+'</div><small>'+(selected+1)+'회 · 최저점 정지 '+secs(r.hold)+' · 가동범위 '+fmt(r.rom)+'<br>골반 하강 '+px(r.dy)+' · 평균 상승 속도 '+fmt(r.velocity,0,'px/s')+'</small><div class="row"><button id="modify">경계 수정</button><button id="split">분할</button><button id="merge">다음과 병합</button><button id="remove">삭제</button></div>')
 $('steps').querySelectorAll('.stepRow button').forEach((b,i)=>b.onclick=()=>{segment=[r.a,r.e];jump([r.a,(r.a+r.b)/2,r.c,r.d+(r.e-r.d)*.1,r.e][i],true);if($('player').getBoundingClientRect().bottom<160)$('player').scrollIntoView({block:'start'})})
 click('modify',()=>edit(selected))
 click('remove',()=>commit(selected,1,[]))
 $('merge').disabled=selected>=reps.length-1
 click('merge',()=>commit(selected,2,[span(r.a,reps[selected+1].e)]))
 click('split',()=>{
  if(time<=r.a+.15||time>=r.e-.15)return toast('선택한 반복 안에서 두 동작 사이로 이동한 후 분할하세요.')
  commit(selected,1,[span(r.a,time),span(time,r.e)])
 })
}
function span(a,e){
 const f=rows.filter(f=>f.t>a&&f.t<e&&f.knee!=null).sort((x,y)=>x.knee-y.knee)[0]
 const c=f?.t??(a+e)/2
 return {a,b:c,c,d:c,e}
}
function commit(i,n,parts){
 const reps=state.reps.slice();reps.splice(i,n,...parts)
 reps.sort((x,y)=>x.a-y.a)
 if(reps.some((r,j)=>!validRep(r,reps[j-1]?.e??state.lo,state.hi))||reps.length>400)return false
 pause();checkpoint();state.reps=reps;selected=parts.length?reps.indexOf(parts[0]):i;segment=null;loop=false;refresh();return true
}
function edit(i){
 const r=state.reps[i]||span(clamp(time,state.lo,Math.max(state.lo,state.hi-.5)),Math.min(state.hi,Math.max(state.lo,time)+2))
 open(i<0?'반복 추가':'반복 경계 수정','<p>영상의 초 단위 시각을 입력하세요. 정지 없이 방향을 바꾸면 가운데 세 시각을 같게 맞추세요.</p><div class="form">'+keys.map((k,j)=>'<label>'+['하강 시작','정지 시작','최저점','상승 시작','기립 완료'][j]+'<input type="number" id="r'+k+'" value="'+(Math.round(r[k]*1000)/1000)+'" step=".01"></label>').join('')+'</div><p class="fail" id="bad"></p><button class="cta wide" id="apply">적용</button>')
 click('apply',()=>{
  const item=Object.fromEntries(keys.map(k=>[k,Math.round(r[k]*1000)/1000===$('r'+k).valueAsNumber?r[k]:$('r'+k).valueAsNumber]))
  if(!commit(i<0?state.reps.length:i,i<0?0:1,[item]))return put('bad','분석 구간 안에서 겹치지 않게 시간 순서를 확인하세요.')
  modal.close();jump(item.c)
 })
}
click('add',()=>edit(-1))
click('recalc',()=>{
 if(!confirm('보정된 관절로 반복 경계를 새로 찾습니다. 직접 수정한 경계는 실행 취소로 복구할 수 있습니다.'))return
 pause();checkpoint();state.reps=detect(rows).reps;selected=0;segment=null;loop=false;refresh()
})
const delta=(n,d,u)=>(n>0?'+':'')+fmt(n,d,u)
function coaching(i,j){
 const a=stats[i],b=stats[j]
 if(!a&&rows.length&&rows.every(x=>x.knee==null))return '무릎 각도를 계산할 수 없습니다. 기준 방향을 바꾸거나 고관절·무릎·발목이 보이도록 촬영하세요.'
 if(!a)return '한 세트의 시작과 끝에 선 자세가 보이도록 촬영하세요.'
 if(!b||i===j)return '최저점에서 골반과 무릎 위치를 확인하세요. 두 번 이상 완료하면 변화를 비교합니다.'
 if(a.min==null||b.min==null)return '가려진 관절이 있어 각도 비교를 보류했습니다. 가림 구간을 먼저 확인하세요.'
 return (i+1)+'회와 '+(j+1)+'회의 무릎 최소 내각은 '+fmt(a.min)+', '+fmt(b.min)+'입니다. 골반 하강량 변화는 '+delta(b.dy-a.dy,0,'px')+', 상승 시간 변화는 '+delta(b.up-a.up,2,'초')+'입니다. 다음 세트에서는 두 최저점의 깊이가 의도한 범위에 들어오는지 확인하세요.'
}
function refresh(){
 const {frames,reps,side}=state
 rows=frames.map(f=>measure(f,side));stats=reps.map(r=>metrics(rows,r))
 const found=detect(rows);issues=found.issues
 $('side').value=side;$('tools').hidden=$('plotBox').hidden=$('compare').hidden=$('add').hidden=!rows.length
 $('compare').disabled=stats.length<2;$('undo').disabled=!history.length
 const avgKey=k=>avg(stats.map(v=>v[k]).filter(Number.isFinite))
 const valid=rows.filter(f=>f.knee!=null).length
 html('summary',rows.length?'<h3>세트 요약</h3><div class="stats">'+[['완료 반복',stats.length+'회'],['평균 소요 시간',secs(avgKey('total'))],['평균 가동범위',fmt(avgKey('rom'))],['무릎 인식률',fmt(100*valid/rows.length,0,'%')]].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div><p>'+(side?'오른쪽':'왼쪽')+' 기준 · 펴진 쪽 기준각 '+fmt(found.straight)+'<br>무릎 인식률은 유효한 표본 비율입니다.</p><small>'+(state.method==='MoveNet CPU'?'MoveNet CPU · 발목 각도 미지원':v?'MediaPipe':'모의 관절 데이터')+'</small>':'<h3>분석 준비</h3><p>곧게 선 자세에서 시작해 한 세트가 끝나는 지점까지 구간을 정하세요. 한 명만 보이면 바로 분석할 수 있습니다.</p>')
 list()
 html('issues',rows.length&&issues.length?'<details><summary class="fail">자동 검토 후보 '+issues.length+'개</summary>'+issues.map(q=>'<button>'+secs(q.t)+' · '+q.msg+'</button>').join('')+'</details>':'')
 $('issues').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>jump(issues[i].t))
 html('feedback','<h3 class="green">'+(stats.length>1?'첫 반복과 마지막 반복':'확인할 점')+'</h3><p>'+coaching(0,stats.length-1)+'</p>'+(stats.length?'<div class="row"><button id="first">1회 다시 보기</button>'+(stats.length>1?'<button id="final">'+stats.length+'회 다시 보기</button>':'')+'</div>':''))
 if(stats.length)click('first',()=>review(0,true))
 if(stats.length>1)click('final',()=>review(stats.length-1,true))
 draw()
}
function compare(){
 if(!state||stats.length<2)return open('영상 비교','<p>한 영상에서 완료한 반복이 두 번 이상이면 두 최저점을 나란히 비교할 수 있습니다.</p><button class="cta wide" id="go">운동 분석 열기</button>'),click('go',()=>{modal.close();state?view('work'):choose()})
 open('최저점 비교',[0,1].map(n=>'<div><select aria-label="비교 반복 '+(n+1)+'" id="sel'+n+'">'+stats.map((_,i)=>'<option value="'+i+'">'+(i+1)+'회</option>').join('')+'</select><canvas id="shot'+n+'" width="400" height="340"></canvas><div id="detail'+n+'"></div><button id="see'+n+'">구간 재생</button></div>').join('')+'<p id="diff"></p>',true)
 $('sel1').value=stats.length-1
 function update(n){
  const i=+$('sel'+n).value,r=stats[i],f=state.frames[nearest(state.frames,r.c)],canvas=$('shot'+n)
  const paint=src=>{if(canvas.isConnected&&i===+$('sel'+n).value)render(canvas,src,f,state.frames,{...options(),anchor:null,overlay:true,zoom:false,lines:true})}
  if(v){
   const video=document.createElement('video');video.muted=true;video.playsInline=true
   video.onloadeddata=async()=>{video.onloadeddata=null;try{await seekVideo(video,r.c);paint(video)}catch{put('diff','장면을 열지 못했습니다. 구간 재생으로 확인하세요.')}}
   video.src=url;video.load()
  }else paint(null)
  html('detail'+n,'<b>최소 내각 '+fmt(r.min)+'</b><p>하강량 '+px(r.dy)+'<br>상승 '+secs(r.up)+'<br>전체 '+secs(r.total)+'</p>')
  click('see'+n,()=>{modal.close();view('work');review(i,true)})
  put('diff',coaching(+$('sel0').value,+$('sel1').value))
 }
 for(const n of [0,1]){$('sel'+n).onchange=()=>update(n);update(n)}
}
click('compare',compare);click('compareNav',compare)
function record(){
 open('운동 기록','<p>분석 좌표와 반복 경계를 JSON으로 저장합니다. 원본 영상은 포함되지 않습니다. 복원하려면 같은 영상을 먼저 여세요.</p><div class="row"><button id="export" class="cta">기록 내보내기</button><button id="restore">기록 복원</button></div><button id="choose">영상 선택</button><p id="error" class="fail"></p>')
 $('export').disabled=!state?.frames.length;$('restore').disabled=!state
 click('choose',choose);click('restore',()=>$('json').click())
 click('export',()=>{
  const data={version:'form-lab/0.4',exercise:'squat',view:'side',...state,stats,note,coaching:coaching(0,stats.length-1),saved:new Date().toISOString()}
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'})
  const a=document.createElement('a');a.download='form-lab-'+Date.now()+'.json';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 })
}
click('recordNav',record);click('save',record)
$('json').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return
 try{
  if(file.size>16000000)throw Error('16MB 이하의 기록을 선택하세요.')
  const data=restore(JSON.parse(await file.text()),state.id)
  if(!replaceOK())return
  Object.assign(state,data);history=[];segment=anchor=null;selected=0;loop=false
  $('lo').value=state.lo;$('hi').value=state.hi
  modal.close();view('work');jump(state.reps[0]?.c??state.lo);toast('분석 기록을 복원했습니다.')
 }catch(err){put('error',err instanceof SyntaxError?'JSON 형식이 잘못되었습니다.':err.message)}
}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{})
