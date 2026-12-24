(()=>{
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const paths={
 grid:'<path fill="currentColor" stroke="none" d="M3 3h7.5v7.5H3zm10.5 0H21v7.5h-7.5zM3 13.5h7.5V21H3zm10.5 0H21V21h-7.5z"/>',
 list:'<path d="M3 5h18M3 12h18M3 19h18"/>',
 bookmark:'<path d="M5.5 4a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 18.5 4v17l-6.5-4.5L5.5 21z"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
 filter:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.25"/><circle cx="15" cy="17" r="2.25"/>',
 cube:'<path d="m12 1.8 9 5.1v10.2l-9 5.1-9-5.1V6.9zM3 7l9 5 9-5m-9 5v10"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
 left:'<path d="m14.5 5-7 7 7 7"/>',right:'<path d="m9.5 5 7 7-7 7"/>',
 x:'<path d="M5 5l14 14m0-14L5 19"/>',plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',
 reset:'<path d="M4 9a8.5 8.5 0 1 1 .6 7M4 4v5h5"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6M3 15v6h6"/>',collapse:'<path d="M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6"/>',
 orbit:'<path d="M4 10Q0 15 9 17m5 0c11-1 9-8-.5-9m-5.5 2 3-2.5L8 5M12 3v18"/>',
 top:'<path d="M3 8 12 3l9 5-9 5zM3 12v4l9 5 9-5v-4m-9 4v5"/><path fill="currentColor" d="M3 8 12 3l9 5-9 5z"/>',
 front:'<path d="M3 7h13v13H3zM3 7l5-4h13v13l-5 4m0-13 5-4"/><path fill="currentColor" d="M4 8h11v11H4z"/>'
};
const svg=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
$$('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
let saved=new Set(),savedOnly=false,query='',page=24,filtered=[],layout='grid';
const data=window.exhibits, featured=data.filter(a=>a.featured).sort((a,b)=>a.featured-b.featured),dict=new Map(data.map(a=>[a.id,a]));
const media=(id,cover=false)=>{let f=id+(cover?'-cover.webp':'.svg');return window.pictures?.[f]||'./assets/'+f+(dict.get(id)?.converted?'?v=2':'')};
const storageKey='cive265-pavilionstudies-2026';
try{saved=new Set(JSON.parse(localStorage.getItem(storageKey)||'[]').filter(id=>dict.has(id)))}catch{}
let ft=0;
const byline=a=>'By '+a.author;
const searchText=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[-‐‑\s]+/g,' ').trim();
const searchable=new Map(data.map(a=>[a.id,[a.title,a.author,a.desc].map(searchText).join('\n')]));
function feature(n,animate=true){
 ft=(n+featured.length)%featured.length;
 let item=featured[ft],img=$('#heroImg');img.src=media(item.id,true);img.alt=item.title;
 $('#heroName').textContent=item.title;$('#heroAuthor').textContent=byline(item);
 $('#heroOpen').setAttribute('aria-label','View '+item.title+' by '+item.author+' in 3D');
 $('#position').innerHTML=String(ft+1).padStart(2,'0')+' <small>/ '+String(featured.length).padStart(2,'0')+'</small>';
 if(animate){img.classList.remove('enter');void img.offsetWidth;img.classList.add('enter')}
}
$('#prev').onclick=()=>feature(ft-1);$('#next').onclick=()=>feature(ft+1);
let start=0,move=0;
$('#heroOpen').addEventListener('touchstart',e=>{start=e.touches[0].clientX;move=0},{passive:true});
$('#heroOpen').addEventListener('touchend',e=>{move=e.changedTouches[0].clientX-start;if(Math.abs(move)>60){feature(ft+(move>0?-1:1));e.preventDefault()}},{passive:false});
for(let btn of ['#heroOpen','#heroTitle','#hero3d'])$(btn).onclick=()=>openWork(featured[ft],featured);
const press=(el,v)=>el.setAttribute('aria-pressed',String(v));
function updateSaved(){
 $('#savedCount').textContent=saved.size?'('+saved.size+')':'';
 $('#saved').classList.toggle('on',savedOnly);press($('#saved'),savedOnly);
 $('#saved').setAttribute('aria-label',savedOnly?'Show all works':'Saved works ('+saved.size+')');
 $$('.save').forEach(el=>{let id=el.dataset.save;press(el,saved.has(id));el.setAttribute('aria-label',(saved.has(id)?'Unsave ':'Save ')+dict.get(id).title)});
 if(current){press($('#keep'),saved.has(current.id));$('#keep').setAttribute('aria-label',saved.has(current.id)?'Unsave work':'Save work')}
}
function toggle(id){
 saved.has(id)?saved.delete(id):saved.add(id);
 try{localStorage.setItem(storageKey,JSON.stringify([...saved]))}catch{}
 if(savedOnly)draw(false);else updateSaved();
}
function jump(){document.getElementById('collection').scrollIntoView({behavior:'instant'})}
function reset(savedState=false){savedOnly=savedState;$('#q').value='';query='';$('#filters input[value=all]').checked=$('#filters input[value=curated]').checked=true;draw();setFilter(false)}
$('#saved').onclick=()=>{reset(!savedOnly);jump()};
$('#clear').onclick=()=>{reset();jump()};
$('nav a[href="#collection"]').onclick=()=>reset();$('.intro a').onclick=()=>reset();
$('#q').oninput=e=>{query=searchText(e.target.value);draw()};
function setFilter(show){$('#filters').hidden=!show;$('#filter').setAttribute('aria-expanded',String(show))}
$('#filter').onclick=()=>setFilter($('#filters').hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.sorter'))setFilter(false)});
$('#filters').onchange=()=>draw();$('#resetFilters').onclick=()=>reset(savedOnly);
function setLayout(value){layout=value;press($('#gridView'),value==='grid');press($('#listView'),value==='list');$('#works').classList.toggle('list',value==='list')}
$('#gridView').onclick=()=>setLayout('grid');$('#listView').onclick=()=>setLayout('list');
function card(a){
 let el=document.createElement('article');el.className='card';
 el.innerHTML='<button class="open"><span class="picture"><img loading="lazy" decoding="async" alt=""><span class="num"></span></span><span class="label"><span class="credit"><span class="title"></span><span class="byline"></span></span><span class="format"><i>'+svg(a.model?'cube':'image')+'</i>3D</span></span></button><button class="save"><i>'+svg('bookmark')+'</i></button>';
 el.querySelector('.byline').textContent=byline(a);
 el.querySelector('.title').textContent=a.title;el.querySelector('.num').textContent=a.id;
 let thumb=el.querySelector('img');
 if(filtered.indexOf(a)<6)thumb.loading='eager';
 thumb.src=media(a.id);
 el.querySelector('.open').onclick=()=>openWork(a,filtered);
 let save=el.querySelector('.save');save.dataset.save=a.id;save.onclick=()=>toggle(a.id);
 return el
}
function add(start=0){
 let fragment=document.createDocumentFragment();
 for(let a of filtered.slice(start,page))fragment.append(card(a));$('#works').append(fragment);
 $('#more').hidden=page>=filtered.length;$('#more span').textContent=Math.min(page,filtered.length)+' of '+filtered.length+' works';updateSaved()
}
function draw(restart=true){
 if(restart)page=24;
 let kind=$('input[name=kind]:checked').value,sort=$('input[name=sort]:checked').value;
 $('#filter b').hidden=kind==='all'&&sort==='curated';
 filtered=data.filter(a=>(!savedOnly||saved.has(a.id))&&(kind==='all'||kind==='focus'&&a.featured||kind==='original'&&a.original)&&(!query||a.id===query.replace(/^#/,'').padStart(3,'0')||searchable.get(a.id).includes(query)));
 if(sort==='alpha')filtered.sort((a,b)=>a.title.localeCompare(b.title,'en',{sensitivity:'base'}));
 $('#collectionName').textContent=savedOnly?'Saved works':'Collection';$('#count').textContent=filtered.length;
 $('#matches').textContent=filtered.length+(filtered.length===1?' work found':' works found');$('#empty').hidden=filtered.length>0;
 let blank=savedOnly&&!saved.size;$('#empty h3').textContent=blank?'No saved works yet':'No matching works';
 $('#empty p').textContent=blank?'Select the bookmark on any pavilion to keep it here.':'Try another title, student name, keyword or exhibit number.';
 $('#works').replaceChildren();add()
}
$('#loadmore').onclick=()=>{let old=page;page+=24;add(old);$('#works').children[old]?.querySelector('.open').focus({preventScroll:true});$('#works').children[old]?.scrollIntoView({block:'nearest'})};
let model=null,current=null,pool=[],seq=0,spin=false;
const blobs=new Map(),pending=new Map();
window.exhibitMesh=(id,str)=>{blobs.set(id,str);if(blobs.size>5)blobs.delete(blobs.keys().next().value);pending.get(id)?.(str);pending.delete(id)};
async function loadMesh(id){
 let b64=window.meshData?.[id]||blobs.get(id);
 if(!b64)b64=await new Promise((resolve,reject)=>{
   let node=document.createElement('script');pending.set(id,resolve);node.src='./assets/'+id+'.js';
   node.onload=()=>node.remove();node.onerror=()=>{pending.delete(id);node.remove();reject(Error('Mesh unavailable'))};document.head.append(node)
 });
 const binary=atob(b64),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function stop(){seq++;model?.dispose();model=null;spin=false;press($('#spin'),false)}
function changeMode(mode){model?.mode(mode);$$('#modes button').forEach(b=>press(b,b.dataset.mode===mode))}
function cycle(dir){let idx=pool.findIndex(a=>a.id===current.id);openWork(pool[(idx+dir+pool.length)%pool.length],pool)}
const dialog=$('#detail');
function expand(force){let big=dialog.classList.toggle('big',force);$('#expand i').innerHTML=svg(big?'collapse':'expand');$('#expand').setAttribute('aria-label',big?'Exit expanded view':'Expand view')}
async function openWork(a,selection){
 stop();const serial=seq;current=a;pool=selection.slice();updateSaved();
 if(location.protocol.startsWith('http')||location.protocol==='file:'){
  try{history.replaceState(null,'','#work-'+a.id)}catch{}
 }
 let preview=$('#preview'),canvas=$('#model'),compare=$('#compare');
 compare.hidden=true;compare.onclick=null;
 const original=a.submitted?'./assets/'+a.id+'-submitted.svg':'./assets/'+a.id+'-original.webp';
 $('#number').textContent='Exhibit '+a.id;$('#name').textContent=a.title;$('#author').textContent=byline(a);
 $('#medium').textContent=a.restored?'Interactive model · Reconstructed from submission':({glb:'Interactive model · Dynamo',stl:'Interactive model · STL',image:'Submitted design image',graph:'Submitted Dynamo graph'})[a.kind];
 $('#statement').hidden=!a.desc;$('#description').textContent=a.desc;
 $('#hint').textContent=a.model?'Preparing 3D view…':'';$('#viewtools').hidden=true;
 $('.through span').textContent=(pool.findIndex(x=>x.id===a.id)+1)+' / '+pool.length;
 $('#prevWork').disabled=$('#nextWork').disabled=pool.length<2;
 canvas.hidden=true;preview.hidden=false;preview.src=a.original?original:media(a.id,!!a.featured);preview.alt=a.title;
 if(!dialog.open){dialog.showModal();$('#back').focus({preventScroll:true})}
 $('.writing').scrollTop=0;
 if(!a.model)return;
 try{
  let buffer=await loadMesh(a.id);if(seq!==serial)return;
  canvas.hidden=false;
  model=window.createViewer(canvas,buffer,{yaw:a.yaw??32,pitch:a.pitch??23,background:'#f0f0ed'});
  preview.hidden=true;$('#viewtools').hidden=false;
  $('#hint').textContent='Drag to rotate  ·  Scroll to zoom  ·  Shift + drag to pan';
  $('#modes [data-mode=color]').hidden=a.kind==='stl';
  changeMode(a.kind==='stl'?'clay':'color');
  if(a.original){
   const label=$('#medium').textContent,help=$('#hint').textContent;
   function showOriginal(active){
    if(active)setSpin(false);
    preview.hidden=!active;canvas.hidden=active;$('#viewtools').hidden=active;
    $('#hint').textContent=active?'':help;
    $('#medium').textContent=active?'Submitted design image':label;
    compare.textContent=active?'View 3D model':'View original image';
   }
   compare.hidden=false;
   compare.onclick=()=>showOriginal(preview.hidden);
   showOriginal(false);
  }
 }catch(error){
  if(seq!==serial)return;
  preview.hidden=false;canvas.hidden=true;$('#viewtools').hidden=true;
  $('#medium').textContent='Model study · Still view';$('#hint').textContent='3D view unavailable. Showing the exhibition image.'
 }
}
$('#expand').onclick=()=>expand();$('#keep').onclick=()=>toggle(current.id);
$('#nextWork').onclick=()=>cycle(1);$('#prevWork').onclick=()=>cycle(-1);
$('#back').onclick=()=>{dialog.close();jump()};dialog.addEventListener('cancel',e=>{if(dialog.classList.contains('big')){e.preventDefault();expand(false)}});
dialog.onclose=()=>{stop();current=null;expand(false);if(location.hash.startsWith('#work-'))history.replaceState(null,'',location.pathname+location.search+'#collection')};
function setSpin(v){spin=v;press($('#spin'),spin);model?.spin(v)}
$('#spin').onclick=()=>setSpin(!spin);
for(let [button,action] of [['home','reset'],['front','front'],['plan','plan']])$('#'+button).onclick=()=>{setSpin(false);model?.[action]()};
$('#minus').onclick=()=>model?.zoom(.8);$('#plus').onclick=()=>model?.zoom(1.25);
$$('[data-mode]').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode));
$$('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
let nModels=data.filter(a=>a.model).length;
$('#stats').textContent='Explore '+data.length+' works, including '+nModels+' interactive models. Drag to turn a model, or switch to the top view to see how its parts fit together. Where available, select View original image to compare the model with the designer’s submission.';
$$('[data-about]').forEach(b=>b.onclick=()=>{$('#about').showModal();$('#about').scrollTop=0});
$('#about').onclick=e=>{let b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)e.currentTarget.close()};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('#filters').hidden){setFilter(false);$('#filter').focus()}
 if(e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='INPUT'||$('#about').open)return;
 let dir=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
 if(dialog.open){if(dir&&pool.length>1)cycle(dir);if(e.key==='+'||e.key==='=')model?.zoom(1.2);if(e.key==='-')model?.zoom(.83);return}
 if(dir&&$('#exhibition').getBoundingClientRect().bottom>innerHeight*.33)feature(ft+dir)
});
function fromLocation(){
 let a=dict.get(location.hash.replace(/^#work-/,''));
 if(a&&location.hash.startsWith('#work-'))openWork(a,data);
 else if(dialog.open)dialog.close()
}
addEventListener('hashchange',fromLocation);
feature(0,false);draw();fromLocation();
})();
