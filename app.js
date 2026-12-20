(()=>{
'use strict';
const {lessons,verses}=window.STUDY;
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storage={get(k){try{return localStorage.getItem('mark-study-'+k)}catch{return null}},set(k,v){try{localStorage.setItem('mark-study-'+k,v)}catch{}}};
const THEMES=['parchment','light','dark'];
const THEME_LABEL={parchment:'Parchment',light:'Light',dark:'Dark'};
const INPAGE=new Set(['teachingNotes','verseConnections','scriptureReference','chapterMap','main','lesson','start']);
let current=null,selected=null,hover=null,kind='all',reading=false,size=+(storage.get('size')||18);
let theme=storage.get('theme')||'parchment';
let scriptureHidden=storage.get('scripture')==='hidden';
let searchIndex=0,searchHits=[];
if(![16,18,20,22].includes(size) && ![17,19,21,23].includes(size)) size=18;
if([17,19,21,23].includes(size)) size=size-1;
if(!THEMES.includes(theme)) theme=theme==='dark'?'dark':'parchment';
applyTheme(theme);
document.documentElement.style.setProperty('--script-size',size+'px');

function applyTheme(next){
  theme=next;
  document.documentElement.dataset.theme=theme;
  document.body.classList.toggle('dark',theme==='dark');
  const btn=$('#theme');
  if(btn){btn.textContent=THEME_LABEL[theme];btn.setAttribute('aria-label','Reading theme: '+THEME_LABEL[theme]+'. Switch theme');}
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta) meta.content=theme==='dark'?'#1A1714':theme==='light'?'#FFFCF8':'#FAF6EE';
  storage.set('theme',theme);
}
function refsLabel(list){
  const groups=[];
  for(const ref of list){
    const m=ref.match(/^(.*) (\d+):(\d+)$/),prefix=m[1]+' '+m[2],n=+m[3],last=groups[groups.length-1];
    if(last&&last.prefix===prefix&&last.end===n-1) last.end=n;
    else groups.push({prefix,start:n,end:n});
  }
  return groups.map(g=>`${g.prefix}:${g.start}${g.end!==g.start?'–'+g.end:''}`).join('; ');
}
function expand(ref){
  const m=ref.match(/^(.*) (\d+):(\d+)(?:-(\d+))?$/),a=[];
  if(!m) return [];
  for(let i=+m[3];i<=+(m[4]||m[3]);i++) a.push(`${m[1]} ${m[2]}:${i}`);
  return a;
}
function hashId(){
  return decodeURIComponent(location.hash.slice(1)).split('/')[0];
}
function isHomeRoute(id=hashId()){
  return !id || id==='home' || id==='chapters' || /^chapter-\d+$/.test(id);
}
function lessonChapters(l){
  return [...new Set(l.scripture.filter(v=>v.startsWith('Mark ')).map(v=>v.split(' ')[1].split(':')[0]))];
}
function groupLabel(l){
  if(l.id==='overview') return 'Start here';
  const ch=lessonChapters(l)[0]||l.passage.split(' ')[1]?.split(':')[0];
  return ch?('Mark '+ch):'Lessons';
}
function fillChapterSelect(){
  const chapters=[...new Set(lessons.flatMap(lessonChapters))].sort((a,b)=>+a-+b);
  $('#chapter').innerHTML='<option value="all">All passages</option><option value="overview">Series overview</option>'+chapters.map(ch=>`<option value="${ch}">Mark ${ch}</option>`).join('');
}
function haystack(l){
  return [l.title,l.passage,l.summary,l.context,...l.refs,...(l.manuscript||[]),...l.scripture,...l.scripture.map(r=>verses[r]||''),...l.points.map(p=>p.title+' '+p.text)].join(' ');
}
function navigation(){
  const q=($('#search')?.value||'').trim().toLowerCase(),ch=$('#chapter').value;
  let group='',count=0,html='';
  lessons.forEach((l,i)=>{
    const chapters=lessonChapters(l);
    if(ch!=='all'&&(ch==='overview'?l.id!=='overview':l.id==='overview'||!chapters.includes(ch))) return;
    if(q&&!haystack(l).toLowerCase().includes(q)) return;
    const g=groupLabel(l);
    if(g!==group){html+=`<p class="group">${esc(g)}</p>`;group=g;}
    html+=`<a class="nav-lesson" href="#${l.id}" ${current?.id===l.id?'aria-current="page"':''}><span class="number">${String(i+1).padStart(2,'0')}</span><span><strong>${esc(l.title)}</strong><small>${esc(l.passage)}</small></span></a>`;
    count++;
  });
  $('#lessonNav').innerHTML=html;
  $('#noResults').hidden=count!==0;
}
function card(p,i){
  return `<section class="point-card ${p.kind}" data-point="${i}" aria-label="${esc(p.kind+': '+p.title)}"><button class="point-select" data-select="${i}" aria-pressed="false" aria-label="Highlight Scripture for ${esc(p.title)}"><span class="point-top"><span class="kind">${p.kind==='application'?'Application':'Teaching insight'}</span><span class="verse-link">${esc(refsLabel(p.verses))}</span></span><span class="point-title">${esc(p.title)}</span></button><p class="point-body" id="point-body-${i}">${esc(p.text)}</p><div class="point-bottom"><button class="show-verses" data-select="${i}">Show connected verses</button><button class="collapse" data-collapse="${i}" aria-expanded="true" aria-controls="point-body-${i}">Collapse</button></div></section>`;
}
function isStandaloneQuote(text){
  const t=text.trim();
  return t.length>24 && ((t.startsWith('“')&&t.endsWith('”'))||(t.startsWith('"')&&t.endsWith('"')));
}
function manuscript(l){
  const blocks=l.teachingBlocks||[];
  let html='',list=false,opened=false;
  const closeList=()=>{if(list){html+='</ul>';list=false;}};
  for(const block of blocks){
    const text=esc(block.text);
    if(block.type==='bullet'){if(!list){html+='<ul class="teaching-list">';list=true;}html+=`<li>${text}</li>`;continue;}
    closeList();
    if(block.type==='heading'){const tag=block.level===4?'h4':'h3';html+=`<${tag}>${text}</${tag}>`;}
    else if(block.type==='application') html+=`<aside class="manuscript-application"><span class="block-label">Application</span><p>${text}</p></aside>`;
    else if(block.type==='question') html+=`<aside class="teaching-prompt"><span class="block-label">Class discussion / teacher prompt</span><p>${text}</p></aside>`;
    else if(isStandaloneQuote(block.text)) html+=`<blockquote class="editorial-quote"><p>${text}</p></blockquote>`;
    else{
      const cls=!opened?' class="drop-cap"':'';
      opened=true;
      html+=`<p${cls}>${text}</p>`;
    }
  }
  closeList();
  const words=l.manuscript.join(' ').split(/\s+/).length;
  return `<section id="teachingNotes" class="teacher-manuscript" aria-label="Expanded teaching notes"><div class="teacher-heading"><span class="eyebrow">Teaching notes · for the teacher</span><span>${words} words · teaching outline</span></div><h2>Teaching notes</h2><p class="manuscript-intro">Follow the lesson in order. Explanations, discussion prompts, and applications are arranged for teaching.</p>${html}</section><div id="verseConnections" class="connections-heading"><span class="eyebrow">Quick reference</span><h2>Verse connections</h2><p>Use these concise connections to locate the supporting Scripture for the teaching above.</p></div>`;
}
function scriptureHtml(l){
  let lastBook='',scripture='';
  l.scripture.forEach(ref=>{
    const book=ref.split(':')[0];
    if(book!==lastBook){scripture+=`<p class="verse-heading">${esc(book)}</p>`;lastBook=book;}
    scripture+=`<button class="verse" data-verse="${esc(ref)}" aria-pressed="false" aria-label="${esc(ref)}: ${esc(verses[ref]||'')}. Show related teaching."><span class="vnum" aria-hidden="true">${ref.split(':')[1]}</span>${esc(verses[ref]||'')}</button>`;
  });
  return scripture;
}
function setNavCurrent(){
  const id=hashId();
  $$('.primary-nav a').forEach(a=>{
    const key=a.dataset.nav;
    const on=key==='home'?(isHomeRoute(id)&&id!=='chapters'):key==='chapters'&&id==='chapters';
    if(on) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
}
function closeDrawer(){
  $('#sidebar').hidden=true;
  $('#sidebar').classList.remove('open');
  $('#drawerScrim').hidden=true;
  $('#navToggle').setAttribute('aria-expanded','false');
  document.body.classList.remove('drawer-open');
}
function openDrawer(){
  $('#sidebar').hidden=false;
  $('#sidebar').classList.add('open');
  $('#drawerScrim').hidden=false;
  $('#navToggle').setAttribute('aria-expanded','true');
  document.body.classList.add('drawer-open');
  $('#search').focus();
}
function closeScripture(){
  document.body.classList.remove('scripture-open');
}
function renderHome(){
  current=null;selected=null;hover=null;
  document.title='The Gospel of Mark · A Study in Following Jesus';
  $('#home').hidden=false;
  $('#lesson').hidden=true;
  $('#lesson').innerHTML='';
  $('#scriptureFab').hidden=true;
  closeScripture();
  const byChapter={};
  lessons.forEach((l,i)=>{
    if(l.id==='overview') return;
    lessonChapters(l).forEach(ch=>{(byChapter[ch]||(byChapter[ch]=[])).push({l,i});});
  });
  $('#chapterGrid').innerHTML=Array.from({length:16},(_,n)=>{
    const ch=String(n+1),ready=!!byChapter[ch];
    const href=ready?`#chapter-${ch}`:'#chapters';
    return `<a class="chapter-tile ${ready?'is-ready':'is-soon'}" href="${href}" ${ready?'':'aria-disabled="true" tabindex="-1"'}><b>${ch}</b><span>${ready?(byChapter[ch].length+' lesson'+(byChapter[ch].length>1?'s':'')):'Soon'}</span></a>`;
  }).join('');
  let html='',group='';
  lessons.forEach((l,i)=>{
    const g=groupLabel(l);
    if(g!==group){
      if(group) html+='</section>';
      const anchor=l.id==='overview'?'start':('chapter-'+(lessonChapters(l)[0]||''));
      html+=`<section class="home-group" id="${anchor}"><h3>${esc(g)}</h3>`;
      group=g;
    }
    html+=`<a class="home-lesson" href="#${l.id}"><span class="num">${String(i+1).padStart(2,'0')}</span><span><strong>${esc(l.title)}</strong><small>${esc(l.passage)} · ${esc(l.summary)}</small></span><span class="go">Open</span></a>`;
  });
  if(group) html+='</section>';
  $('#homeIndex').innerHTML=html;
  navigation();
  setNavCurrent();
  closeDrawer();
  const id=hashId();
  if(id==='chapters') $('#chapterMap').scrollIntoView({block:'start'});
  else if(/^chapter-\d+$/.test(id)) document.getElementById(id)?.scrollIntoView({block:'start'});
}
function renderLesson(id){
  current=lessons.find(l=>l.id===id)||null;
  if(!current){location.hash='#home';return;}
  selected=null;hover=null;kind='all';
  const idx=lessons.indexOf(current);
  document.title=current.title+' · The Gospel of Mark';
  $('#home').hidden=true;
  $('#lesson').hidden=false;
  const prev=idx>0?lessons[idx-1]:null,next=idx<lessons.length-1?lessons[idx+1]:null;
  $('#lesson').innerHTML=`<nav class="lesson-switcher" aria-label="Lesson switcher">${prev?`<a href="#${prev.id}"><small>Previous</small>${esc(prev.title)}</a>`:'<span></span>'}<button type="button" id="openSwitcher" class="current"><small>Lesson ${String(idx+1).padStart(2,'0')} / ${lessons.length}</small>${esc(current.passage)}</button>${next?`<a href="#${next.id}"><small>Next</small>${esc(next.title)}</a>`:'<span></span>'}</nav>
  <header class="lesson-hero"><p class="kicker">Lesson ${String(idx+1).padStart(2,'0')} · ${esc(current.passage)}</p><h1>${esc(current.title)}</h1><p class="deck">${esc(current.summary)}</p><div class="ornament" aria-hidden="true"><span></span>✦ ✦ ✦<span></span></div></header>
  <nav class="teacher-jumps" aria-label="Within this lesson"><a href="#teachingNotes">Teaching notes</a><a href="#verseConnections">Verse connections</a><a href="#scriptureReference">Scripture</a></nav>
  <div class="lesson-tools"><span class="source-note">${esc(current.sourceTitle||'Book of Mark Series')}${current.pages?` · PDF pp. ${esc(current.pages)}`:''}${current.pdf?` · <a href="${esc(current.pdf)}" download>Teacher notes PDF</a>`:''}</span><div class="reader-tools"><button id="toggleScripture" type="button" aria-pressed="${!scriptureHidden}">${scriptureHidden?'Show Scripture':'Hide Scripture'}</button><button id="readingMode" type="button" aria-pressed="${reading}">${reading?'Show study notes':'Scripture only'}</button><button id="smaller" type="button" aria-label="Decrease Scripture text size">A−</button><button id="larger" type="button" aria-label="Increase Scripture text size">A+</button></div></div>
  <details class="context"><summary>Background &amp; context</summary><p>${esc(current.context)}</p></details>
  <div class="reading-layout ${scriptureHidden?'scripture-hidden':''}"><section class="notes-column" aria-label="Teaching notes">${manuscript(current)}<div class="filters" aria-label="Filter teaching notes"><button data-kind="all" aria-pressed="true">All notes</button><button data-kind="insight" aria-pressed="false">Insights</button><button data-kind="application" aria-pressed="false">Applications</button></div><div class="selection-status" role="status" aria-live="polite"><span id="selectionLabel">Each note is rooted in the text.</span><button id="clearSelection" hidden>Clear selection</button></div><div id="points">${current.points.map(card).join('')}</div><section class="xref"><h3>Scripture with Scripture</h3><p class="source-note">Cross-references from this lesson · tap to read</p>${current.refs.map(ref=>`<details><summary>${esc(ref)}</summary><blockquote>${expand(ref).map(r=>`<sup>${r.split(':')[1]}</sup>${esc(verses[r]||'')}`).join(' ')}</blockquote></details>`).join('')}</section></section>
  <aside id="scriptureReference" class="scripture-rail" aria-label="Scripture"><div class="scripture-rail-head"><div><p class="eyebrow">King James Version</p><h2>${esc(current.passage)}</h2></div><button id="closeScripture" class="icon-btn" type="button" aria-label="Close Scripture panel">×</button></div><div class="scripture-panel"><div class="scripture-heading"><span>${esc(current.passage)}</span><span>KJV</span></div>${scriptureHtml(current)}</div></aside></div>
  <nav class="lesson-pager" aria-label="Previous and next lessons">${prev?`<a href="#${prev.id}"><small>Previous lesson</small>${esc(prev.title)}</a>`:''}${next?`<a href="#${next.id}"><small>Next lesson</small>${esc(next.title)}</a>`:''}</nav>`;
  $('#lesson').classList.toggle('reading',reading);
  $('#scriptureFab').hidden=false;
  bindLesson();
  navigation();
  sizeButtons();
  setNavCurrent();
  closeDrawer();
  closeScripture();
  $$('.teacher-jumps a').forEach(a=>a.addEventListener('click',e=>{
    e.preventDefault();
    const target=a.getAttribute('href');
    if(target==='#scriptureReference' && window.matchMedia('(max-width:980px)').matches){document.body.classList.add('scripture-open');return;}
    document.querySelector(target)?.scrollIntoView({block:'start',behavior:'smooth'});
  }));
}
function render(){
  const id=hashId();
  if(INPAGE.has(id) && current) return;
  if(isHomeRoute(id)) renderHome();
  else renderLesson(id);
}
function activeRefs(state){return !state?[]:state.type==='point'?current.points[state.index].verses:[state.ref];}
function paint(){
  if(!current) return;
  const state=hover||selected,refs=activeRefs(state),matches=[];
  current.points.forEach((p,i)=>{if(refs.some(r=>p.verses.includes(r))) matches.push(i);});
  const allRefs=state?.type==='verse'?[state.ref]:refs;
  $$('.verse').forEach(el=>{
    const hit=allRefs.includes(el.dataset.verse);
    el.classList.toggle('connected',hit);
    el.classList.toggle('pinned',hit&&!!selected&&!hover);
    el.setAttribute('aria-pressed',String(!!selected&&activeRefs(selected).includes(el.dataset.verse)));
  });
  $$('.point-card').forEach(el=>{
    const i=+el.dataset.point,hit=matches.includes(i);
    el.classList.toggle('related',hit);
    const filtered=kind!=='all'&&current.points[i].kind!==kind;
    el.hidden=filtered||(selected?.type==='verse'&&!hover&&!hit);
    el.querySelector('.point-select').setAttribute('aria-pressed',String(selected?.type==='point'&&selected.index===i));
  });
  const clear=$('#clearSelection');
  if(!clear) return;
  clear.hidden=!selected;
  if(selected?.type==='verse') $('#selectionLabel').textContent=`${selected.ref} · ${matches.length} related ${matches.length===1?'note':'notes'}${matches.length?'':'. No direct note for this verse.'}`;
  else if(selected?.type==='point') $('#selectionLabel').textContent='Connected Scripture: '+refsLabel(current.points[selected.index].verses);
  else $('#selectionLabel').textContent='Each note is rooted in the text.';
}
function choose(state){
  const same=JSON.stringify(selected)===JSON.stringify(state);
  selected=same?null:state;hover=null;
  if(state.type==='verse'){kind='all';updateFilters();}
  paint();
  if(!selected) return;
  if(state.type==='point'){
    if(window.matchMedia('(max-width:980px)').matches) document.body.classList.add('scripture-open');
    const el=[...document.querySelectorAll('.verse')].find(e=>e.dataset.verse===current.points[state.index].verses[0]);
    el?.scrollIntoView({block:'nearest',behavior:'smooth'});
  }else{
    const first=document.querySelector('.point-card:not([hidden])');
    $$('.point-card:not([hidden])').forEach(cardEl=>{
      cardEl.querySelector('.point-body').hidden=false;
      const b=cardEl.querySelector('.collapse');
      b.setAttribute('aria-expanded','true');
      b.textContent='Collapse';
    });
    if(first) first.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
}
function updateFilters(){$$('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));}
function bindLesson(){
  $$('[data-select]').forEach(b=>{
    const state={type:'point',index:+b.dataset.select};
    b.addEventListener('click',()=>choose(state));
    b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=state;paint();}});
    b.addEventListener('pointerleave',()=>{hover=null;paint();});
    b.addEventListener('focus',()=>{hover=state;paint();});
    b.addEventListener('blur',()=>{hover=null;paint();});
  });
  $$('.verse').forEach(b=>{
    const state={type:'verse',ref:b.dataset.verse};
    b.addEventListener('click',()=>choose(state));
    b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=state;paint();}});
    b.addEventListener('pointerleave',()=>{hover=null;paint();});
    b.addEventListener('focus',()=>{hover=state;paint();});
    b.addEventListener('blur',()=>{hover=null;paint();});
  });
  $$('[data-kind]').forEach(b=>b.addEventListener('click',()=>{kind=b.dataset.kind;selected=null;hover=null;updateFilters();paint();}));
  $$('[data-collapse]').forEach(b=>b.addEventListener('click',()=>{
    const p=$('#point-body-'+b.dataset.collapse);
    p.hidden=!p.hidden;
    b.setAttribute('aria-expanded',String(!p.hidden));
    b.textContent=p.hidden?'Expand':'Collapse';
  }));
  $('#clearSelection').addEventListener('click',()=>{selected=null;hover=null;paint();});
  $('#readingMode').addEventListener('click',()=>{
    reading=!reading;
    $('#lesson').classList.toggle('reading',reading);
    $('#readingMode').setAttribute('aria-pressed',String(reading));
    $('#readingMode').textContent=reading?'Show study notes':'Scripture only';
    if(reading){
      scriptureHidden=false;
      $('.reading-layout')?.classList.remove('scripture-hidden');
    }
  });
  $('#toggleScripture').addEventListener('click',()=>{
    scriptureHidden=!scriptureHidden;
    storage.set('scripture',scriptureHidden?'hidden':'shown');
    $('.reading-layout')?.classList.toggle('scripture-hidden',scriptureHidden);
    $('#toggleScripture').setAttribute('aria-pressed',String(!scriptureHidden));
    $('#toggleScripture').textContent=scriptureHidden?'Show Scripture':'Hide Scripture';
  });
  $('#openSwitcher').addEventListener('click',openDrawer);
  $('#closeScripture').addEventListener('click',closeScripture);
  $('#smaller').addEventListener('click',()=>changeSize(-2));
  $('#larger').addEventListener('click',()=>changeSize(2));
}
function sizeButtons(){
  if(!$('#smaller')) return;
  $('#smaller').disabled=size<=16;
  $('#larger').disabled=size>=22;
}
function changeSize(delta){
  size=Math.max(16,Math.min(22,size+delta));
  document.documentElement.style.setProperty('--script-size',size+'px');
  storage.set('size',size);
  sizeButtons();
}
function snippet(text,q){
  const clean=text.replace(/\s+/g,' ').trim();
  const i=clean.toLowerCase().indexOf(q);
  if(i<0) return clean.slice(0,150)+(clean.length>150?'…':'');
  let start=Math.max(0,i-42);
  if(start>0){const space=clean.lastIndexOf(' ',start); if(space>=0) start=space+1;}
  let end=Math.min(clean.length,start+150);
  if(end<clean.length){const space=clean.indexOf(' ',end); if(space>0) end=space;}
  return (start?'…':'')+clean.slice(start,end)+(end<clean.length?'…':'');
}
function runSearch(q){
  q=q.trim().toLowerCase();
  const box=$('#searchResults');
  if(!q){
    searchHits=lessons.slice(0,8).map(l=>({lesson:l,why:l.passage,snippet:l.summary}));
  }else{
    searchHits=lessons.map(l=>{
      const title=l.title.toLowerCase(),passage=l.passage.toLowerCase(),hay=haystack(l);
      if(!hay.toLowerCase().includes(q) && !title.includes(q) && !passage.includes(q)) return null;
      let why='Teaching notes',snip=l.summary;
      if(title.includes(q)){why='Lesson title';snip=l.summary;}
      else if(passage.includes(q)||l.scripture.some(r=>r.toLowerCase().includes(q))){why='Scripture reference';snip=l.passage;}
      else{
        const note=(l.manuscript||[]).find(t=>t.toLowerCase().includes(q))||l.points.map(p=>p.title+' '+p.text).find(t=>t.toLowerCase().includes(q))||l.scripture.map(r=>verses[r]||'').find(t=>t.toLowerCase().includes(q))||hay;
        snip=note;
        if((l.scripture.map(r=>verses[r]||'').join(' ').toLowerCase().includes(q))) why='Scripture text';
      }
      const rank=(title.includes(q)?0:passage.includes(q)?1:2);
      return {lesson:l,why,snippet:snippet(snip,q),rank};
    }).filter(Boolean).sort((a,b)=>a.rank-b.rank||lessons.indexOf(a.lesson)-lessons.indexOf(b.lesson));
  }
  searchIndex=0;
  if(!searchHits.length){box.innerHTML='<p class="search-empty">No lessons match that search.</p>';return;}
  box.innerHTML=searchHits.map((hit,i)=>`<button class="search-result" type="button" role="option" data-hit="${i}" aria-selected="${i===0}"><strong>${esc(hit.lesson.title)}</strong><small>${esc(hit.lesson.passage)} · ${esc(hit.why)}</small><span>${esc(hit.snippet)}</span></button>`).join('');
}
function openSearch(){
  const dialog=$('#searchDialog');
  if(!dialog.open) dialog.showModal();
  $('#searchInput').value='';
  runSearch('');
  $('#searchInput').focus();
}
function moveSearch(delta){
  if(!searchHits.length) return;
  searchIndex=(searchIndex+delta+searchHits.length)%searchHits.length;
  $$('.search-result').forEach((el,i)=>el.setAttribute('aria-selected',String(i===searchIndex)));
  $$('.search-result')[searchIndex]?.scrollIntoView({block:'nearest'});
}
function chooseSearch(){
  const hit=searchHits[searchIndex];
  if(!hit) return;
  $('#searchDialog').close();
  location.hash='#'+hit.lesson.id;
}

fillChapterSelect();
$('#lessonNav').addEventListener('click',e=>{if(e.target.closest('a')) closeDrawer();});
$('#search').addEventListener('input',navigation);
$('#chapter').addEventListener('change',navigation);
$('#navToggle').addEventListener('click',()=>{$('#sidebar').hidden?openDrawer():closeDrawer();});
$('#closeDrawer').addEventListener('click',closeDrawer);
$('#drawerScrim').addEventListener('click',()=>{closeDrawer();closeScripture();});
$('#theme').addEventListener('click',()=>applyTheme(THEMES[(THEMES.indexOf(theme)+1)%THEMES.length]));
$('#print').addEventListener('click',()=>window.print());
$('#searchOpen').addEventListener('click',openSearch);
$('#scriptureFab').addEventListener('click',()=>document.body.classList.toggle('scripture-open'));
$('#searchInput').addEventListener('input',e=>runSearch(e.target.value));
$('#searchResults').addEventListener('click',e=>{
  const btn=e.target.closest('[data-hit]');
  if(!btn) return;
  searchIndex=+btn.dataset.hit;
  chooseSearch();
});
$('#searchDialog').addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){e.preventDefault();moveSearch(1);}
  if(e.key==='ArrowUp'){e.preventDefault();moveSearch(-1);}
  if(e.key==='Enter'){e.preventDefault();chooseSearch();}
});
const about=$('#aboutDialog');
$('#about').addEventListener('click',()=>about.showModal());
$('.close-dialog').addEventListener('click',()=>about.close());
about.addEventListener('click',e=>{if(e.target===about){const r=about.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) about.close();}});
window.addEventListener('hashchange',()=>{
  const id=hashId();
  if(INPAGE.has(id)) return;
  render();
  if(isHomeRoute(id) && id!=='chapters' && !/^chapter-\d+$/.test(id)) window.scrollTo({top:0});
  if(!isHomeRoute(id)){$('#lesson').focus({preventScroll:true});window.scrollTo({top:0});}
});
document.addEventListener('keydown',e=>{
  const typing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName);
  if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){e.preventDefault();openSearch();return;}
  if(e.key==='/'&&!typing&&!$('#searchDialog').open&&!about.open){e.preventDefault();openSearch();}
  if(e.key==='Escape'){
    selected=null;hover=null;paint();
    closeDrawer();closeScripture();
    if($('#searchDialog').open) $('#searchDialog').close();
  }
});
let printState;
window.addEventListener('beforeprint',()=>{
  printState={details:[...document.querySelectorAll('#lesson details')].map(d=>[d,d.open]),bodies:[...document.querySelectorAll('.point-body')].map(p=>[p,p.hidden])};
  printState.details.forEach(([d])=>d.open=true);
  printState.bodies.forEach(([p])=>p.hidden=false);
});
window.addEventListener('afterprint',()=>{
  printState?.details.forEach(([d,o])=>d.open=o);
  printState?.bodies.forEach(([p,h])=>p.hidden=h);
});
render();
})();
