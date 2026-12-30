/* ===================== Big Data Exam Studio — UI ===================== */
const CH=window.CHAPTERS,VID=window.VIDEOS||{};
const PR_KEY='bdx-v1';
let PR=store.get(PR_KEY,{vid:{},sum:{},quiz:{},cards:{},miss:{},exams:[]});
const savePR=()=>store.set(PR_KEY,PR);
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const chById=id=>CH.find(c=>c.id===id);
const allQ=()=>CH.flatMap(c=>c.mcq.map((q,i)=>({...q,ch:c.id,id:c.id+'-'+i})));
const allCards=()=>CH.flatMap(c=>c.cards.map(([f,b],i)=>({f,b,ch:c.id,id:c.id+'-'+i})));
const ICO={play:'<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>'};

/* ---------- countdown ---------- */
const EXAM_AT=new Date(EXAM.date);
function countdown(){const ms=EXAM_AT-new Date();if(ms<=0)return{d:0,h:0,m:0,done:true};const m=Math.floor(ms/60000);return{d:Math.floor(m/1440),h:Math.floor(m%1440/60),m:m%60}}
function paintCountdown(){const c=countdown();const t=c.done?'Exam day':`${c.d}d ${c.h}h`;$('#cdChip').textContent=t;const big=$('#cdBig');if(big)big.innerHTML=c.done?'<b>Good luck today!</b>':[['days',c.d],['hours',c.h],['minutes',c.m]].map(([l,v])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}
setInterval(paintCountdown,30000);

/* ---------- chapter progress ---------- */
function chProg(id){const v=PR.vid[id]?1:0,s=PR.sum[id]?1:0,q=(PR.quiz[id]||0)>=70?1:0;return{v,s,q,n:v+s+q}}
function ring(p,c,size=46){const r=size/2-5,L=2*Math.PI*r;return`<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="var(--line)" stroke-width="5" fill="none"/><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L*(1-p)}" transform="rotate(-90 ${size/2} ${size/2})"/></svg>`}

/* ---------- HOME ---------- */
function renderHome(){paintCountdown();
 const wd=EXAM_AT.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});$('#examWhen').textContent=wd;$('#examMonth').textContent=EXAM_AT.toLocaleDateString('en-GB',{month:'long'});const cdd=countdown();$('#examHand').textContent=cdd.done?'Exam day — you’ve got this!':cdd.d<=1?'Tomorrow!! Last review →':`${cdd.d} days to go — one chapter a day!`;
 $('#chGrid').innerHTML=CH.map((c,i)=>{const p=chProg(c.id);return`<a class="chcard" href="#ch-${c.n}" style="--c:${c.color};animation-delay:${i*50}ms"><div class="chtop"><span class="chn">${c.n}</span>${ring(p.n/3,c.color)}</div><h3>${esc(c.title)}</h3><p>${esc(c.blurb)}</p><div class="chsteps"><span class="${p.v?'on':''}">▶ Video</span><span class="${p.s?'on':''}">Summary</span><span class="${p.q?'on':''}">Quiz ${PR.quiz[c.id]!=null?PR.quiz[c.id]+'%':''}</span></div></a>`}).join('');
 renderPlan();
 const next=CH.find(c=>chProg(c.id).n<3)||CH[0];$('#goNext').href='#ch-'+next.n;$('#goNext').innerHTML=`${ICO.play} Continue: Chapter ${next.n} · ${esc(next.short)}`;
 const tot=CH.reduce((a,c)=>a+chProg(c.id).n,0);$('#homeProg').style.setProperty('--p',tot/(CH.length*3)*100+'%');$('#homeProgTxt').textContent=`${tot} of ${CH.length*3} chapter steps done`;
 const done=ALLM.reduce((a,M)=>a+M.steps.filter(s=>Object.keys(stepState(s.key)).length).length,0),all=ALLM.reduce((a,M)=>a+M.steps.length,0);$('#labProgTxt').textContent=`${done} of ${all} lab commands practised`;$('#labProg').style.setProperty('--p',done/all*100+'%');
 const last=PR.exams[PR.exams.length-1];$('#lastMock').textContent=last?`Last mock: MCQ ${last.mcq??'–'}/10 · Practical ${last.prac??'–'}/40`:'No mock exam yet';}

function renderPlan(){const now=new Date();const day0=new Date(now.getFullYear(),now.getMonth(),now.getDate());const ex=new Date(EXAM_AT.getFullYear(),EXAM_AT.getMonth(),EXAM_AT.getDate());
 let n=Math.round((ex-day0)/864e5);if(n<1){$('#plan').innerHTML='<div class="pday today"><h3>Exam day</h3><ul><li><a href="#review"><i></i>Last-hour review</a></li></ul></div>';return}n=Math.min(n,7);
 const study=Math.max(1,n-1);const chunks=Array.from({length:study},()=>[]);CH.forEach((c,i)=>chunks[Math.floor(i*study/CH.length)].push(c));
 const labFor={ch3:['mrword','hdfs'],ch4:['hive2','hive4'],ch5:['pig1','pig3'],ch6:['student'],ch7:['sq1']};
 const days=chunks.map(cs=>cs.flatMap(c=>[{t:`Ch ${c.n} ${c.short}: video + summary`,h:'#ch-'+c.n,ok:PR.vid[c.id]&&PR.sum[c.id]},{t:`Ch ${c.n} quiz ≥ 70%`,h:'#ch-'+c.n+'/quiz',ok:(PR.quiz[c.id]||0)>=70},...(labFor[c.id]||[]).map(id=>{const M=ALLM.find(x=>x.id===id);return{t:'Lab: '+M.title,h:'#m-'+id,ok:M.steps.every(s=>Object.keys(stepState(s.key)).length)}})]));
 if(n>1)days.push([{t:'Full mock exam A',h:'#exam',ok:PR.exams.some(e=>e.id==='A')},{t:'Retry my mistakes',h:'#practice/mistakes',ok:!Object.keys(PR.miss).length&&PR.exams.length>0},{t:'Full mock exam B',h:'#exam',ok:PR.exams.some(e=>e.id==='B')},{t:'Last-hour review sheet',h:'#review',ok:false}]);
 $('#plan').innerHTML=days.map((items,i)=>{const d=new Date(day0.getTime()+i*864e5);return`<div class="pday ${i===0?'today':''}"><h3>${i===0?'Today':d.toLocaleDateString('en-GB',{weekday:'long'})}</h3><small>${d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}${i===days.length-1&&n>1?' · final practice':''}</small><ul>${items.map(x=>`<li class="${x.ok?'done':''}"><a href="${x.h}"><i>${x.ok?'✓':''}</i>${esc(x.t)}</a></li>`).join('')}</ul></div>`}).join('')}
/* ---------- CHAPTER ---------- */
let curCh=null;
function renderChapter(n,tab){const c=CH.find(x=>x.n===+n);if(!c){location.hash='home';return}curCh=c;tab=tab||'video';
 const v=$('#v-chapter');v.style.setProperty('--c',c.color);
 $('#chHead').innerHTML=`<div class="wrap chhead"><div><span class="num">Chapter ${c.n} of ${CH.length}</span><h1>${esc(c.title)}</h1><p>${esc(c.blurb)}</p></div></div>`;
 const tabs=[['video','▶ Video lesson'],['summary','Summary'],['diagram','Diagram'],['cards','Flashcards'],['quiz','Quiz']];
 $('#chTabs').innerHTML=tabs.map(([k,l])=>`<a href="#ch-${c.n}/${k}" class="${k===tab?'on':''}" role="tab" aria-selected="${k===tab}">${l}${k==='video'&&PR.vid[c.id]?' ✓':''}${k==='summary'&&PR.sum[c.id]?' ✓':''}${k==='quiz'&&PR.quiz[c.id]!=null?` · ${PR.quiz[c.id]}%`:''}</a>`).join('');
 const body=$('#chBody');body.innerHTML='';
 if(tab==='video')renderVideo(c,body);if(tab==='summary')renderSummary(c,body);if(tab==='diagram')renderDiagram(c,body);
 if(tab==='cards')renderCards(body,c.cards.map(([f,b],i)=>({f,b,ch:c.id,id:c.id+'-'+i})),c.color);
 const pg=document.createElement('div');pg.className='chpager';const prev=CH[c.n-2],next=CH[c.n];pg.innerHTML=`${prev?`<button class="btn" data-go="${prev.n}">← Chapter ${prev.n}: ${esc(prev.short)}</button>`:'<span></span>'}${next?`<button class="btn main" data-go="${next.n}">Chapter ${next.n}: ${esc(next.short)} →</button>`:`<button class="btn main" data-hash="exam">Take a mock exam →</button>`}`;
 setTimeout(()=>{body.appendChild(pg);pg.querySelectorAll('button').forEach(b=>b.onclick=()=>{location.hash=b.dataset.go?'ch-'+b.dataset.go:b.dataset.hash})},0);
 if(tab==='quiz')renderQuiz(body,c.mcq.map((q,i)=>({...q,ch:c.id,id:c.id+'-'+i})),{title:`Chapter ${c.n} quiz`,color:c.color,onDone:pct=>{PR.quiz[c.id]=Math.max(PR.quiz[c.id]||0,pct);savePR()}})}
function fmtT(s){s=Math.floor(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function renderVideo(c,body){const V=VID[c.id]||{chapters:[],dur:0};
 body.innerHTML=`<div class="vidwrap"><div class="player"><video id="vid" controls preload="metadata" playsinline poster="videos/${c.id}.jpg"><source src="videos/${c.id}.mp4" type="video/mp4"></video>
  <div class="vbar"><span>Speed</span>${[0.75,1,1.25,1.5].map(s=>`<button data-s="${s}" class="${s===1?'on':''}">${s}×</button>`).join('')}<span class="sp"></span><span class="vdur">${V.dur?fmtT(V.dur):''}</span></div></div>
  <aside class="scenes"><h3>In this lesson</h3><ol>${V.chapters.map((s,i)=>`<li><button data-t="${s.t}"><span>${fmtT(s.t)}</span>${esc(s.title||'Introduction')}</button></li>`).join('')}</ol><div class="vnote">${PR.vid[c.id]?'✓ Watched':'Watch to the end to tick this lesson.'}</div><a class="btn" href="#ch-${c.n}/summary">Next: Summary →</a></aside></div>`;
 const vd=$('#vid');$$('.vbar [data-s]').forEach(b=>b.onclick=()=>{vd.playbackRate=+b.dataset.s;$$('.vbar [data-s]').forEach(x=>x.classList.toggle('on',x===b))});
 $$('.scenes [data-t]').forEach(b=>b.onclick=()=>{vd.currentTime=+b.dataset.t+.05;vd.play().catch(()=>{})});
 vd.addEventListener('timeupdate',()=>{const t=vd.currentTime;let k=0;V.chapters.forEach((s,i)=>{if(t>=s.t)k=i});$$('.scenes li').forEach((li,i)=>li.classList.toggle('on',i===k));if(vd.duration&&t/vd.duration>.92&&!PR.vid[c.id]){PR.vid[c.id]=1;savePR();$('.vnote').textContent='✓ Watched';}});
 vd.addEventListener('error',()=>{$('.player').insertAdjacentHTML('beforeend','<p class="msg bad">The video could not load. Check your connection and refresh.</p>')},{once:true})}
function renderSummary(c,body){body.innerHTML=`<div class="sumgrid">${c.summary.map((s,i)=>`<section class="sumcard" style="animation-delay:${i*40}ms"><h3><span>${i+1}</span>${esc(s.h)}</h3><ul>${s.pts.map(p=>`<li>${p}</li>`).join('')}</ul></section>`).join('')}</div>
 <div class="sumfoot"><button class="btn main" id="sumDone">${PR.sum[c.id]?'✓ Marked as read':'Mark summary as read'}</button><a class="btn" href="#ch-${c.n}/diagram">Next: Diagram →</a></div>`;
 $('#sumDone').onclick=()=>{PR.sum[c.id]=1;savePR();$('#sumDone').textContent='✓ Marked as read';renderTabsTick()}}
function renderTabsTick(){if(curCh){const h=location.hash.slice(1).split('/');renderChapter(curCh.n,h[1]||'video')}}
const COL={ink:'#18203a',bl:'#3466d6',te:'#0f9b8e',co:'#ec5b52',vi:'#7656e8',am:'#e09b00'};
function renderDiagram(c,body){const D=c.diagram;const W=1000,H=D.flow?300:520;
 const pos=n=>({x:n.x/100*W,y:n.y/100*H});const bw=D.flow?150:170,bh=64;
 const edges=D.edges.map(([a,b,l],i)=>{const A=pos(D.nodes.find(n=>n.id===a)),B=pos(D.nodes.find(n=>n.id===b));const back=D.flow&&B.x<A.x;let path;
  if(back){path=`M${A.x},${A.y+bh/2} C${A.x},${A.y+bh/2+60} ${B.x},${B.y+bh/2+60} ${B.x},${B.y+bh/2+4}`}else{const dx=B.x-A.x,dy=B.y-A.y,len=Math.hypot(dx,dy)||1;const ux=dx/len,uy=dy/len;const off=(w,h)=>Math.min(Math.abs((w/2)/(ux||1e-9)),Math.abs((h/2)/(uy||1e-9)));const o1=off(bw,bh)+4,o2=off(bw,bh)+10;path=`M${A.x+ux*o1},${A.y+uy*o1} L${B.x-ux*o2},${B.y-uy*o2}`}
  return`<path class="edge" data-i="${i}" d="${path}" marker-end="url(#ah)"/>${l?`<text class="elab" x="${(A.x+B.x)/2}" y="${(A.y+B.y)/2-8+(back?60:0)}">${esc(l)}</text>`:''}`}).join('');
 const nodes=D.nodes.map((n,i)=>{const p=pos(n);const col=COL[n.c]||n.c;return`<g class="node" tabindex="0" role="button" aria-label="${esc(n.l)}" data-id="${n.id}" transform="translate(${p.x-bw/2},${p.y-bh/2})" style="--nc:${col}"><rect width="${bw}" height="${bh}" rx="16"/><text x="${bw/2}" y="${bh/2+6}">${esc(n.l)}</text></g>`}).join('');
 body.innerHTML=`<div class="diag"><div class="dgh"><h3>${esc(D.title)}</h3><div class="dctl"><button class="btn main" id="dPlay">${ICO.play} ${D.flow?'Play the flow':'Explain each part'}</button><span class="mut">or tap any box</span></div></div>
  <div class="dsvg"><svg viewBox="-90 -40 ${W+180} ${H+(D.flow?110:80)}" role="img" aria-label="${esc(D.title)}"><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--ink)"/></marker></defs>${edges}${nodes}</svg></div>
  <div class="dinfo" id="dInfo" aria-live="polite"><b>Tap a box</b> to see what it does in the course material.</div></div>`;
 const show=id=>{if(!$('#dInfo')){clearInterval(window.__dt);return}const n=D.nodes.find(x=>x.id===id);$$('.node').forEach(g=>g.classList.toggle('on',g.dataset.id===id));$('#dInfo').innerHTML=`<b style="color:${COL[n.c]||n.c}">${esc(n.l)}</b> ${esc(n.d)}`;$$('.edge').forEach((e,i)=>e.classList.toggle('on',D.edges[i][0]===id||D.edges[i][1]===id))};
 $$('.node').forEach(g=>{g.onclick=()=>show(g.dataset.id);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show(g.dataset.id)}}});
 $('#dPlay').onclick=()=>{clearInterval(window.__dt);let i=0;const order=D.nodes.map(n=>n.id);show(order[0]);window.__dt=setInterval(()=>{i++;if(i>=order.length){clearInterval(window.__dt);return}show(order[i])},RM?1200:2600)}}

/* ---------- FLASHCARDS ---------- */
function renderCards(host,deck,color='var(--bl)'){let order=deck.map((_,i)=>i),k=0,flip=false;
 host.innerHTML=`<div class="fc" style="--c:${color}"><div class="fctop"><span id="fcCount"></span><span class="sp"></span><button class="btn" id="fcShuf">Shuffle</button><button class="btn" id="fcOnly">Only cards I don’t know</button></div>
  <button class="card3d" id="fcCard" aria-live="polite"><div class="face front"><small>Question</small><div id="fcF"></div><em>Tap to flip</em></div><div class="face back"><small>Answer</small><div id="fcB"></div></div></button>
  <div class="fcbtns"><button class="btn" id="fcPrev">←</button><button class="btn bad" id="fcAgain">Again</button><button class="btn ok" id="fcKnow">I know it</button><button class="btn" id="fcNext">→</button></div><div class="fcbar"><i id="fcBar"></i></div></div>`;
 const paint=()=>{const c=deck[order[k]];$('#fcF').textContent=c.f;$('#fcB').textContent=c.b;$('#fcCard').classList.toggle('flip',flip);const known=deck.filter(d=>PR.cards[d.id]).length;$('#fcCount').textContent=`Card ${k+1} / ${order.length} · ${known} known`;$('#fcBar').style.width=known/deck.length*100+'%';$('#fcKnow').classList.toggle('on',!!PR.cards[c.id])};
 const go=d=>{k=(k+d+order.length)%order.length;flip=false;paint()};
 $('#fcCard').onclick=()=>{flip=!flip;paint()};$('#fcPrev').onclick=()=>go(-1);$('#fcNext').onclick=()=>go(1);
 $('#fcKnow').onclick=()=>{PR.cards[deck[order[k]].id]=1;savePR();go(1)};$('#fcAgain').onclick=()=>{delete PR.cards[deck[order[k]].id];savePR();go(1)};
 $('#fcShuf').onclick=()=>{order=shuffle(order);k=0;flip=false;paint()};$('#fcOnly').onclick=()=>{const o=order.filter(i=>!PR.cards[deck[i].id]);if(o.length){order=o;k=0;flip=false;paint()}else{$('#fcCount').textContent='You know every card here 🎉'}};
 host.querySelector('.fc').addEventListener('keydown',e=>{if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1)});paint()}

/* ---------- QUIZ (one at a time, hooks, retry wrong at end) ---------- */
function renderQuiz(host,qs,opt={}){let queue=shuffle(qs),i=0,score=0,firstTry=new Set(),wrong=[],retry=false,total=qs.length;
 host.innerHTML=`<div class="quiz" style="--c:${opt.color||'var(--bl)'}"><div class="qtop"><b>${esc(opt.title||'Quiz')}</b><span class="sp"></span><span id="qCount"></span></div><div class="qbar"><i id="qBar"></i></div><div id="qBox"></div></div>`;
 const paint=()=>{if(i>=queue.length){if(wrong.length){queue=wrong;wrong=[];i=0;retry=true}else return finish()}
  const q=queue[i];const opts=shuffle(q.o.map((t,j)=>({t,j})));
  $('#qCount').textContent=retry?`Retry · ${i+1}/${queue.length}`:`${i+1} / ${queue.length}`;$('#qBar').style.width=(retry?100:i/queue.length*100)+'%';
  $('#qBox').innerHTML=`<div class="qcard">${retry?'<div class="tag">Second chance</div>':''}<div class="qch">${esc(chById(q.ch)?.short||'')}</div><h3>${esc(q.q)}</h3><div class="opts">${opts.map((o,k)=>`<button data-j="${o.j}"><span>${'ABCD'[k]}</span>${esc(o.t)}</button>`).join('')}</div><div id="qFb"></div></div>`;
  $$('.opts button').forEach(b=>b.onclick=()=>{const ok=+b.dataset.j===q.a;$$('.opts button').forEach(x=>{x.disabled=true;if(+x.dataset.j===q.a)x.classList.add('ok')});
   if(ok){b.classList.add('ok');if(!retry&&!firstTry.has(q.id)){score++}delete PR.miss[q.id]}else{b.classList.add('bad');wrong.push(q);firstTry.add(q.id);PR.miss[q.id]=1}savePR();
   $('#qFb').innerHTML=`<div class="msg ${ok?'ok':'hint'}">${ok?'✓ Correct.':'✗ Not quite.'} <b>Hook:</b> ${esc(q.w)}</div><button class="btn main" id="qNext">${i+1<queue.length||wrong.length?'Next →':'See result'}</button>`;$('#qNext').focus();$('#qNext').onclick=()=>{i++;paint()}})};
 const finish=()=>{const pct=Math.round(score/total*100);opt.onDone&&opt.onDone(pct,score,total);if(pct>=80)confetti();
  $('#qBar').style.width='100%';$('#qCount').textContent='Done';$('#qBox').innerHTML=`<div class="done-card"><div class="bigscore">${score}<small>/${total}</small></div><h3>${pct>=80?'Excellent!':pct>=60?'Good — keep going':'Review and try again'}</h3><p>First-try score ${pct}%. Every wrong answer was asked again at the end, and it is saved in your mistakes list.</p><button class="btn main" id="qAgain">Try again</button>${opt.after||''}</div>`;$('#qAgain').onclick=()=>renderQuiz(host,qs,opt)};
 paint()}

/* ---------- LABS ---------- */
NEWMISSIONS.forEach(M=>{M.live=true;M.steps.forEach((s,i)=>s.key=M.id+':'+i)});
const ALLM=[...NEWMISSIONS,...MISSIONS];
const GROUPS=[['Linux & HDFS','#18203a',['linux','hdfs']],['MapReduce (Python)','#ec5b52',['mrword','mrstore']],['Hive','#e09b00',['hive1','hive2','hive3','hive4','hive5']],['Pig','#e4572e',['pig1','pig2','pig3','pig4','pig5']],['HBase','#7656e8',['wake','student','employee','filters','slidefilters','versions','compress','hive']],['Sqoop','#1f8a5b',['sq1','sq2','sq3','templates','fix']]];
function renderLabs(){let tot=0,dn=0;
 $('#labGroups').innerHTML=GROUPS.map(([g,col,ids])=>`<section class="lgroup" style="--c:${col}"><h2><i></i>${esc(g)}</h2><div class="grid">${ids.map(id=>ALLM.find(M=>M.id===id)).filter(Boolean).map((M,i)=>{const n=M.steps.length,d=M.steps.filter(s=>Object.keys(stepState(s.key)).length).length;tot+=n;dn+=d;
  return`<a class="mcard" href="#m-${M.id}" style="--c:${col};animation-delay:${Math.min(i*40,300)}ms"><span class="k">${n} steps</span><h3>${esc(M.title)}</h3><p>${esc(M.intro)}</p><div class="ft"><span class="pb"><i style="width:${n?d/n*100:0}%"></i></span>${d}/${n}</div></a>`}).join('')}</div></section>`).join('');
 $('#labOverall').textContent=`${dn} of ${tot} commands practised`}

/* mission player (from the lab dojo, extended with live Pig/Hive/Linux missions) */
let cur=null,si=0,tries=0,hintLv=0,term=null,ML=null;
const mode=()=>P.mode||'learn';
const MNAME={hbase:'HBase shell',mysql:'MySQL',hive:'Hive',sqoop:'Sqoop (Linux terminal)',pig:'Pig (Grunt shell)',shell:'Linux terminal'};
function liveLab(M,upto){const L=makeLab(null);for(const x of M.setup||[]){if(x.file)L.putFile(x.file[0],x.file[1]);if(x.hdfs)x.hdfs.forEach(([p,c])=>L.putHdfs(p,c));if(x.hive)L.hiveRun(x.hive)}for(let i=0;i<upto;i++)L.exec(M.steps[i].cmd,{edit:()=>{}});return L}
function setupState(M,upto){if(M.live){ML=liveLab(M,upto);return}HB.reset(true);const R=c=>HB.run(c,true);for(const c of M.setup||[])R(c);
 for(let i=0;i<upto;i++){const s=M.steps[i];if(s.m==='hbase'){for(const c of s.pre||[])R(c);R(s.cmd)}for(const c of s.after||[])R(c);for(const c of s.effect||[])R(c)}}
const stepPrompt=s=>cur.live&&ML?ML.prompt():s.m==='hbase'?HB.prompt():PROMPT[s.m];
function openMission(id){cur=ALLM.find(M=>M.id===id);if(!cur){location.hash='labs';return}
 const col=(GROUPS.find(g=>g[2].includes(id))||[])[1]||cur.color;$('#v-mission').style.setProperty('--c',col);$('#mTitle').textContent=cur.title;$('#mIntro').textContent=cur.intro;
 term=makeTerm($('#termHost'),'cloudera@quickstart');
 const first=cur.steps.findIndex(s=>!Object.keys(stepState(s.key)).length);gotoStep(first<0?0:first)}
function paintSteps(){$('#steps').innerHTML=cur.steps.map((s,i)=>{const st=stepState(s.key);return`<button class="${i===si?'on ':''}${st.exam?'gold':Object.keys(st).length?'done':''}" data-i="${i}" aria-label="Step ${i+1}: ${esc(s.task)}"><span class="d">${st.exam?'★':Object.keys(st).length?'✓':i+1}</span><span class="t">${esc(s.task)}</span></button>`}).join('');
 $$('#steps button').forEach(b=>b.onclick=()=>gotoStep(+b.dataset.i));$('#steps .on')?.scrollIntoView({block:'nearest',inline:'nearest'})}
function gotoStep(i){si=i;tries=0;hintLv=0;const s=cur.steps[i];
 setupState(cur,i);if(!cur.live)for(const c of s.pre||[])HB.run(c,true);
 $$('.modes button').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode()));
 const toks=tokens(s.cmd).filter(t=>meaning(t));
 $('#task').innerHTML=`<div class="lab">Step ${i+1} of ${cur.steps.length} · ${MNAME[s.m]||'Linux terminal'}</div><h3>${esc(s.task)}</h3>${s.why?`<p class="why">${esc(s.why)}</p>`:''}${mode()==='learn'?`<div class="chips">${[...new Set(toks)].slice(0,10).map(t=>`<button class="chip" data-t="${esc(t)}">${esc(t.length>28?t.slice(0,26)+'…':t)}</button>`).join('')}</div><div class="explain" id="explain"></div>`:''}`;
 $$('#task .chip').forEach(c=>c.onclick=()=>{$$('#task .chip').forEach(x=>x.classList.toggle('on',x===c));$('#explain').textContent=c.dataset.t+' → '+meaning(c.dataset.t)});
 term.prompt(stepPrompt(s));term.target=s.cmd;term.showGhost=mode()==='learn';term.set(s.start||'');
 term.onEnter=submit;term.onKey=null;renderCtl();paintSteps();setTimeout(()=>term.focus(),60)}
function renderCtl(msg=''){const m=mode();
 $('#fb').innerHTML=`<div class="ctl"><button class="main" id="bCheck">Run ⏎</button>${m!=='exam'?'<button id="bHint">Hint</button>':''}${m!=='exam'||tries>=2?'<button id="bShow">Show answer</button>':''}<span class="sp"></span><button id="bPrev" ${si?'':'disabled'}>← Back</button><button id="bNext">Skip →</button></div>${msg}`;
 $('#bCheck').onclick=()=>submit(term.ta.value);$('#bHint')&&($('#bHint').onclick=hint);$('#bShow')&&($('#bShow').onclick=reveal);
 $('#bPrev').onclick=()=>gotoStep(si-1);$('#bNext').onclick=()=>si<cur.steps.length-1?gotoStep(si+1):finish()}
function skeleton(cmd){return cmd.replace(/'([^']*)'/g,(m,x)=>"'"+x.replace(/[^:]/g,'_')+"'")}
function initials(cmd){return tokens(cmd).map(t=>t[0]+'·'.repeat(Math.max(0,Math.min(t.length-1,12)))).join(' ')}
function hint(){const s=cur.steps[si];hintLv++;let h;
 if(hintLv===1)h=s.why?`<b>Think:</b> ${esc(s.why)}`:`<b>Start with:</b> <code>${esc(tokens(s.cmd)[0])}</code>`;
 else if(hintLv===2)h=`<b>Shape:</b> <code>${esc(s.m==='sqoop'?tokens(s.cmd).map(t=>t.startsWith('-')||t==='sqoop'||/^(import|export|list-|import-all)/.test(t)?t:'___').join(' '):skeleton(s.cmd))}</code>`;
 else h=`<b>First letters:</b> <code>${esc(initials(s.cmd))}</code>`;
 renderCtl(`<div class="msg hint">💡 ${h}</div>`);term.focus()}
function reveal(){const s=cur.steps[si];renderCtl(`<div class="msg hint"><b>Answer:</b><pre>${esc(s.cmd)}</pre>Now type it yourself.</div>`);term.showGhost=true;term.paint();hintLv=9;term.focus()}
function submit(v){const s=cur.steps[si];if(!v.trim())return;const r=check(s,v);
 if(r.ok){
  term.echo(stepPrompt(s),v.trim());
  if(cur.live){const o=ML.exec(s.cmd,{edit:()=>{}});if(o.out)term.print(o.out,o.err?'e':'o')}
  else if(s.m==='hbase'){const o=HB.run(s.cmd);term.print(o.out,o.err?'e':'o')}else term.print(s.out);
  if(!cur.live){for(const c of s.after||[])HB.run(c,true);for(const c of s.effect||[])HB.run(c,true);if(s.after&&s.after.length)term.print('('+s.after.length+' more puts were run for you)','s')}
  const m=mode(),gain=m==='exam'&&hintLv===0&&tries===0?30:m==='learn'||hintLv>=9?10:20;
  mark(s.key,m==='exam'&&hintLv===0?'exam':m);addXP(gain,$('#bCheck'));term.good();term.set('');term.prompt(cur.live?ML.prompt():stepPrompt(s));
  paintSteps();const last=si===cur.steps.length-1;
  renderCtl(`<div class="msg ok">✓ Correct! +${gain} XP ${last?'— mission complete!':''}</div>`);
  $('#bNext').textContent=last?'Finish ✓':'Next step →';$('#bNext').classList.add('main');$('#bNext').focus();
  term.onEnter=()=>last?finish():gotoStep(si+1);
 }else{tries++;term.bad();let msg;
  if(r.probs)msg=`<b>Not quite.</b><ul>${r.probs.map(p=>`<li>${p}</li>`).join('')}</ul>`;
  else{const t=nq(v),e=s.cmd,i=firstDiff(t,e);term.diffAt=i;term.paint();
   msg=`<b>Not quite.</b> The first difference is at character ${i+1}${e[i]!==undefined&&mode()!=='exam'?`: expected <code>${esc(e[i]===' '?'space':e[i])}</code>`:''}${t[i]!==undefined?`, you typed <code>${esc(t[i]===' '?'space':t[i])}</code>`:''}.`;
   if(cur.live){const L2=liveLab(cur,si);const o=L2.exec(v,{edit:()=>{}});if(o.out&&o.err)msg+=`<div style="margin-top:6px">If you ran it, the machine would say:</div><pre>${esc(o.out.split('\n').slice(-6).join('\n'))}</pre>`;else if(s.alt||cur.live)msg+=`<div style="margin-top:6px">Tip: other correct forms are accepted too (for example <code>hdfs dfs</code> instead of <code>hadoop fs</code>).</div>`}
   else if(s.m==='hbase'){const sn=HB.snap();const o=HB.run(v,true);HB.restore(sn);if(o.out)msg+=`<div style="margin-top:6px">If you ran it, HBase would say:</div><pre>${esc(o.out.split('\n').slice(0,8).join('\n'))}</pre>`}}
  if(mode()!=='exam'&&tries>=2&&hintLv<2)msg+=`<div style="margin-top:6px">Stuck? Press <b>Hint</b>.</div>`;
  renderCtl(`<div class="msg bad">${msg}</div>`);term.focus()}}
function finish(){const n=cur.steps.length,g=cur.steps.filter(s=>stepState(s.key).exam).length;confetti();
 const idx=ALLM.indexOf(cur);const grp=GROUPS.find(G=>G[2].includes(cur.id));const order=GROUPS.flatMap(G=>G[2]);const nxId=order[order.indexOf(cur.id)+1];const nx=ALLM.find(M=>M.id===nxId);
 $('#fb').innerHTML=`<div class="done-card" style="margin-top:14px"><h3>Mission complete! 🎉</h3><p>${g}/${n} steps with a gold exam star. ${mode()!=='exam'?'Try it again in '+(mode()==='learn'?'Recall':'Exam')+' mode to lock it into memory.':''}</p>${mode()!=='exam'?`<button class="btn" id="fUp">Replay in ${mode()==='learn'?'Recall':'Exam'} mode</button>`:''}${nx?`<button class="btn main" id="fNx">Next: ${esc(nx.title)}</button>`:''}<button class="btn" id="fHome">All labs</button></div>`;
 $('#fUp')&&($('#fUp').onclick=()=>{P.mode=mode()==='learn'?'recall':'exam';save();gotoStep(0)});$('#fNx')&&($('#fNx').onclick=()=>location.hash='m-'+nx.id);$('#fHome').onclick=()=>location.hash='labs'}
$$('.modes button').forEach(b=>b.onclick=()=>{P.mode=b.dataset.mode;save();gotoStep(si)});
function confetti(){if(RM)return;const cs=['#f2a900','#ec5b52','#0f9b8e','#3466d6','#7656e8','#1f8a5b'];for(let i=0;i<70;i++){const d=document.createElement('i');d.className='conf';d.style.left=Math.random()*100+'vw';d.style.background=cs[i%6];d.style.animationDuration=(1.6+Math.random()*1.9)+'s';d.style.animationDelay=Math.random()*.35+'s';document.body.appendChild(d);setTimeout(()=>d.remove(),4200)}}

/* ---------- LAB MACHINE (full page + half-screen dock) ---------- */
let sb=null;const SBH=[];let sbi=0;
const TRY={linux:['help','pig','hive','hbase shell','mysql -u root -pcloudera','hadoop fs -ls','cat sample10.txt|python mapword.py|sort|python wordred.py','python mapstore.py store1.txt|sort|python redstore.py','sudo service hbase-master status','hadoop dfsadmin -safemode leave','gedit staff.txt','jps','ls -al'],
 hbase:['status','list',"create 'student','personal'","put 'student','1','personal:name','Turki'","scan 'student'","get 'student','1'","describe 'student'",'exit'],
 hive:['show databases;','create database act;','use act;','show tables;',"create table emp(id int, name string) row format delimited fields terminated by ',';","insert into emp values(1,'Ali');",'select * from emp;','set hive.cli.print.current.db=true;','exit;'],
 mysql:['show databases;','create database bank1;','use bank1;','show tables;','create table customer(customer_id int primary key, customer_name varchar(30));',"insert into customer values(1001, 'Ahmed');",'select * from customer;','exit'],
 pig:["employee = LOAD 'pigfolder/employee.txt' USING PigStorage(',') AS (id,name,dept,yoj,salary);",'dump employee;','describe employee;','emp_grp = GROUP employee BY dept;','dump emp_grp;',"x = FILTER employee BY dept == 'IT';",'fs -ls pigfolder','quit']};
const MODEN={linux:'Linux terminal',hbase:'HBase shell',hive:'Hive',mysql:'MySQL',pig:'Pig (Grunt)'};
function openEditor(path,content){const d=$('#ed');$('#edName').textContent='gedit · '+path.split('/').pop();$('#edText').value=content;d.returnValue='';d.showModal();setTimeout(()=>$('#edText').focus(),50);
 d.onclose=()=>{const T=act||sb;if(d.returnValue==='save'){LAB.edit(path,$('#edText').value.replace(/\n?$/,'\n'));T.print('(saved '+path.replace('/home/cloudera/','')+')','s')}else T.print('(closed without saving)','s');syncPrompts();T.focus()}}
let act=null,labLoaded=false;const ensureLab=()=>{if(!labLoaded){LAB.load();labLoaded=true}};
function syncPrompts(){const p=LAB.prompt();if(sb)sb.prompt(p);if(dk)dk.prompt(p);if(sb&&$('#v-sandbox').classList.contains('on'))paintSide();if(dk)$('#dMode').textContent=MODEN[LAB.sess.mode]}
function runOn(T,v){act=T;const p=LAB.prompt();SBH.push(v);sbi=SBH.length;T.echo(p,LAB.sess.pw?'':v);const r=LAB.exec(v,{edit:openEditor});if(r.clear)T.clear();else if(r.out)T.print(r.out,r.err?'e':'o');T.set('');syncPrompts()}
function wireLab(T){T.onEnter=v=>{if(!v.trim()&&LAB.sess.mode==='linux'){T.echo(LAB.prompt(),'');return}runOn(T,v)};
 T.onKey=e=>{const k=e.key.toLowerCase();if(e.key==='ArrowUp'&&sbi>0){e.preventDefault();T.set(SBH[--sbi])}else if(e.key==='ArrowDown'){e.preventDefault();sbi=Math.min(SBH.length,sbi+1);T.set(SBH[sbi]||'')}
  else if(e.ctrlKey&&k==='d'){e.preventDefault();leave(T)}else if(e.ctrlKey&&k==='c'&&T.ta.selectionStart===T.ta.selectionEnd){e.preventDefault();cancel(T)}}}
function leave(T=act||sb){if(LAB.sess.mode==='linux'&&!LAB.sess.pw)return;LAB.sess.buf='';if(LAB.sess.pw){LAB.sess.pw=null;T.echo(LAB.prompt(),'^D');syncPrompts();return}const m=LAB.sess.mode;T.echo(LAB.prompt(),'^D');LAB.exec(m==='hive'?'exit;':m==='pig'?'quit':'exit',{});if(m==='mysql')T.print('Bye');T.set('');syncPrompts()}
function cancel(T=act||sb){T.echo(LAB.prompt(),T.ta.value+'^C');LAB.sess.buf='';LAB.sess.pw=null;T.set('');syncPrompts()}
function paintSide(){const st=LAB.snapshot(),S=st.S,m=LAB.sess.mode;
 $('#modeBar').innerHTML=['linux','hive','pig','hbase','mysql'].map(k=>`<span class="${k===m?'on':''}"><i></i>${MODEN[k]}</span>`).join('');
 const SV=[['zookeeper-server','ZooKeeper'],['hbase-master','HBase Master'],['hbase-regionserver','Region Server'],['mysqld','MySQL'],['hadoop-hdfs-namenode','HDFS NameNode']];
 $('#svcBox').innerHTML=SV.map(([k,n])=>`<div class="${S.svc[k]?'up':'down'}"><i></i>${n}<small>${S.svc[k]?'running':'stopped'}</small></div>`).join('')+`<div class="${S.safe?'down':'up'}"><i></i>HDFS safe mode<small>${S.safe?'ON (read-only)':'OFF'}</small></div>`;
 $('#tryWhere').textContent=MODEN[m];
 $('#sbChips').innerHTML=(TRY[m]||[]).map(t=>`<button class="chip" data-c="${esc(t)}">${esc(t.length>40?t.slice(0,38)+'…':t)}</button>`).join('');
 $$('#sbChips .chip').forEach(c=>c.onclick=()=>{sb.set(c.dataset.c);sb.focus()});
 const H=st.H,my=Object.keys(S.my).filter(d=>!S.my[d].sys),hv=Object.keys(S.hv);
 const loc=Object.keys(S.fs).filter(k=>k!=='/home/cloudera'&&!S.fs[k].d).map(k=>k.replace('/home/cloudera/',''));
 const hd=Object.keys(S.hdfs).filter(k=>k.startsWith('/user/cloudera/')).map(k=>k.replace('/user/cloudera/','')+(S.hdfs[k].d?'/':''));
 const sec=(t,c,items)=>`<details ${items.length?'open':''}><summary><b style="color:${c}">${t}</b><span>${items.length}</span></summary>${items.length?'<ul>'+items.join('')+'</ul>':'<p>empty</p>'}</details>`;
 $('#explorer').innerHTML=sec('Hive','#e09b00',hv.map(d=>`<li><code>${esc(d)}</code>${Object.keys(S.hv[d].t).map(t=>` · ${esc(t)}${S.hv[d].t[t].hbase?' → HBase':` (${S.hv[d].t[t].rows.length})`}`).join('')||' · no tables'}</li>`))+
  sec('Pig relations','#e4572e',LAB.sess.pig?Object.keys(LAB.sess.pig.rels).map(n=>`<li><code>${esc(n)}</code> ${LAB.sess.pig.rels[n].rows?LAB.sess.pig.rels[n].rows.length+' tuples':''}</li>`):[])+
  sec('HBase tables','#7656e8',Object.keys(H).sort().map(n=>`<li><code>${esc(n)}</code> ${Object.keys(H[n].rows).length} rows${H[n].en?'':' · <em>disabled</em>'}</li>`))+
  sec('MySQL','#3466d6',my.map(d=>`<li><code>${esc(d)}</code>${Object.keys(S.my[d].t).map(t=>` · ${esc(t)} (${S.my[d].t[t].rows.length})`).join('')||' · no tables'}</li>`))+
  sec('HDFS /user/cloudera','#0f9b8e',hd.sort().map(x=>`<li><code>${esc(x)}</code></li>`))+
  sec('Local files (~)','#6a7391',loc.sort().map(x=>`<li><code>${esc(x)}</code></li>`))}
const QMSG={student:'HBase table student loaded.',employee:'HBase table employee loaded.',sales:'HBase table SalesMaster loaded.',bank:'HBase table bankcustomer loaded with versions.',sq1:'MySQL bank1.customer has 2 rows and Hive bank.customer is empty. Run the sqoop import.',sq2:'Hive hivedb.department has 2 comma-separated rows and MySQL testdb.departments is empty. Run the sqoop export.',sq3:'~/staff.txt and the empty MySQL table db1.staff are ready.',broken:'ZooKeeper, the HBase Master and the Region Server are stopped, and HDFS is in safe mode. Fix it like in the lab!',
 mr:'sample10.txt, store1.txt, mapword.py, wordred.py, mapstore.py and redstore.py are in your home folder.',pig:'The Pig practical files are in ~ and in HDFS pigfolder/. Type pig to start Grunt.',hivecsv:'employee.csv, dept.csv, emp2.csv and emp4.csv are in your home folder. Type hive.',mockA:'Mock A files are ready: ~/staff.csv and MySQL database hr.',mockB:'Mock B files are ready: ~/marks.csv and MySQL database uni.',mockC:'Mock C files are ready: ~/sales.csv, HDFS shop/sales.csv, store1.txt and MySQL database shop.'};
function openSandbox(){if(sb){syncPrompts();paintSide();return}ensureLab();sb=makeTerm($('#sbHost'),'cloudera@quickstart.cloudera');act=sb;
 sb.el.classList.add('big');sb.print('Cloudera QuickStart lab machine (simulated). Type help to see the commands.','s');syncPrompts();paintSide();wireLab(sb);
 $('#kC').onclick=()=>{cancel(sb);sb.focus()};$('#kD').onclick=()=>{leave(sb);sb.focus()};
 let armed=false;$$('.starters button').forEach(b=>b.onclick=()=>{const q=b.dataset.q;
  if(q==='reset'){if(!armed){armed=true;b.textContent='Click again to wipe everything';setTimeout(()=>{armed=false;b.textContent='Reset the machine'},3000);return}armed=false;b.textContent='Reset the machine';LAB.reset();sb.clear();if(dk)dk.clear();LAB.sess.mode='linux';LAB.sess.buf='';sb.print('Machine reset.','s');syncPrompts();paintSide();return}
  LAB.quick(q);sb.print(QMSG[q]||'Ready.','s');syncPrompts();paintSide();sb.focus()})}
let dk=null;
function setDock(on){const body=document.body;if(on){ensureLab();$('#dock').hidden=false;body.classList.add('split');
  if(!dk){dk=makeTerm($('#dockHost'),'');wireLab(dk);dk.print('Lab machine (simulated), the same machine as the Lab machine page. Type help.','s')}
  act=dk;syncPrompts();setTimeout(()=>dk.focus(),60)}
 else{$('#dock').hidden=true;body.classList.remove('split');if(act===dk)act=sb}
 $('#dockBtn').setAttribute('aria-pressed',on);$('#dockBtn .dk-t').textContent=on?'Hide lab':'Lab machine';try{localStorage.setItem('bdx-dock',on?'1':'0')}catch(e){}}
$('#dockBtn').onclick=()=>setDock($('#dock').hidden);$('#dClose').onclick=()=>setDock(false);$('#dFull').onclick=()=>{setDock(false);location.hash='sandbox'};
$('#dKC').onclick=()=>{cancel(dk);dk.focus()};$('#dKD').onclick=()=>{leave(dk);dk.focus()};
{const g=$('#dGrip');let drag=false;g.addEventListener('pointerdown',e=>{drag=true;g.setPointerCapture(e.pointerId);e.preventDefault()});
 g.addEventListener('pointermove',e=>{if(!drag)return;const mob=innerWidth<=900;if(mob){const h=Math.min(innerHeight*.8,Math.max(160,innerHeight-e.clientY));document.body.style.setProperty('--dh',h+'px')}else{const w=Math.min(innerWidth*.75,Math.max(320,innerWidth-e.clientX));document.body.style.setProperty('--dw',w+'px')}});
 g.addEventListener('pointerup',()=>{drag=false})}
document.body.appendChild($('#ed'));

/* ---------- BLITZ ---------- */
const POOL=ALLM.flatMap(M=>M.steps.filter(s=>s.cmd.length>6&&!s.start&&!/^(hive|pig|exit|exit;|quit;|hbase shell|list|status)$/.test(s.cmd)&&!/^(dump|describe|explain|illustrate) /i.test(s.cmd)).map(s=>({...s,mt:M.title,grp:(GROUPS.find(g=>g[2].includes(M.id))||['Other'])[0]})));
let bz={on:false};
function openBlitz(){clearInterval(bz.t);bz={on:false,filter:bz.filter||'all'};
 const picks=[['all','Everything'],...GROUPS.map(g=>[g[0],g[0]])];
 $('#bz').innerHTML=`<div class="bzstart"><h2>Ready?</h2><p>90 seconds, recall mode, no hints. Best score: <b>${P.best||0}</b></p><div class="bzpick" id="bzPick">${picks.map(([k,l])=>`<button data-f="${esc(k)}" class="${bz.filter===k?'on':''}">${esc(l)}</button>`).join('')}</div><button class="btn main" id="bzGo">Start Blitz</button></div>`;
 $$('#bzPick button').forEach(b=>b.onclick=()=>{bz.filter=b.dataset.f;$$('#bzPick button').forEach(x=>x.classList.toggle('on',x===b))});$('#bzGo').onclick=startBlitz}
function startBlitz(){const pool=POOL.filter(s=>bz.filter==='all'||s.grp===bz.filter);
 bz={...bz,on:true,left:90,score:0,miss:0,pool,q:null};
 $('#bz').innerHTML=`<div class="bzhead"><div class="bring" id="bzRing" style="--p:100"><span id="bzT">90</span></div><div class="stat" style="--c:var(--ok)"><b id="bzS">0</b>correct</div><div class="stat" style="--c:var(--bad)"><b id="bzM">0</b>skipped</div></div><div id="bzTask"></div><div id="bzTerm"></div><div class="ctl"><button class="main" id="bzCheck">Check ⏎</button><button id="bzSkip">Skip</button></div><div id="bzFb"></div>`;
 bz.term=makeTerm($('#bzTerm'),'blitz');bz.term.onEnter=bzCheck;$('#bzCheck').onclick=()=>bzCheck(bz.term.ta.value);$('#bzSkip').onclick=()=>{bz.miss++;$('#bzM').textContent=bz.miss;$('#bzFb').innerHTML=`<div class="msg hint">It was: <pre>${esc(bz.q.cmd)}</pre></div>`;nextQ()};
 nextQ();bz.t=setInterval(()=>{bz.left--;$('#bzT').textContent=bz.left;$('#bzRing').style.setProperty('--p',bz.left/90*100);if(bz.left<=0)endBlitz()},1000)}
function nextQ(){const q=bz.pool[Math.floor(Math.random()*bz.pool.length)];bz.q=q;
 $('#bzTask').innerHTML=`<div class="bztask"><small>${esc(q.mt)} · ${MNAME[q.m]||'Linux'}</small><h3>${esc(q.task)}</h3></div>`;
 bz.term.prompt(q.m==='hbase'?'hbase(main)> ':PROMPT[q.m]);bz.term.target=q.cmd;bz.term.showGhost=false;bz.term.set('');bz.term.focus()}
function bzCheck(v){if(!bz.on||!v.trim())return;const r=check(bz.q,v);
 if(r.ok){bz.score++;$('#bzS').textContent=bz.score;bz.term.good();$('#bzFb').innerHTML='<div class="msg ok">✓ Correct!</div>';addXP(5);nextQ()}
 else{bz.term.bad();if(r.probs)$('#bzFb').innerHTML=`<div class="msg bad"><ul>${r.probs.map(p=>`<li>${p}</li>`).join('')}</ul></div>`;else{const i=firstDiff(nq(v),bz.q.cmd);bz.term.diffAt=i;bz.term.paint();$('#bzFb').innerHTML=`<div class="msg bad">Check from character ${i+1}.</div>`}}}
function endBlitz(){clearInterval(bz.t);bz.on=false;const nb=bz.score>(P.best||0);if(nb){P.best=bz.score;save();confetti()}
 $('#bz').innerHTML=`<div class="done-card"><h3>${bz.score} correct</h3><p>${nb?'New best score! 🎉':'Best: '+(P.best||0)} · ${bz.miss} skipped</p><button class="btn main" id="bzAgain">Play again</button><a class="btn" href="#labs">Labs</a></div>`;$('#bzAgain').onclick=startBlitz}

/* ---------- PRACTICE HUB ---------- */
function renderPractice(tab){tab=tab||'cards';
 $('#prTabs').innerHTML=[['cards','Flashcards'],['quiz','Mixed quiz'],['mistakes','My mistakes'],['blitz','Command blitz']].map(([k,l])=>`<a href="#practice/${k}" class="${k===tab?'on':''}">${l}${k==='mistakes'?` (${Object.keys(PR.miss).length})`:''}</a>`).join('');
 const host=$('#prBody');clearInterval(bz.t);
 if(tab==='cards'){host.innerHTML=`<div class="filt" id="cFilt">${['all',...CH.map(c=>c.id)].map(k=>`<button data-k="${k}" class="${k==='all'?'on':''}">${k==='all'?'All chapters':'Ch '+chById(k).n+' · '+esc(chById(k).short)}</button>`).join('')}</div><div id="cHost"></div>`;
  const draw=k=>renderCards($('#cHost'),allCards().filter(c=>k==='all'||c.ch===k),k==='all'?'var(--ink)':chById(k).color);draw('all');
  $$('#cFilt button').forEach(b=>b.onclick=()=>{$$('#cFilt button').forEach(x=>x.classList.toggle('on',x===b));draw(b.dataset.k)})}
 if(tab==='quiz'){host.innerHTML=`<div class="qsetup"><h3>Build a quiz</h3><div class="filt" id="qFilt">${CH.map(c=>`<button data-k="${c.id}" class="on" style="--c:${c.color}">Ch ${c.n} · ${esc(c.short)}</button>`).join('')}</div><div class="row"><label>Questions <select id="qN"><option>10</option><option selected>20</option><option>40</option><option value="999">All</option></select></label><button class="btn main" id="qGo">Start quiz</button></div></div><div id="qHost"></div>`;
  $$('#qFilt button').forEach(b=>b.onclick=()=>b.classList.toggle('on'));
  $('#qGo').onclick=()=>{const chs=$$('#qFilt .on').map(b=>b.dataset.k);const n=+$('#qN').value;const qs=shuffle(allQ().filter(q=>chs.includes(q.ch))).slice(0,n);if(!qs.length)return;$('.qsetup').hidden=true;renderQuiz($('#qHost'),qs,{title:`Mixed quiz · ${qs.length} questions`,color:'var(--ink)',after:'<a class="btn" href="#practice/mistakes">Review my mistakes</a>'})}}
 if(tab==='mistakes'){const ids=Object.keys(PR.miss);const qs=allQ().filter(q=>ids.includes(q.id));
  host.innerHTML=qs.length?`<div class="mlist"><p>${qs.length} question${qs.length>1?'s':''} you got wrong. Retry them until the list is empty.</p><button class="btn main" id="mGo">Retry my mistakes</button><ol>${qs.map(q=>`<li><b>${esc(q.q)}</b><span>${esc(q.o[q.a])}</span><em>${esc(q.w)}</em></li>`).join('')}</ol></div><div id="mHost"></div>`:'<div class="done-card"><h3>No mistakes saved</h3><p>Wrong quiz answers appear here so you can retry them.</p><a class="btn main" href="#practice/quiz">Take a quiz</a></div>';
  $('#mGo')&&($('#mGo').onclick=()=>{$('.mlist').hidden=true;renderQuiz($('#mHost'),qs,{title:'Mistakes retry',color:'var(--co)'})})}
 if(tab==='blitz'){host.innerHTML='<div class="bz" id="bz"></div>';openBlitz()}}

/* ---------- MOCK EXAM ---------- */
let EX=null;
function renderExam(){clearInterval(EX&&EX.t);const hist=PR.exams.slice(-5).reverse();
 $('#exBody').innerHTML=`<div class="exintro"><div class="excard"><h3>How the real exam looks</h3><ul><li><b>${EXAM.mcq} MCQs</b> on the theory chapters</li><li><b>Practical: ${EXAM.practical} marks</b> on the lab commands</li><li>${esc(EXAM.room)} · ${esc(EXAM_AT.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}))} · 8:30–10:30</li></ul></div>
  <div class="excard"><h3>Start a mock</h3><p>Part A: 10 MCQs (random, all chapters). Part B: a 40-mark practical where you type the exact commands. The timer shows 2 hours.</p><div class="mockpick">${MOCKS.map(m=>`<button class="btn main" data-m="${m.id}">Full mock ${m.id}</button>`).join('')}</div><div class="mockpick"><button class="btn" data-x="mcq">Part A only (10 MCQs)</button>${MOCKS.map(m=>`<button class="btn" data-p="${m.id}">Practical ${m.id} only</button>`).join('')}</div></div>
  ${hist.length?`<div class="excard"><h3>Your last mocks</h3><table class="hist"><tr><th>Date</th><th>Mock</th><th>MCQ</th><th>Practical</th></tr>${hist.map(h=>`<tr><td>${new Date(h.at).toLocaleDateString('en-GB')}</td><td>${esc(h.id)}</td><td>${h.mcq??'–'}/10</td><td>${h.prac??'–'}/40</td></tr>`).join('')}</table></div>`:''}</div>`;
 $$('[data-m]').forEach(b=>b.onclick=()=>startExam(b.dataset.m,true,true));$$('[data-p]').forEach(b=>b.onclick=()=>startExam(b.dataset.p,false,true));$('[data-x="mcq"]').onclick=()=>startExam(null,true,false)}
function pickMCQ(){const by=CH.map(c=>shuffle(allQ().filter(q=>q.ch===c.id)));let out=by.map(a=>a[0]);const rest=shuffle(by.flatMap(a=>a.slice(1)));out=out.concat(rest.slice(0,EXAM.mcq-out.length));return shuffle(out)}
function startExam(mockId,mcq,prac){const M=MOCKS.find(m=>m.id===mockId);EX={id:mockId||'MCQ',M,mcq:mcq?pickMCQ():null,ans:{},prac:{},start:Date.now(),done:false};
 const tick=()=>{const s=Math.floor((Date.now()-EX.start)/1000);const left=7200-s;$('#exTimer').textContent=(left<0?'+':'')+fmtT(Math.abs(left));$('#exTimer').classList.toggle('late',left<0)};
 const parts=[];if(EX.mcq)parts.push(`<section class="exsec"><h2>Part A · Multiple choice <small>${EXAM.mcq} questions</small></h2>${EX.mcq.map((q,i)=>`<div class="exq" data-i="${i}"><h4><span>${i+1}</span>${esc(q.q)}</h4><div class="exopts">${shuffle(q.o.map((o,j)=>({o,j}))).map(({o,j})=>`<label><input type="radio" name="q${i}" value="${j}"><span>${esc(o)}</span></label>`).join('')}</div><div class="exfb"></div></div>`).join('')}</section>`);
 if(M)parts.push(`<section class="exsec"><h2>Part B · Practical <small>40 marks</small></h2><p class="mut">${esc(M.intro)} Type each command exactly as you would on the VM. You can try them in the lab machine first: <button class="btn" id="exSetup">Load this scenario into the lab machine</button></p>${M.qs.map((Q,qi)=>`<div class="pq"><h3>${esc(Q.h)}</h3>${Q.parts.map((pt,pi)=>`<div class="pp" data-k="${qi}-${pi}"><div class="pph"><span class="mk">${pt.mk} mark${pt.mk>1?'s':''}</span><span class="where">${MNAME[pt.m]||pt.m}</span>${esc(pt.t)}</div><textarea rows="2" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(pt.t)}" placeholder="${pt.m==='hbase'?'hbase>':pt.m==='hive'?'hive>':pt.m==='pig'?'grunt>':'$'} type the command"></textarea><div class="ppfb"></div></div>`).join('')}</div>`).join('')}</section>`);
 $('#exBody').innerHTML=`<div class="exbar"><b>${M?'Mock '+esc(M.id):'MCQ practice'}</b><span class="sp"></span><span class="timer" id="exTimer">2:00:00</span><button class="btn main" id="exSubmit">Submit and mark</button></div>${parts.join('')}<div class="exend"><button class="btn main" id="exSubmit2">Submit and mark</button></div>`;
 EX.t=setInterval(tick,1000);tick();
 $('#exSetup')&&($('#exSetup').onclick=()=>{ensureLab();LAB.quick('mock'+M.id);setDock(true);dk.print(QMSG['mock'+M.id],'s')});
 $('#exSubmit').onclick=$('#exSubmit2').onclick=markExam;window.scrollTo(0,0)}
function markExam(){if(!EX||EX.done)return;EX.done=true;clearInterval(EX.t);let mcq=null,prac=null,max=0;
 if(EX.mcq){mcq=0;EX.mcq.forEach((q,i)=>{const sel=$(`input[name="q${i}"]:checked`);const v=sel?+sel.value:null;const ok=v===q.a;if(ok)mcq++;else PR.miss[q.id]=1;const box=$(`.exq[data-i="${i}"]`);box.classList.add(ok?'right':'wrong');
   $$(`input[name="q${i}"]`).forEach(r=>{r.disabled=true;if(+r.value===q.a)r.parentElement.classList.add('ans')});box.querySelector('.exfb').innerHTML=`<div class="msg ${ok?'ok':'hint'}">${ok?'✓':'✗'} ${esc(q.w)}</div>`})}
 if(EX.M){prac=0;EX.M.qs.forEach((Q,qi)=>Q.parts.forEach((pt,pi)=>{const box=$(`.pp[data-k="${qi}-${pi}"]`);const v=box.querySelector('textarea').value.trim();const r=v?check(pt,v):{ok:false};max+=pt.mk;if(r.ok)prac+=pt.mk;box.classList.add(r.ok?'right':'wrong');box.querySelector('textarea').readOnly=true;
   box.querySelector('.ppfb').innerHTML=r.ok?`<div class="msg ok">✓ ${pt.mk}/${pt.mk}</div>`:`<div class="msg bad">✗ 0/${pt.mk}${r.probs?'<ul>'+r.probs.map(p=>`<li>${p}</li>`).join('')+'</ul>':''}<div>Model answer:</div><pre>${esc(pt.cmd)}</pre></div>`}))}
 savePR();PR.exams.push({at:Date.now(),id:EX.id,mcq,prac});savePR();
 const tot=(mcq??0)+(prac??0);if((mcq==null||mcq>=8)&&(prac==null||prac>=32))confetti();
 const res=`<div class="exres"><div><b>${mcq==null?'–':mcq}</b><span>MCQ / ${EXAM.mcq}</span></div><div><b>${prac==null?'–':prac}</b><span>Practical / 40</span></div><div><b>${fmtT((Date.now()-EX.start)/1000)}</b><span>time used</span></div><button class="btn main" onclick="renderExam()">Another mock</button></div>`;
 $('#exBody').insertAdjacentHTML('afterbegin',res);$$('#exSubmit,#exSubmit2').forEach(b=>b.disabled=true);window.scrollTo({top:0,behavior:RM?'auto':'smooth'})}

/* ---------- LAST-HOUR REVIEW ---------- */
const CHEAT=[
 ['HDFS & Linux','#3466d6',['hadoop fs -mkdir dir1','hadoop fs -put /home/cloudera/abc.txt dir1','hadoop fs -ls dir1','hadoop fs -cat dir1/abc.txt','hadoop fs -get dir1/abc.txt /home/cloudera/','hadoop fs -copyFromLocal abc.txt dir1','hadoop fs -cp / -mv / -rm / -rmr / -tail','sudo service zookeeper-server restart','sudo service hbase-master restart','sudo service hbase-regionserver restart','hadoop dfsadmin -safemode leave']],
 ['MapReduce (Python)','#ec5b52',['cat sample10.txt|python mapword.py','cat sample10.txt|python mapword.py|sort','cat sample10.txt|python mapword.py|sort|python wordred.py','python mapstore.py store1.txt|sort|python redstore.py']],
 ['Hive','#e09b00',['create database act;  use act;','create table t(id int, name string) row format delimited fields terminated by \',\';',"load data local inpath '/home/cloudera/employee.csv' into table employee;",'alter table t add columns (dept string);   alter table t rename to t2;','select dept, max(salary) from employee group by dept having count(*) > 1 order by dept;','… where salary between 3000 and 5000 / in (2000,4000) / like \'_a%\'','SELECT e1.id, d1.subject FROM employee e1 left outer join dept d1 on e1.id=d1.id;','PARTITIONED BY (dept STRING)   ·   SHOW PARTITIONS emp2;','SET hive.exec.dynamic.partition.mode = nonstrict;','INSERT OVERWRITE TABLE emp2 PARTITION (dept) SELECT id,name,year,salary,dept FROM emp2_raw;','SET hive.enforce.bucketing = true;  CLUSTERED BY (dept) INTO 4 BUCKETS','SELECT * FROM emp4 TABLESAMPLE(BUCKET 1 OUT OF 5 ON dept);']],
 ['Pig','#e4572e',['pig   ·   pig -x local',"employee = LOAD 'pigfolder/employee.txt' USING PigStorage(',') AS (id,name,dept,yoj,salary);",'dump employee;',"STORE employee INTO 'pigfolder/out' USING PigStorage(',');",'x = FOREACH employee GENERATE id, salary*0.5;',"x = FILTER employee BY dept == 'IT';",'g = GROUP employee BY dept;   c = FOREACH g GENERATE group, COUNT(employee.dept);','o = ORDER employee BY salary desc;   l = LIMIT employee 3;','j = JOIN student BY yoj LEFT OUTER, employee BY yoj;','SPLIT e INTO x IF salary > 2000, y IF salary < 6000;','describe / explain / illustrate x;']],
 ['HBase','#7656e8',["create 'student','personal'","put 'student','1','personal:name','Turki'","scan 'student'   ·   get 'student','1'","delete 'student','1','personal:city'   ·   deleteall 'student','1'","disable 'student'   ·   drop 'student'   ·   enable","alter 'student', {NAME => 'personal', VERSIONS => 5}","create 't', {NAME => 'f', COMPRESSION => 'GZ'}"]],
 ['Sqoop','#1f8a5b',['sqoop list-databases --connect jdbc:mysql://127.0.0.1 --username root --password cloudera','sqoop import --connect jdbc:mysql://127.0.0.1/bank1 --username root --password cloudera --table customer --m 1 --target-dir cust','… --where "customer_id>1001"   ·   … --hive-import --hive-table bank.customer',"sqoop export --connect jdbc:mysql://127.0.0.1/db1 --username root --password cloudera --table staff --export-dir exam --input-fields-terminated-by ','",'… --update-key id --update-mode allowinsert   (upsert)']]];
function renderReview(){$('#rvBody').innerHTML=`<div class="rvcols">${CH.map(c=>`<section class="rvch" style="--c:${c.color}"><h3><span>${c.n}</span>${esc(c.title)}</h3><ul>${c.cards.slice(0,8).map(([f,b])=>`<li><b>${esc(f)}</b> — ${esc(b)}</li>`).join('')}</ul></section>`).join('')}</div>
 <h2 class="rvh">Command sheet</h2><div class="rvcols">${CHEAT.map(([t,c,l])=>`<section class="rvch cmd" style="--c:${c}"><h3>${esc(t)}</h3><ul>${l.map(x=>`<li><code>${esc(x)}</code></li>`).join('')}</ul></section>`).join('')}</div>`}

/* ---------- ROUTER ---------- */
function route(){const h=decodeURIComponent(location.hash.slice(1))||'home';clearInterval(bz.t);clearInterval(window.__dt);const[a,b]=h.split('/');
 let v='home';if(a.startsWith('ch-'))v='chapter';else if(a.startsWith('m-'))v='mission';else if(['labs','sandbox','practice','exam','review','chapters'].includes(a))v=a;
 if(v==='chapters')v='home';
 $$('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+v));
 const navKey=v==='chapter'?'chapters':v==='mission'?'labs':v;$$('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.k===navKey));
 $('#menu').classList.remove('open');$('#menuBtn').setAttribute('aria-expanded','false');
 if(a!=='chapters')window.scrollTo(0,0);
 $('#dockBtn').hidden=v==='sandbox';if(v==='sandbox'&&!$('#dock').hidden)setDock(false);
 document.querySelectorAll('video').forEach(x=>{if(!x.closest('#v-chapter.on'))x.pause()});
 if(v==='home'){renderHome();if(a==='chapters')setTimeout(()=>$('#chapters').scrollIntoView({behavior:RM?'auto':'smooth'}),30)}
 if(v==='chapter')renderChapter(a.slice(3),b);if(v==='labs')renderLabs();if(v==='mission')openMission(a.slice(2));
 if(v==='sandbox'){openSandbox();setTimeout(()=>sb.focus(),80)}if(v==='practice')renderPractice(b);if(v==='exam')renderExam();if(v==='review')renderReview();
 document.title=(v==='chapter'&&curCh?`Ch ${curCh.n} · ${curCh.short} — `:v==='home'?'':(({labs:'Labs',sandbox:'Lab machine',practice:'Practice',exam:'Mock exam',review:'Last-hour review',mission:'Lab mission'})[v]+' — '))+'Big Data Exam Studio'}
$('#menuBtn').onclick=()=>{const o=$('#menu').classList.toggle('open');$('#menuBtn').setAttribute('aria-expanded',o)};
addEventListener('hashchange',route);paintXP();paintCountdown();route();
try{if(localStorage.getItem('bdx-dock')==='1'&&location.hash!=='#sandbox')setDock(true)}catch(e){}
window.__bdx={LAB,check,makeLab,ALLM,PR};
