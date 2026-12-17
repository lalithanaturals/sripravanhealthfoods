{
const VERSION='2.5.0',NEWS=['New bills start empty: search for an item to add it','Delete data backs everything up first','Send a bill PDF on WhatsApp','Due dates and overdue bills, switched on in Settings','Your signature on every bill','Today, Yesterday, This week and Last month in every period list','A menu on phones, and Delete data in Settings'];
const $=i=>document.getElementById(i),all=s=>[...document.querySelectorAll(s)],esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const num=v=>{const n=parseFloat(v);return isFinite(n)&&n>0?n:0},r2=n=>Math.round(n*100)/100,r4=n=>Math.round(n*1e4)/1e4,uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const money=n=>(r2(n)<0?'-':'')+'₹'+Math.abs(r2(n)).toLocaleString('en-IN',{minimumFractionDigits:r2(n)%1?2:0,maximumFractionDigits:2});
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),today=()=>iso(new Date);
const dmy=s=>String(s||'').split('-').reverse().join('-'),isDate=s=>/^\d{4}-\d\d-\d\d$/.test(s||'');
const fyY=s=>{const[y,m]=s.split('-');return +m>=4?+y:y-1},fy=s=>{const y=fyY(s);return String(y%100).padStart(2,'0')+'-'+String((y+1)%100).padStart(2,'0')};
const kgs=k=>{if(!k)return '';const w=Math.floor(k+1e-9),f={0:'',.25:'¼',.5:'½',.75:'¾'}[Math.round((k-w)*1000)/1000];return (f===undefined?String(Math.round(k*1000)/1000):(w||'')+f)+' kg'};
const ONE=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'],TEN=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
const say=n=>n<20?ONE[n]:n<100?(TEN[n/10|0]+' '+ONE[n%10]).trim():[[1e7,'Crore'],[1e5,'Lakh'],[1e3,'Thousand'],[100,'Hundred']].reduce((o,[v,w])=>o||(n>=v?(say(Math.floor(n/v))+' '+w+' '+say(n%v)).trim():''),'');
const words=t=>{const r=Math.floor(t+1e-9),p=Math.round((t-r)*100);return r||p?'Rupees '+(say(r)||'Zero')+(p?' and '+say(p)+' Paise':'')+' Only':''};

let db=null,dl=null,items=[],bills=[],pays=[],shop={},prefs={},custom={},saved={},mcp=null,loaded={},cur=null,tab='',onlyNeed=false,busy=false,stamped=null;
/* settings, with plain fallbacks */
const P=()=>({prefix:'INV',start:1,startFy:'',weight:false,discount:false,paid:true,motion:true,due:false,dueDays:15,...prefs});
const C=()=>({colour:'#6d2b66',cust:'',area:'',foot:'',areas:[],customers:[],extra:[],modes:['Cash','UPI','Bank transfer','Cheque'],...custom});
const FIELDS=[['title','Cash bill',1],['inv','Invoice no.'],['date','Date'],['due','Due date'],['cust','Customer name'],['area','Area',1],['addr','Address',1],['phone','Phone',1],['sno','S.No',1],['item','Item'],['rate','Rate',1],['kg','Weight',1],['qty','Qty'],['amt','Amount'],['disc','Discount'],['total','Total amount'],['paid','Received'],['bal','Balance'],['words','Amount in words',1],['sign','Signature',1]];
const LAB=Object.fromEntries(FIELDS),lab=k=>custom.labels?.[k]||LAB[k],vis=k=>!(custom.hide?.[k]??(k==='rate')),U=k=>k==='kg'?'kg':custom.units?.[k]||k;
const addDays=(d,n)=>{const[y,m,k]=d.split('-');return iso(new Date(+y,m-1,+k+n))};
const COLS={Plum:'#6d2b66',Maroon:'#7d1f2e',Blue:'#1f3f9c',Teal:'#0b5a5e',Black:'#2d2a2d'};
const moving=()=>P().motion&&!matchMedia('(prefers-reduced-motion:reduce)').matches;

const fresh=()=>({v:2,edit:null,date:null,due:null,cust:null,area:null,addr:null,phone:null,disc:'',extra:{},add:[],qty:{},lock:{}});
let draft=fresh();const KEY='cashbill-draft-v1',keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(draft))}catch{}};
const areaOf=n=>C().areas.find(a=>a.name===n),custOf=n=>C().customers.find(c=>same(c.name,n)),D=k=>draft[k]??(k==='cust'?C().cust:k==='area'?C().area:k==='date'?today():k==='due'?addDays(isDate(D('date'))?D('date'):today(),Math.round(num(P().dueDays))):(same(D('cust'),C().cust)&&areaOf(D('area'))?.[k])||custOf(D('cust'))?.[k]||'');

const same=(a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
/* pricing */
const loose=i=>i.by==='kg'&&!num(i.g),byKg=i=>loose(i)||(P().weight&&num(i.g)>0);
const round=n=>{n=r4(n);return shop.round==='none'?r2(n):shop.round==='near'?Math.round(n):Math.floor(n)};
const line=(i,q)=>{const kg=loose(i)?q:q*num(i.g)/1000;return {id:i.id,name:i.name,by:i.by,g:num(i.g),rate:num(i.rate),qty:q,kg:Math.round(kg*1000)/1000,amt:round(num(i.rate)*(i.by==='kg'?kg:q))}};
const unit=l=>loose(l)?'kg':U(l.by==='kg'?'pack':l.by),qtyText=l=>loose(l)?'loose':r2(l.qty)+' '+unit(l);
const whole=l=>loose(l)||Math.abs(l.qty-Math.round(l.qty))<.001;
const rateText=i=>(num(i.g)&&!loose(i)?(num(i.g)>=1000?num(i.g)/1000+' kg ':num(i.g)+' g ')+unit(i)+', ':'')+money(num(i.rate))+' per '+U(i.by);
const rows=()=>[...items.map(i=>draft.lock[i.id]?{...draft.lock[i.id],no:i.no}:i),...Object.values(draft.lock).filter(l=>!items.some(i=>i.id===l.id)).map(l=>({...l,no:''}))];
const hasDue=()=>P().due||!!(draft.edit&&draft.due);
const hasDisc=()=>P().discount||(draft.edit&&num(draft.disc)>0);
const calc=()=>{const ls=rows().filter(i=>num(draft.qty[i.id])).map(i=>line(i,num(draft.qty[i.id]))),sub=r2(ls.reduce((s,l)=>s+l.amt,0)),disc=hasDisc()?Math.min(num(draft.disc),sub):0;return{ls,sub,disc,total:r2(sub-disc)}};
/* invoice numbers: prefix / financial year of the bill date / 1, 2, 3 */
const nextSeq=(f,list=bills)=>Math.max(P().startFy===f?Math.max(1,Math.floor(num(P().start))||1):1,...list.filter(b=>b.fy===f).map(b=>(+b.seq||0)+1));
const invFor=(f,n)=>P().prefix+'/'+f+'/'+n;
const draftInv=()=>{const d=isDate(D('date'))?D('date'):today(),f=fy(d),was=bills.find(b=>b.id===draft.edit);return was&&was.fy===f?was.inv:invFor(f,nextSeq(f))};
/* payments */
const paysOf=b=>pays.filter(p=>p.bill===b.id),paid=b=>r2(paysOf(b).reduce((s,p)=>s+(+p.amt||0),0)),bal=b=>r2((+b.total||0)-paid(b)),stateOf=b=>bal(b)<=0?'Paid':paid(b)>0?'Part paid':'Unpaid',late=b=>!!b.due&&b.due<today()&&bal(b)>0,dueText=b=>!b.due||bal(b)<=0?'':late(b)?'Overdue, '+dmy(b.due):'Due '+dmy(b.due);

/* effects */
const tw=new Map,count=(id,to)=>{const e=$(id),from=tw.get(id)?.v??0;if(from===to||!moving()||document.hidden||!e.offsetParent){tw.set(id,{v:to});e.textContent=money(to);return}
 const me={v:from},t0=performance.now();tw.set(id,me);const f=t=>{if(tw.get(id)!==me)return;const k=Math.min(1,Math.max(0,(t-t0)/450));me.v=k<1?from+(to-from)*(1-(1-k)**3):to;e.textContent=money(k<1?Math.round(me.v):to);if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)};
const kick=(e,c)=>{e.classList.remove(c);void e.offsetWidth;e.classList.add(c)};
addEventListener('pointerdown',e=>{const b=e.target.closest?.('button');if(!b||b.disabled||!moving()||b.closest('.ch'))return;const r=b.getBoundingClientRect(),s=document.createElement('span');s.className='rip';s.style.left=e.clientX-r.left+'px';s.style.top=e.clientY-r.top+'px';b.append(s);setTimeout(()=>s.remove(),650)});

/* keyed lists: patch rows in place so typing is never interrupted */
const killed=new Set,sync=(box,list,make,patch)=>{const first=!box.dataset.up;if(list.length)box.dataset.up=1;const live=()=>[...box.children].filter(e=>e.dataset.id),old=new Map(live().map(e=>[e.dataset.id,e])),by=new Map;
 for(const x of list){let e=old.get(x.id);if(!e){e=make(x);e.dataset.id=x.id;box.append(e);if(!first&&moving())e.animate([{opacity:0,transform:'translateX(-16px)'},{opacity:1,transform:'none'}],{duration:350,easing:'ease-out'})}old.delete(x.id);by.set(x.id,e);patch(e,x)}
 old.forEach(e=>{if(killed.delete(e.dataset.id)&&moving()&&e.offsetParent){delete e.dataset.id;e.style.overflow='hidden';e.style.pointerEvents='none';e.animate([{height:e.offsetHeight+'px',opacity:1},{height:0,opacity:0,paddingBlock:0}],{duration:280,easing:'ease-in'}).onfinish=()=>e.remove()}else e.remove()});
 const act=document.activeElement;if(!(box.contains(act)&&act.matches('input:not([type=checkbox]),select'))){const l=live();if(list.some((x,n)=>l[n]!==by.get(x.id)))list.forEach(x=>box.append(by.get(x.id)))}};
const put=(e,v)=>{if(e!==document.activeElement&&e.value!==String(v??''))e.value=v??''};
const pick=(e,opts,v)=>{const h=opts.map(([a,b])=>`<option value="${esc(a)}">${esc(b)}</option>`).join('');if(e.dataset.h!==h){e.dataset.h=h;e.innerHTML=h}if(e!==document.activeElement||![...e.options].some(o=>o.value===e.value))e.value=v??''};

const look=()=>{const c=Object.values(COLS).includes(C().colour)?C().colour:COLS.Plum;document.documentElement.style.setProperty('--acc',c);document.documentElement.classList.toggle('still',!P().motion);$('brand').textContent=shop.name||'Billing';
 all('[data-l]').forEach(e=>e.textContent=lab(e.dataset.l));all('[data-v]').forEach(e=>e.hidden=!vis(e.dataset.v));
 const w=P().weight;$('hq').textContent=w?lab('kg')+' (kg)':lab('qty');$('hk').textContent=w?lab('qty'):lab('kg');
 all('select[data-f=by] option,#a-by option').forEach(o=>o.textContent=U(o.value))};

const drawTop=()=>{const inv=loaded.bills&&loaded.prefs?draftInv():'…';if($('inv').textContent!==inv){$('inv').textContent=inv;kick($('inv'),'flip')}
 $('b-h').textContent=draft.edit?'Editing this bill':'New bill';
 put($('date'),D('date'));$('duew').hidden=!hasDue();put($('duedate'),D('due'));put($('cust'),D('cust'));put($('addr'),D('addr'));put($('phone'),D('phone'));put($('disc'),draft.disc);
 K.area.set(D('area'));
 $('disw').hidden=!hasDisc();
 const ex=[...C().extra.filter(x=>x.label)];for(const[id,o]of Object.entries(draft.extra))if(o.old&&!ex.some(x=>x.id===id))ex.push({id,label:o.l,type:'text'});
 sync($('xtra'),ex.map(x=>({...x,id:x.id+'~'+x.type,k:x.id})),x=>{const l=document.createElement('label');l.innerHTML='<span></span>'+(`<input type="${x.type==='date'?'date':x.type==='number'?'number':'text'}" step="any" autocomplete="off">`);const i=l.lastElementChild;i.id='x-'+x.k;if(x.type==='list'){i.placeholder='Choose or add';const save=v=>{const o=C().extra.find(y=>y.id===x.k);draft.extra[x.k]={...draft.extra[x.k],l:o?.label||x.label,v};keep()};i._c=combo(i,{noun:'choice',items:()=>(C().extra.find(y=>y.id===x.k)?.opts||[]).map(v=>({v,t:v})),pick:save,add:v=>{save(v);const was=C().extra,o=was.find(y=>y.id===x.k);if(o)set('custom',{extra:was.map(y=>y.id===x.k?{...y,opts:[...(y.opts||[]),v]}:y)})}})}return l},
 (e,x)=>{e.firstElementChild.textContent=x.label;const v=draft.extra[x.k]?.v||'',i=e.lastElementChild;i._c?i._c.set(v):put(i,v)})};
let showAll=false,left=null;const drawLeft=()=>{const n=left?Object.keys(left.qty||{}).length:0;$('left').hidden=!n;if(n)$('left').firstElementChild.textContent=`You have an unfinished bill with ${n} ${n===1?'item':'items'}.`};
const padRows=()=>rows().filter(i=>showAll||num(draft.qty[i.id])||draft.add.includes(i.id));
const drawPad=()=>{const list=padRows();drawLeft();$('allb').hidden=!items.length;$('allb').textContent=showAll?'Show only added items':'Show all items';$('allb').setAttribute('aria-pressed',showAll);
 sync($('pad'),list,()=>{const d=document.createElement('div');d.className='row';d.innerHTML='<i></i><div><b></b><small></small><button class="rm" data-rm>Remove</button></div><div class="step"><button data-d="-1">−</button><input class="q" type="number" min="0" step="any" inputmode="decimal"><button data-d="1">+</button></div><button class="txt red" data-set hidden style="text-align:right">Set rate</button><span class="k num"></span><span class="a num"></span>';return d},
 (e,i)=>{const q=num(draft.qty[i.id]),ok=num(i.rate)>0,l=line(i,q),k=byKg(i);
  e.querySelector('i').textContent=i.no??'';e.querySelector('b').textContent=i.name;e.querySelector('small').textContent=ok?rateText(i):'No rate yet';
  const rm=e.querySelector('[data-rm]');rm.hidden=showAll;rm.setAttribute('aria-label','Remove '+i.name);e.querySelector('.step').hidden=!ok;e.querySelector('[data-set]').hidden=ok;
  const inp=e.querySelector('.q');inp.placeholder=k?'kg':unit(i);inp.setAttribute('aria-label',(k?lab('kg')+' in kg of ':lab('qty')+' of ')+i.name);put(inp,q?(k?l.kg:r4(q)):'');
  e.querySelectorAll('[data-d]').forEach(b=>b.setAttribute('aria-label',(b.dataset.d>0?'More ':'Less ')+i.name));
  const s=e.querySelector('.k');s.textContent=!q?'':P().weight?qtyText(l):!whole(l)?'Full '+unit(l)+'s only':kgs(l.kg)||unit(l);s.classList.toggle('bad',q>0&&!whole(l));s.hidden=!ok;
  const a=e.querySelector('.a'),t=q?money(l.amt):'';a.hidden=!ok;if(a.textContent!==t){a.textContent=t;if(t&&moving())kick(a,'bump')}
  e.classList.toggle('on',q>0&&ok)});drawTotal()};
const drawTotal=()=>{const c=calc();count('total',c.total);$('words').textContent=vis('words')?words(c.total):'';
 $('count').textContent=c.ls.length?c.ls.length+(c.ls.length>1?' items':' item')+' on this bill':'';
 $('save').textContent=draft.edit?'Save changes':'Save bill';$('clear').textContent=draft.edit?'Cancel edit':'Clear';
 $('padempty').hidden=padRows().length>0;if(loaded.items)$('padempty').textContent=items.length?'This bill is empty. Search for an item above to add it.':'No items yet. Type a name in the box above to add your first one.'};

const opts=['kg','pack','box','piece'].map(k=>`<option value="${k}">${k}</option>`).join('');$('a-by').innerHTML=opts;
const drawItems=()=>{const need=items.filter(i=>!num(i.rate)).length;if(!need)onlyNeed=false;
 $('need').hidden=!need;$('need').firstElementChild.textContent=need+(need>1?' items need a rate':' item needs a rate')+' before you can bill '+(need>1?'them.':'it.');
 $('needb').textContent=onlyNeed?'Show all items':'Show only these';$('needb').setAttribute('aria-pressed',onlyNeed);
 sync($('list'),items,i=>{const d=document.createElement('div');d.className='it';const id=esc(i.id);
  d.innerHTML=`<div><span class="t">No.</span><input id="n-${id}" data-f="no" type="number" min="1" inputmode="numeric"></div><div><span class="t">Item</span><input id="m-${id}" data-f="name"></div><div><span class="t">Rate is per</span><select id="y-${id}" data-f="by">${opts}</select></div><div><span class="t">Rate ₹</span><input id="r-${id}" data-f="rate" type="number" min="0" step="any" inputmode="decimal"></div><div><span class="t">Pack weight, g</span><input id="g-${id}" data-f="g" type="number" min="0" step="any" inputmode="decimal"></div><div class="num"><span class="t">One pack costs</span><span class="pp"></span></div><button class="x del">×</button>`;return d},
 (e,i)=>{for(const x of e.querySelectorAll('[data-f]')){put(x,i[x.dataset.f]||'');x.setAttribute('aria-label',{no:'Number of ',name:'Name of ',by:'Rate unit of ',rate:'Rate of ',g:'Pack weight in grams of '}[x.dataset.f]+i.name)}
  e.querySelector('.del').setAttribute('aria-label','Delete '+i.name);e.querySelector('.pp').textContent=!num(i.rate)?'–':loose(i)?'loose':money(i.by==='kg'?num(i.rate)*num(i.g)/1000:num(i.rate));
  e.classList.toggle('need',!num(i.rate));
  e.hidden=!e.contains(document.activeElement)&&onlyNeed&&!!num(i.rate)});
 $('listempty').hidden=items.length>0;if(loaded.items&&!items.length)$('listempty').textContent='No items yet. Add your first one above.'};

const billRow=()=>{const b=document.createElement('button');b.className='b';b.innerHTML='<span class="red"></span><span></span><span></span><span class="tag"></span><b class="num"></b>';return b};
const billFill=due=>(e,b)=>{const s=stateOf(b);[b.inv,dmy(b.date),[b.cust||'Cash customer',b.area].filter(Boolean).join(', '),s,money(due?bal(b):+b.total||0)].forEach((v,n)=>e.children[n].textContent=v);if(late(b))e.children[3].textContent='Overdue';e.children[3].className='tag '+(s==='Paid'?'Paid':'')};
/* search and add: one box used everywhere. combo(input,{items,pick,add,noun,none,free}) gives any input the list and the Add row */
const K={};let pop=null;
const shut=()=>{if(!pop)return;pop.el.remove();pop.e.setAttribute('aria-expanded','false');pop.e.removeAttribute('aria-activedescendant');pop=null};
const combo=(e,o)=>{e=typeof e==='string'?$(e):e;let typed=false,raw='',opts=[],hi=-1;e.classList.add('cb');for(const[k,v]of Object.entries({role:'combobox','aria-autocomplete':'list','aria-expanded':'false',autocomplete:'off',spellcheck:'false'}))e.setAttribute(k,v);
 const c={v:'',e,text:v=>v?(o.items().find(x=>x.v===v)?.t??v):o.none||'',set(v){c.v=v??'';if(document.activeElement!==e){const t=c.text(c.v);if(e.value!==t)e.value=t}}};
 const place=()=>{if(pop?.e!==e)return;const b=e.getBoundingClientRect(),vw=document.documentElement.clientWidth,w=Math.min(Math.max(b.width,260),vw-16),up=innerHeight-b.bottom<230&&b.top>innerHeight-b.bottom;Object.assign(pop.el.style,{width:w+'px',left:Math.max(8,Math.min(b.left,vw-w-8))+'px',top:up?'auto':b.bottom+5+'px',bottom:up?innerHeight-b.top+5+'px':'auto',maxHeight:Math.min(320,(up?b.top:innerHeight-b.bottom)-14)+'px'})};c.place=place;
 const mark=n=>{hi=n;if(!pop)return;[...pop.el.children].forEach((d,i)=>{d.classList.toggle('hi',i===n);if(d.dataset.i)d.setAttribute('aria-selected',i===n)});const d=pop.el.children[n];if(d?.id){e.setAttribute('aria-activedescendant',d.id);d.scrollIntoView({block:'nearest'})}else e.removeAttribute('aria-activedescendant')};
 const open=()=>{raw=e.value.trim();const q=typed?raw.toLowerCase():'',list=o.items(),hit=list.filter(x=>(x.t+' '+(x.s||'')).toLowerCase().includes(q)).sort((a,b)=>q?b.t.toLowerCase().startsWith(q)-a.t.toLowerCase().startsWith(q):0);
  opts=[...(o.none&&!q?[{v:'',t:o.none}]:[]),...hit.slice(0,60),...(q&&o.add&&!list.some(x=>same(x.t,raw))?[{add:1,t:o.say?o.say(raw):`Add ${o.noun} “${raw}”`}]:[])];
  if(pop?.e!==e){shut();const el=document.createElement('div');el.id='pop';el.setAttribute('role','listbox');(e.closest('dialog')||document.body).append(el);pop={el,e,c};el.onpointerdown=x=>x.preventDefault();el.onclick=x=>{const d=x.target.closest('[data-i]');if(d)take(opts[d.dataset.i])};e.setAttribute('aria-expanded','true')}
  pop.el.innerHTML=opts.map((x,i)=>`<div role="option" id="op-${i}" data-i="${i}" class="${x.add?'add':''}">${x.add?`<span>${esc(x.t)}</span>`:esc(x.t)+(x.s?`<small>${esc(x.s)}</small>`:'')}</div>`).join('')||`<p>${o.add?'Type a name to add it.':'Nothing found.'}</p>`;place();mark(q&&opts.length?0:-1)};
 const take=x=>{typed=false;shut();const n=raw;if(x.add){e.blur();c.set(c.v);o.add(n)}else{c.v=x.v;e.value=o.clear?'':x.t;e.blur();o.pick(x.v)}};
 e.addEventListener('focus',()=>{typed=false;e.select();open()});e.addEventListener('click',()=>{if(!pop)open()});
 e.addEventListener('input',()=>{typed=true;o.input?.(e.value);open()});
 e.addEventListener('keydown',x=>{if(x.key==='ArrowDown'||x.key==='ArrowUp'){x.preventDefault();if(pop?.e!==e)open();const n=opts.length;if(n)mark(x.key==='ArrowDown'?(hi+1)%n:(hi<=0?n:hi)-1)}else if(x.key==='Enter'){if(pop?.e===e){x.preventDefault();hi>=0?take(opts[hi]):e.blur()}}else if(x.key==='Escape'&&pop){x.preventDefault();x.stopPropagation();shut()}});
 e.addEventListener('blur',()=>{if(pop?.e===e)shut();if(!typed)return;typed=false;const t=e.value.trim(),m=o.items().find(x=>same(x.t,t));if(o.clear)return;if(m){c.v=m.v;o.pick(m.v)}else if(!t||o.free){c.v=t;o.pick(t)}c.set(c.v)});
 return c};
addEventListener('scroll',e=>{if(pop&&!(e.target instanceof Element&&pop.el.contains(e.target)))pop.c.place()},true);addEventListener('resize',()=>pop?.c.place());

/* lists used by the search boxes */
const names=()=>{const o=[];for(const n of [C().cust,...C().customers.map(c=>c.name),...bills.map(b=>b.cust)])if(n&&!o.some(x=>same(x,n)))o.push(n);return o.sort((a,b)=>a.localeCompare(b))};
const areaNames=()=>[...new Set([...C().areas.map(a=>a.name),...bills.map(b=>b.area)].filter(Boolean))];
const custItems=()=>names().map(n=>{const due=r2(bills.filter(b=>same(b.cust,n)).reduce((s,b)=>s+Math.max(0,bal(b)),0));return{v:n,t:n,s:due?money(due)+' to collect':''}}),areaItems=()=>areaNames().map(v=>({v,t:v,s:areaOf(v)?.addr||''})),modeItems=()=>C().modes.map(v=>({v,t:v}));
const itemItems=()=>items.map(i=>({v:i.id,t:i.name,s:num(i.rate)?rateText(i):'No rate yet'}));
const addTo=(key,label,row,undo)=>{if(!loaded.custom){toast('Still loading. Try again in a moment.');return false}set('custom',{[key]:[...C()[key],row]});toast(label+' added',()=>{set('custom',{[key]:C()[key].filter(x=>x!==row&&(!row.id||x.id!==row.id))});undo?.()});return true};
const addCust=(n,then,undo)=>{if(addTo('customers',n,{id:uid('c'),name:n,phone:'',contact:'',addr:''},undo))then(n)},addArea=(n,then,undo)=>{if(addTo('areas',n,{id:uid('a'),name:n,addr:'',phone:''},undo))then(n)},addMode=(n,then,undo)=>{if(addTo('modes',n,n,undo))then(n)};

/* bills and payments lists */
const PER=[['day','Today'],['yest','Yesterday'],['week','This week'],['month','This month'],['last','Last month'],['fy','This financial year'],['all','All dates'],['own','Choose dates']];for(const[k,v]of[['b','all'],['r','all'],['l','fy']]){$(k+'-per').innerHTML=PER.map(([a,t])=>`<option value="${a}">${t}</option>`).join('');$(k+'-per').value=v}
const range=(p,a,b)=>{const t=today(),y=+t.slice(0,4),m=+t.slice(5,7),d=+t.slice(8);return p==='fy'?[fyY(t)+'-04-01',fyY(t)+1+'-03-31']:p==='month'?[iso(new Date(y,m-1,1)),iso(new Date(y,m,0))]:p==='last'?[iso(new Date(y,m-2,1)),iso(new Date(y,m-1,0))]:p==='day'?[t,t]:p==='yest'?Array(2).fill(addDays(t,-1)):p==='week'?(()=>{const o=(new Date(y,m-1,d).getDay()+6)%7;return[addDays(t,-o),addDays(t,6-o)]})():p==='own'?[a,b]:['','']};
const inR=(d,[a,b])=>(!a||d>=a)&&(!b||d<=b),owed=l=>{const ns=[...new Set([...areaNames(),...l.map(b=>b.area||'No area')])];return ns.map(n=>[n,r2(l.filter(b=>(b.area||'No area')===n).reduce((s,b)=>s+Math.max(0,bal(b)),0))])};
const B={st:'all',q:'',sort:['date',-1],max:200,pick:false,sel:new Set},R={q:'',sort:['date',-1],max:200};
const itemsText=b=>b.lines.slice(0,2).map(l=>l.name).join(', ')+(b.lines.length>2?` +${b.lines.length-2} more`:'');
const BC=[['date','Date',b=>b.date+String(b.at).padStart(15,'0')],['area','Area',b=>b.area||''],['inv','Invoice no.',b=>(b.fy||'')+String(b.seq||0).padStart(7,'0')],['cust','Customer',b=>b.cust||''],['items','Items',itemsText],['total','Bill (+)',b=>+b.total||0,1],['paid','Paid (−)',paid,1],['bal','Balance',bal,1]];
const RC=[['date','Date',p=>p.date+String(p.at).padStart(15,'0')],['area','Area',p=>p.b.area||''],['inv','Invoice no.',p=>(p.b.fy||'')+String(p.b.seq||0).padStart(7,'0')],['cust','Customer',p=>p.b.cust||''],['mode','Paid by',p=>p.mode||''],['ref','Note',p=>p.ref||''],['amt','Amount',p=>+p.amt||0,1]];
const sorted=(l,cols,[k,d])=>{const f=cols.find(c=>c[0]===k)[2];return l.map(x=>[f(x),x]).sort((a,b)=>(typeof a[0]==='number'?a[0]-b[0]:String(a[0]).localeCompare(String(b[0])))*d).map(x=>x[1])};
const heads=(p,cols,S,redraw)=>{const t=$(p+'-th');if(!t.children.length){t.innerHTML=(p==='b'?'<span class="ckc"></span>':'')+cols.map(c=>`<button data-k="${c[0]}" class="${c[3]?'num':''}"></button>`).join('')+'<span class="num">Actions</span>';$(p+'-sort').innerHTML=cols.flatMap(c=>[-1,1].map(d=>`<option value="${c[0]},${d}">${c[1]}, ${c[0]==='date'?(d<0?'newest first':'oldest first'):c[3]?(d<0?'highest first':'lowest first'):d<0?'Z to A':'A to Z'}</option>`)).join('');
  t.onclick=e=>{const k=e.target.dataset.k;if(!k)return;S.sort=S.sort[0]===k?[k,-S.sort[1]]:[k,cols.find(c=>c[0]===k)[3]||k==='date'?-1:1];redraw()};$(p+'-sort').onchange=e=>{const[k,d]=e.target.value.split(',');S.sort=[k,+d];redraw()}}
 t.querySelectorAll('button').forEach(b=>{const c=cols.find(c=>c[0]===b.dataset.k),n=c[0]==='area'?lab('area'):c[1],on=S.sort[0]===c[0];b.textContent=n;b.className=(c[3]?'num ':'')+(on?S.sort[1]>0?'up':'dn':'');b.setAttribute('aria-label',`Sort by ${n}${on?S.sort[1]>0?', now lowest first':', now highest first':''}`)});$(p+'-sort').value=S.sort.join(',')};
const outCard=(id,title,l,sel,tap)=>{const tot=r2(l.reduce((s,x)=>s+x[1],0)),h=`<strong class="note">${title}</strong>`+l.map(([n,v])=>`<button data-a="${esc(n)}" aria-pressed="${sel===n}"><span>${esc(n)}</span><b class="num">${money(v)}</b></button>`).join('')+`<button class="all" data-a="" aria-pressed="false"><span>Total</span><b class="num">${money(tot)}</b></button>`,e=$(id);if(e.dataset.h!==h){e.dataset.h=h;e.innerHTML=h}e.onclick=x=>{const b=x.target.closest('[data-a]');if(b)tap(b.dataset.a===sel?'':b.dataset.a)}};
const inA=(b,a)=>!a||(b.area||'No area')===a,per=p=>range($(p+'-per').value,$(p+'-from').value,$(p+'-to').value);
const shown=()=>{const r=per('b'),q=B.q.trim().toLowerCase();return sorted(bills.filter(b=>(!K.bcust.v||same(b.cust,K.bcust.v))&&inA(b,K.barea.v)&&(!K.bitem.v||b.lines.some(l=>l.id===K.bitem.v))&&inR(b.date,r)&&(B.st==='all'||(B.st==='over'?late(b):(B.st==='Paid')===(stateOf(b)==='Paid')))&&(!q||[b.inv,b.cust,b.area,b.phone,...b.lines.map(l=>l.name)].join(' ').toLowerCase().includes(q))),BC,B.sort)};
const payRows=()=>{const r=per('r'),q=R.q.trim().toLowerCase();return sorted(pays.map(p=>({...p,b:bills.find(b=>b.id===p.bill)||{inv:p.inv,missing:1}})).filter(p=>(!K.rcust.v||same(p.b.cust,K.rcust.v))&&inA(p.b,K.rarea.v)&&(!K.rmode.v||p.mode===K.rmode.v)&&inR(p.date,r)&&(!q||[p.b.inv,p.b.cust,p.ref,p.mode].join(' ').toLowerCase().includes(q))),RC,R.sort)};
const PEN='<svg viewBox="0 0 24 24"><path d="m4 20 1-5L16 4l4 4L9 19zM14 6l4 4"/></svg>',BIN='<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
const digits=s=>{const d=String(s||'').replace(/\D/g,'');return d.length===10?'91'+d:d.length>10&&d.length<14?d.replace(/^0/,'91'):''};
const oneCust=()=>K.bcust.v||(new Set(bills.map(b=>String(b.cust||'').toLowerCase())).size===1?bills[0].cust:'');
const drawBills=()=>{if(!loaded.bills)return;const all0=shown(),s=all0.slice(0,B.max),cu=oneCust(),co=custOf(cu),ar=K.barea.v;
 for(const k of ['bcust','barea','bitem'])K[k].set(K[k].v);$('w-name').textContent=cu||'All customers';const ph=(same(cu,C().cust)&&areaOf(ar)?.phone)||co?.phone||'';
 $('w-info').textContent=cu?[co?.contact&&'Contact: '+co.contact,ph?'Phone: '+ph:same(cu,C().cust)&&!ar?'Choose an area to see its phone':'No phone saved'].filter(Boolean).join(', '):names().length+(names().length===1?' customer':' customers');
 const dg=cu&&digits(ph);$('w-call').hidden=$('w-wa').hidden=!dg;if(dg){$('w-call').href='tel:+'+dg;$('w-wa').href='https://wa.me/'+dg}$('b-edit').hidden=!cu;
 outCard('b-out','Outstanding',owed(bills.filter(b=>!K.bcust.v||same(b.cust,K.bcust.v))),ar,a=>{K.barea.set(a);drawBills()});
 $('b-st').querySelector('[data-st=over]').hidden=!bills.some(b=>b.due);$('b-st').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.st===B.st));document.querySelectorAll('.b-own').forEach(e=>e.hidden=$('b-per').value!=='own');
 $('b-reset').hidden=!(K.bcust.v||ar||K.bitem.v||B.q||B.st!=='all'||$('b-per').value!=='all');$('b-pick').textContent=B.pick?'Done selecting':'Select bills';$('b-pick').setAttribute('aria-pressed',B.pick);$('b-tb').classList.toggle('sel',B.pick);heads('b',BC,B,drawBills);
 sync($('blist'),s,()=>{const d=document.createElement('div');d.className='tr';d.innerHTML=`<span class="ckc"><input type="checkbox" class="ck"></span><span class="d"><i class="dot"></i><span></span></span><span></span><button class="open"></button><span class="wide"></span><span class="im"></span><span class="num" data-h="Bill"></span><span class="num" data-h="Paid"></span><span class="num ba" data-h="Balance"><span></span><small></small></span><span class="go"><button data-a="pay">Pay</button><button class="ic" data-a="edit">${PEN}</button><button class="ic" data-a="del">${BIN}</button></span>`;return d},
 (e,b)=>{const st=stateOf(b),k=e.children,p=paid(b);k[0].firstElementChild.checked=B.sel.has(b.id);k[0].firstElementChild.setAttribute('aria-label','Select '+b.inv);k[1].firstElementChild.className='dot '+st.split(' ')[0];k[1].lastElementChild.textContent=dmy(b.date);k[2].textContent=b.area||'–';k[3].textContent=b.inv;k[4].textContent=b.cust||'Cash customer';k[5].textContent=itemsText(b);k[6].textContent=money(+b.total||0);k[7].textContent=p?money(p):'–';k[8].firstElementChild.textContent=money(bal(b));k[8].className='num ba '+(st==='Paid'?'ok':'red');k[8].lastElementChild.textContent=[st,dueText(b)].filter(Boolean).join('. ');
  const[y,x,z]=k[9].children;y.disabled=st==='Paid';y.textContent=st==='Paid'?'Paid':'Pay';y.setAttribute('aria-label',(st==='Paid'?'Paid: ':'Record payment for ')+b.inv);x.setAttribute('aria-label','Edit '+b.inv);z.setAttribute('aria-label','Delete '+b.inv);e.classList.toggle('picked',B.pick&&B.sel.has(b.id))});
 $('b-more').hidden=all0.length<=B.max;$('b-xl').hidden=!dl||!all0.length;$('b-state').hidden=!dl||!bills.length;$('b-pick').hidden=!bills.length;
 const ch=bills.filter(b=>B.sel.has(b.id)),due=ch.filter(b=>bal(b)>0);$('selbar').hidden=!B.pick;$('sel-t').textContent=ch.length?`${ch.length} selected, ${money(due.reduce((a,b)=>a+bal(b),0))} to collect`:'Tap the bills you want';$('sel-pay').disabled=!due.length;$('sel-pdf').disabled=$('sel-del').disabled=!ch.length;$('sel-pdf').hidden=!dl;
 const sum=r2(all0.reduce((a,b)=>a+(+b.total||0),0));$('bempty').textContent=!bills.length?'No bills saved yet. The first one you save will show here.':!all0.length?'No bills match these filters.':`${all0.length} ${all0.length===1?'bill':'bills'}. Billed ${money(sum)}, received ${money(all0.reduce((a,b)=>a+paid(b),0))}, balance ${money(all0.reduce((a,b)=>a+Math.max(0,bal(b)),0))}.`};
const drawPays=()=>{if(!loaded.pays||!loaded.bills)return;const l=payRows(),s=l.slice(0,R.max);for(const k of ['rcust','rarea','rmode'])K[k].set(K[k].v);
 const ar=K.rarea.v;let base=l;if(ar){K.rarea.v='';base=payRows();K.rarea.v=ar}outCard('r-out','Received',[...new Set([...areaNames(),...base.map(p=>p.b.area||'No area')])].map(n=>[n,r2(base.filter(p=>(p.b.area||'No area')===n).reduce((a,p)=>a+(+p.amt||0),0))]),ar,a=>{K.rarea.set(a);drawPays()});
 document.querySelectorAll('.r-own').forEach(e=>e.hidden=$('r-per').value!=='own');$('r-reset').hidden=!(K.rcust.v||ar||K.rmode.v||R.q||$('r-per').value!=='all');heads('r',RC,R,drawPays);
 const due=bills.filter(b=>bal(b)>0);$('r-info').textContent=due.length?`${due.length} ${due.length===1?'bill is':'bills are'} waiting, ${money(due.reduce((a,b)=>a+bal(b),0))} to collect.`:bills.length?'Every bill is paid.':'';$('r-new').disabled=!due.length;
 sync($('rlist'),s,()=>{const d=document.createElement('div');d.className='tr';d.innerHTML=`<span class="d"></span><span></span><button class="open"></button><span class="wide"></span><span></span><span class="im"></span><span class="num ba ok" data-h="Amount"></span><span class="go"><button class="ic" data-a="edit">${PEN}</button><button class="ic" data-a="del">${BIN}</button></span>`;return d},(e,p)=>{const k=e.children;[dmy(p.date),p.b.area||'–',p.b.inv,p.b.cust||'Cash customer',p.mode||'–',p.ref||'',money(+p.amt||0)].forEach((v,n)=>k[n].textContent=v);k[2].disabled=!!p.b.missing;k[7].children[0].setAttribute('aria-label','Edit payment for '+p.b.inv);k[7].children[1].setAttribute('aria-label','Delete payment for '+p.b.inv)});
 $('r-more').hidden=l.length<=R.max;$('r-xl').hidden=!dl||!l.length;$('rempty').textContent=!pays.length?'No payments yet. Record one when a customer pays.':!l.length?'No payments match these filters.':`${l.length} ${l.length===1?'payment':'payments'}, ${money(l.reduce((a,p)=>a+(+p.amt||0),0))} received.`};

/* dashboard */
let chartKey='';
const drawHome=()=>{const t=today(),m=t.slice(0,7),S=(l,g)=>r2(l.reduce((a,b)=>a+g(b),0)),tot=b=>+b.total||0;
 count('h-due',S(bills,b=>Math.max(0,bal(b))));$('h-areas').innerHTML=owed(bills).map(([n,v])=>`<span>${esc(n)} <strong>${money(v)}</strong></span>`).join('');count('h-day',S(bills.filter(b=>b.date===t),tot));count('h-mon',S(bills.filter(b=>String(b.date).startsWith(m)),tot));count('h-rec',S(pays.filter(p=>String(p.date).startsWith(m)),p=>+p.amt||0));
 const hr=$('h-range').value,yr=hr==='year',pts=[];
 if(yr)for(let i=0;i<12;i++){const d=new Date(fyY(t),3+i,1),k=iso(d).slice(0,7),l=bills.filter(b=>String(b.date).startsWith(k));pts.push([d.toLocaleDateString('en-IN',{month:'short'}),d.toLocaleDateString('en-IN',{month:'long',year:'numeric'}),S(l,tot),l.length])}
 else{const[a,z]=hr==='days'?[addDays(t,-13),t]:range(hr);for(let k=a;k<=z;k=addDays(k,1)){const[y,mo,da]=k.split('-'),d=new Date(+y,mo-1,+da),l=bills.filter(b=>b.date===k);pts.push([hr==='week'?d.toLocaleDateString('en-IN',{weekday:'short'}):+da,d.toLocaleDateString('en-IN',{day:'numeric',month:'short'}),S(l,tot),l.length])}}
 const key=JSON.stringify(pts);if(key!==chartKey){chartKey=key;const mx=Math.max(...pts.map(p=>p[2]));
  $('chart').innerHTML=mx?`<div class="ch" data-max="${money(mx)}"><div id="tip" hidden></div>${pts.map((p,i)=>`<button style="--n:${i}" aria-label="${esc(p[1])}: ${money(p[2])}, ${p[3]} bills"><i style="--h:${p[2]?Math.max(2,p[2]/mx*100):0}%"></i></button>`).join('')}</div><div class="xl" aria-hidden="true">${pts.map((p,i)=>`<span${pts.length>14&&i%5?' style="visibility:hidden"':''}>${esc(p[0])}</span>`).join('')}</div><details><summary>See as a table</summary><table><tr><th>${yr?'Month':'Day'}</th><th>Bills</th><th>Sales</th></tr>${pts.map(p=>`<tr><td>${esc(p[1])}</td><td>${p[3]}</td><td>${money(p[2])}</td></tr>`).join('')}</table></details>`:`<p class="note" style="padding:60px 0">${loaded.bills?'No sales in this period yet. Save a bill and it shows here.':'Loading…'}</p>`;
  const show=e=>{const b=e.target.closest('.ch button'),tip=$('tip');if(!tip)return;if(!b)return tip.hidden=true;const bs=all('.ch button'),i=bs.indexOf(b),w=b.parentNode.offsetWidth;tip.textContent=`${pts[i][1]}: ${money(pts[i][2])}, ${pts[i][3]} ${pts[i][3]===1?'bill':'bills'}`;tip.hidden=false;const h=tip.offsetWidth/2;tip.style.left=Math.max(h,Math.min(w-h,b.offsetLeft+b.offsetWidth/2))+'px'};
  const c=$('chart');c.onpointerover=c.onfocusin=c.onclick=show;c.onpointerleave=()=>{if($('tip'))$('tip').hidden=true}}
 const by={};bills.filter(b=>b.fy===fy(t)).forEach(b=>b.lines.forEach(l=>{(by[l.id]??={n:l.name,a:0}).a+=+l.amt||0}));const top=Object.values(by).sort((a,b)=>b.a-a.a).slice(0,6),h=top.map(x=>`<div class="hb"><div><span>${esc(x.n)}</span><b class="num">${money(x.a)}</b></div><i style="--w:${x.a/top[0].a*100}%"></i></div>`).join('')||`<p class="note">${loaded.bills?'Your best selling items show here once you save bills.':'Loading…'}</p>`;
 if($('best').dataset.h!==h){$('best').dataset.h=h;$('best').innerHTML=h}
 const due=bills.filter(b=>bal(b)>0).sort((a,b)=>String(a.date).localeCompare(b.date)||a.at-b.at);sync($('due'),due.slice(0,8),billRow,billFill(1));
 $('duee').hidden=due.length>0&&due.length<=8;if(loaded.bills)$('duee').textContent=due.length>8?`And ${due.length-8} more in the Bills tab.`:bills.length?'Every bill is paid.':'No bills yet.'};

/* ledger */
const ledger=(cu=K.lcust.v,ar=K.larea.v,[from,to]=range($('l-per').value,$('l-from').value,$('l-to').value))=>{
 const bs=bills.filter(b=>(!cu||same(b.cust||'Cash customer',cu))&&(!ar||b.area===ar)),ids=new Map(bs.map(b=>[b.id,b]));
 const e=[...bs.map(b=>({date:b.date,o:0,at:b.at,t:'Bill '+b.inv,s:cu&&ar?'':[cu?'':b.cust||'Cash customer',ar?'':b.area].filter(Boolean).join(', '),dr:+b.total||0,cr:0})),...pays.filter(x=>ids.has(x.bill)).map(x=>({date:x.date,o:1,at:x.at,t:'Payment for '+ids.get(x.bill).inv,s:[x.mode,x.ref].filter(Boolean).join(', '),dr:0,cr:+x.amt||0}))].sort((a,b)=>String(a.date).localeCompare(b.date)||a.o-b.o||a.at-b.at);
 const open=r2(e.filter(x=>from&&x.date<from).reduce((s,x)=>s+x.dr-x.cr,0)),l=e.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to));let run=open;l.forEach(x=>x.bal=run=r2(run+x.dr-x.cr));
 return{cu,ar,from,to,open,l,dr:r2(l.reduce((s,x)=>s+x.dr,0)),cr:r2(l.reduce((s,x)=>s+x.cr,0)),end:run}};
const drawLedger=()=>{K.lcust.set(K.lcust.v);K.larea.set(K.larea.v);
 all('.own').forEach(e=>e.hidden=$('l-per').value!=='own');const g=ledger(),r=(a,b,s,x,y,z,c='')=>`<div class="l ${c}"><span>${a}</span><span>${esc(b)}${s?`<small>${esc(s)}</small>`:''}</span><span class="num">${x}</span><span class="num">${y}</span><span class="num">${z}</span></div>`;
 $('lrows').innerHTML=(g.from?r(dmy(g.from),'Opening balance','','','',money(g.open)):'')+g.l.map(x=>r(dmy(x.date),x.t,x.s,x.dr?money(x.dr):'',x.cr?money(x.cr):'',money(x.bal))).join('')+r('','Total','',money(g.dr),money(g.cr),money(g.end),'ft');
 $('l-pdf').hidden=!dl;$('l-pdf').disabled=!g.l.length&&!g.open;$('l-msg').textContent=!loaded.bills?'Loading…':g.l.length?'':'No bills or payments in this period.'};

/* customise and settings */
const drawFields=()=>{sync($('labs'),FIELDS.map(([id,d,h])=>({id,d,h})),x=>{const e=document.createElement('div');e.className='fr';e.innerHTML=`<span>${x.d}</span><input id="lb-${x.id}" aria-label="Name for ${x.d}" placeholder="${x.d}">${x.h?`<label class="sw"><input type="checkbox" role="switch" id="vs-${x.id}" aria-label="Show ${x.d}"><span>Show</span></label>`:'<span></span>'}`;return e},(e,x)=>{put(e.children[1],custom.labels?.[x.id]||'');if(x.h)$('vs-'+x.id)?$('vs-'+x.id).checked=vis(x.id):0});
 sync($('exs'),C().extra,x=>{const e=document.createElement('div');e.className='ar';const i=esc(x.id);e.innerHTML=`<label>Field name<input id="en-${i}" data-k="label"></label><label>Type<select id="et-${i}" data-k="type"><option value="text">Text</option><option value="number">Number</option><option value="date">Date</option><option value="list">Dropdown</option></select></label><button class="x" aria-label="Delete this field">×</button><label class="wide">Choices, separated by commas<input id="eo-${i}" data-k="opts"></label><label class="sw wide"><input type="checkbox" role="switch" id="ep-${i}" data-k="print"><span>Print on the bill</span></label>`;return e},
 (e,x)=>{put(e.querySelector('[data-k=label]'),x.label);put(e.querySelector('[data-k=type]'),x.type);put(e.querySelector('[data-k=opts]'),(x.opts||[]).join(', '));e.querySelector('[data-k=opts]').parentNode.hidden=x.type!=='list';e.querySelector('[data-k=print]').checked=x.print!==false});
 sync($('ars'),C().areas,x=>{const e=document.createElement('div');e.className='ar';const i=esc(x.id);e.innerHTML=`<label>Area<input id="an-${i}" data-k="name"></label><label>Phone<input id="ap-${i}" data-k="phone" inputmode="tel"></label><button class="x" aria-label="Delete this area">×</button><label class="wide">Address<input id="aa-${i}" data-k="addr"></label>`;return e},(e,x)=>e.querySelectorAll('[data-k]').forEach(i=>put(i,x[i.dataset.k])));
 put($('c-cust'),C().cust);K.carea.set(C().area);put($('c-modes'),C().modes.join(', '));for(const u of ['pack','box','piece'])put($('c-'+u),U(u));put($('c-foot'),C().foot);
 $('cols').innerHTML=Object.entries(COLS).map(([n,c])=>`<button style="background:${c}" data-c="${c}" aria-pressed="${C().colour===c}">${n}</button>`).join('');
 if(tab==='fields')sample()};
const sample=()=>{const ls=items.filter(i=>num(i.rate)).slice(0,6).map((i,n)=>line(i,n%3+2)),t=r2(ls.reduce((s,l)=>s+l.amt,0)),a=C().areas[0]||{};paint($('pv'),{inv:invFor(fy(today()),nextSeq(fy(today()))),date:today(),cust:C().cust||'Customer',area:a.name,addr:a.addr,phone:a.phone,extra:C().extra.filter(x=>x.label).map(x=>({l:x.label,v:x.type==='list'?x.opts?.[0]||'…':'…',p:x.print!==false})),lines:ls,disc:0,total:t})};
const drawSetup=()=>{drawBackup();for(const k of ['name','addr','cell'])put($('p-'+k),shop[k]);put($('p-round'),shop.round||'down');for(const k of ['weight','discount','paid','motion','due'])$('o-'+k).checked=!!P()[k];$('duedays').hidden=!P().due;put($('n-days'),P().dueDays);drawSign();
 const f=fy(today()),y=fyY(today())+1;put($('n-prefix'),P().prefix);put($('n-start'),P().startFy===f?P().start:1);$('n-fyl').textContent='First number in '+f;$('n-eg').textContent=loaded.bills?`Next bill: ${invFor(f,nextSeq(f))}. Bills dated from 1 April ${y} start at ${invFor(fy(y+'-04-01'),nextSeq(fy(y+'-04-01')))}.`:''};
const drawTab=()=>{({home:drawHome,bills:drawBills,payments:drawPays,ledger:drawLedger,items:drawItems,fields:drawFields,setup:drawSetup,view:drawView})[tab]?.();if(tab==='bill'){drawTop();drawPad()}};
const draw=()=>{look();drawTab()};

/* signature: stored as a small picture with the paper colour removed */
let sign='',signImg=null;const setSign=v=>{sign=v;signImg=null;if(v){const i=new Image;i.onload=()=>{if(sign===v){signImg=i;if(tab==='view')drawView();if(tab==='fields')sample();if(tab==='setup')drawSign()}};i.src=v}else if(tab==='view')drawView();if(tab==='setup')drawSign()};
const drawSign=()=>{$('g-box').hidden=$('g-del').hidden=!sign;if(sign&&$('g-img').src!==sign)$('g-img').src=sign};
const cleanSign=async f=>{const u=URL.createObjectURL(f);try{const i=new Image;await new Promise((ok,no)=>{i.onload=ok;i.onerror=no;i.src=u});const k=Math.min(1,900/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.width*k));c.height=Math.max(1,Math.round(i.height*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);
 const im=x.getImageData(0,0,c.width,c.height),d=im.data,W=c.width,H=c.height,lum=n=>d[n]*.3+d[n+1]*.59+d[n+2]*.11,N=24,bg=[];for(let gy=0;gy<N;gy++)for(let gx=0;gx<N;gx++){const l=[];for(let y=Math.floor(gy*H/N);y<(gy+1)*H/N;y+=2)for(let z=Math.floor(gx*W/N);z<(gx+1)*W/N;z+=2)if(z<W&&y<H)l.push(lum((y*W+z)*4));l.sort((a,b)=>a-b);bg.push(l[Math.floor(l.length*.85)]??255)}
 let x0=W,y0=H,x1=-1,y1=-1;for(let y=0;y<H;y++)for(let z=0;z<W;z++){const n=(y*W+z)*4,b=Math.max(60,bg[Math.min(N-1,Math.floor(y*N/H))*N+Math.min(N-1,Math.floor(z*N/W))]),a=Math.max(0,Math.min(1,(b*.86-lum(n))/(b*.3)));d[n+3]=Math.round(a*255);if(a>.35){if(z<x0)x0=z;if(z>x1)x1=z;if(y<y0)y0=y;if(y>y1)y1=y}}
 if(x1-x0<8||y1-y0<4)throw{msg:'No signature was found in this picture. Use dark ink on white paper.'};x.putImageData(im,0,0);const w=x1-x0+1,h=y1-y0+1;for(let m=Math.min(1,520/w,200/h);m>.1;m*=.8){const o=document.createElement('canvas');o.width=Math.ceil(w*m);o.height=Math.ceil(h*m);o.getContext('2d').drawImage(c,x0,y0,w,h,0,0,o.width,o.height);const v=o.toDataURL('image/png');if(v.length<15e4)return v}throw{}}finally{URL.revokeObjectURL(u)}};

/* paper: one painter for screen, image and PDF */
const pen=c=>{const x=c.getContext('2d'),A=C().colour,F=(s,w=400)=>x.font=`${w} ${s}px Archivo, Arial, sans-serif`;
 const T=(s,X,Y,col,al='left',max)=>{x.fillStyle=col;x.textAlign=al;s=String(s??'');if(max&&x.measureText(s).width>max){while(s&&x.measureText(s+'…').width>max)s=s.slice(0,-1);s+='…'}x.fillText(s,X,Y)};
 const L=(a,b,d,e,w=2)=>{x.strokeStyle=A;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(d,e);x.stroke()};
 const wrap=(s,max)=>{const o=[];let l='';for(const w of String(s||'').split(/\s+/).filter(Boolean)){if(l&&x.measureText(l+' '+w).width>max){o.push(l);l=w}else l=l?l+' '+w:w}if(l)o.push(l);return o};
 const head=(W,H,tag)=>{x.fillStyle='#fff';x.fillRect(0,0,W,H);x.strokeStyle=A;x.lineWidth=7;x.strokeRect(40,40,W-80,H-80);x.lineWidth=2;x.strokeRect(52,52,W-104,H-104);
  F(28,700);if(tag){const w=Math.min(x.measureText(tag).width,480)+44;T(tag,W/2,104,A,'center',480);x.strokeRect(W/2-w/2,70,w,48)}F(26,600);if(shop.cell)T('Cell : '+shop.cell,W-84,104,A,'right',300);
  let s=104;do x.font=`400 ${s}px Anton, Impact, sans-serif`;while(x.measureText(shop.name||'').width>W-170&&--s>30);T(shop.name,W/2,232,A,'center');F(30,500);T(shop.addr,W/2,286,A,'center',W-170);L(52,312,W-52,312)};
 return{x,A,F,T,L,wrap,head}};
const INK='#1f2a8c',where=b=>[b.addr&&b.area&&b.addr.toLowerCase().includes(b.area.toLowerCase())?'':b.area,b.addr].filter(Boolean).join(', ');
const paint=(c,b)=>{const W=1240,n=b.lines.length;c.width=W;const m=pen(c);m.F(30,600);
 const info=[];const add=(l,v)=>{if(v)m.wrap(v,W-190-m.x.measureText(l+' : ').width).forEach((s,i)=>info.push([i?'':l+' :',s,m.x.measureText(l+' : ').width]))};
 if(b.due)add(lab('due'),dmy(b.due));add(lab('cust'),b.cust||'Cash customer');if(vis('addr')||vis('area'))add(lab('addr'),where({area:vis('area')?b.area:'',addr:vis('addr')?b.addr:''}));if(vis('phone'))add(lab('phone'),b.phone);(b.extra||[]).filter(e=>e.p&&e.v).forEach(e=>add(e.l,e.type==='date'?dmy(e.v):e.v));
 m.F(26,500);const foot=m.wrap(C().foot,W-170),pd=P().paid&&b.id?paid(b):0,fh=(b.disc?60:0)+96+(pd?112:0)+(vis('words')?56:0)+foot.length*38+(vis('sign')?signImg?210:120:30)+70;
 const top=376+info.length*44+88,rh=Math.max(46,Math.min(62,(1754-top-fh)/Math.max(n,1))),H=Math.max(1754,Math.ceil(top+n*rh+fh));c.height=H;
 const {x,A,F,T,L,head}=m;head(W,H,vis('title')?lab('title').toUpperCase():'');
 F(30,500);T(lab('inv')+' :',84,366,A);const iw=x.measureText(lab('inv')+' : ').width;F(36,700);T(b.inv,84+iw+6,367,'#b92418');F(32,600);T(dmy(b.date),W-84,366,INK,'right');const dw=x.measureText(dmy(b.date)).width;F(30,500);T(lab('date')+' :',W-84-dw-12,366,A,'right');
 info.forEach(([l,v,w],i)=>{const y=414+i*44;F(30,500);T(l,84,y,A);F(30,600);T(v,84+w+8,y,INK)});
 const w={sno:100,rate:150,kg:150,qty:190,amt:220},cols=['sno','item','rate','kg','qty','amt'].filter(k=>['item','qty','amt'].includes(k)||vis(k)),iwid=W-104-cols.reduce((s,k)=>s+(w[k]||0),0);let X=52;const at=cols.map(k=>{const a=X;X+=w[k]||iwid;return[k,a,w[k]||iwid]});
 L(52,top-70,W-52,top-70);L(52,top-6,W-52,top-6);F(28,700);
 for(const[k,a,d]of at)k==='item'?T(lab(k),a+20,top-26,A,'left',d-30):k==='amt'?T(lab(k),W-76,top-26,A,'right',d-34):T(lab(k),a+d/2,top-26,A,'center',d-12);
 b.lines.forEach((l,i)=>{const y=top+i*rh+rh*.64;for(const[k,a,d]of at){if(k==='item'){F(29,500);T(l.name,a+20,y,A,'left',d-30)}else if(k==='sno'){F(29,500);T(i+1,a+d/2,y,A,'center')}else{F(31,600);k==='amt'?T(money(l.amt).slice(1),W-76,y,INK,'right'):T(k==='kg'?kgs(l.kg).replace(' kg','')||'–':k==='rate'?money(l.rate).slice(1):qtyText(l),a+d/2,y,INK,'center',d-12)}}
  x.globalAlpha=.25;L(52,top+(i+1)*rh-4,W-52,top+(i+1)*rh-4,1.5);x.globalAlpha=1});
 let y=H-fh;at.slice(1).forEach(([,a])=>L(a,top-70,a,y));L(52,y,W-52,y);const R=W-52-w.amt;
 if(b.disc){F(29,500);T(lab('disc'),R-30,y+42,A,'right');F(31,600);T('- '+money(b.disc).slice(1),W-76,y+42,INK,'right');y+=60;L(52,y,W-52,y)}
 F(34,700);T(lab('total').toUpperCase(),R-30,y+62,A,'right',760);F(42,700);T(money(b.total),W-76,y+64,INK,'right');L(R,y,R,y+96);y+=96;L(52,y,W-52,y);
 if(pd){for(const[k,v]of[['paid',pd],['bal',bal(b)]]){F(29,500);T(lab(k),R-30,y+40,A,'right');F(31,600);T(money(v),W-76,y+40,INK,'right');y+=56}L(52,y,W-52,y)}
 if(vis('words')){F(28,500);T(words(b.total),84,y+50,INK,'left',W-170);y+=56}F(26,500);foot.forEach(s=>{y+=38;T(s,84,y+8,A)});
 if(vis('sign')){if(signImg){const k=Math.min(340/signImg.width,120/signImg.height);x.drawImage(signImg,W-84-signImg.width*k,H-122-signImg.height*k,signImg.width*k,signImg.height*k)}F(28,600);T(lab('sign'),W-84,H-84,A,'right')}c.setAttribute('aria-label',text(b))};
const text=b=>[shop.name,`${lab('inv')} ${b.inv}, ${dmy(b.date)}`+(b.due?`, ${lab('due').toLowerCase()} ${dmy(b.due)}`:''),b.cust||'Cash customer',where(b),b.phone,...(b.extra||[]).filter(e=>e.p&&e.v).map(e=>e.l+': '+(e.type==='date'?dmy(e.v):e.v)),'',...b.lines.map((l,i)=>`${i+1}. ${l.name}: ${loose(l)?kgs(l.kg):qtyText(l)+(l.kg?' ('+kgs(l.kg)+')':'')} = ${money(l.amt)}`),'',b.disc?lab('disc')+': '+money(b.disc):null,lab('total')+': '+money(b.total),...(b.id&&paid(b)?[lab('paid')+': '+money(paid(b)),lab('bal')+': '+money(bal(b))]:[])].filter((v,i)=>v!=null&&(v!==''||i>3)).join('\n');
const ledgerPages=g=>{const W=1240,H=1754,out=[],cols=[70,220,700,880,1030],per=19,body=[...(g.from?[{date:g.from,t:'Opening balance',bal:g.open}]:[]),...g.l],N=Math.max(1,Math.ceil((body.length+1)/per));
 for(let p=0;p<N;p++){const c=document.createElement('canvas');c.width=W;c.height=H;const{x,A,F,T,L,head}=pen(c);head(W,H,'LEDGER');F(30,700);T([g.cu||'All customers',g.ar||'All areas'].join(', '),84,366,INK,'left',640);F(28,500);T(g.from||g.to?(g.from?dmy(g.from):'Start')+' to '+(g.to?dmy(g.to):dmy(today())):'All dates',W-84,366,A,'right');
  L(52,394,W-52,394);L(52,450,W-52,450);F(27,700);T('Date',cols[0],432,A);T('Details',cols[1],432,A);T('Billed',850,432,A,'right');T('Received',1010,432,A,'right');T('Balance',W-70,432,A,'right');
  let y=450;body.slice(p*per,(p+1)*per).forEach(r=>{F(26,500);T(dmy(r.date),cols[0],y+38,A);T(r.t,cols[1],y+(r.s?26:38),A,'left',520);if(r.s){F(21,400);T(r.s,cols[1],y+51,A,'left',520)}F(27,600);if(r.dr)T(money(r.dr).slice(1),850,y+38,INK,'right');if(r.cr)T(money(r.cr).slice(1),1010,y+38,INK,'right');T(money(r.bal).replace('₹',''),W-70,y+38,INK,'right');x.globalAlpha=.25;L(52,y+62,W-52,y+62,1.5);x.globalAlpha=1;y+=62});
  if(p===N-1){L(52,y,W-52,y);F(28,700);T('TOTAL',cols[1],y+40,A);T(money(g.dr).slice(1),850,y+40,INK,'right');T(money(g.cr).slice(1),1010,y+40,INK,'right');T(money(g.end),W-70,y+40,INK,'right');L(52,y+60,W-52,y+60)}
  F(24,500);T(`Page ${p+1} of ${N}`,W-84,H-76,A,'right');T('Printed on '+dmy(today()),84,H-76,A);out.push(c)}return out};
const pdf=(cs,w=420)=>{let o='%PDF-1.4\n',at=[];const add=s=>{at.push(o.length);o+=`${at.length} 0 obj\n${s}\nendobj\n`};add('<</Type/Catalog/Pages 2 0 R>>');add(`<</Type/Pages/Kids[${cs.map((_,i)=>3+i*3+' 0 R').join(' ')}]/Count ${cs.length}>>`);
 cs.forEach((c,i)=>{const j=atob(c.toDataURL('image/jpeg',.92).split(',')[1]),h=r2(w*c.height/c.width),q=`q ${w} 0 0 ${h} 0 0 cm /I Do Q`,n=3+i*3;add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Contents ${n+1} 0 R/Resources<</XObject<</I ${n+2} 0 R>>>>>>`);add(`<</Length ${q.length}>>stream\n${q}\nendstream`);add(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n${j}\nendstream`)});
 const xr=o.length,n=at.length+1;o+=`xref\n0 ${n}\n0000000000 65535 f \n`+at.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;return Uint8Array.from(o,c=>c.charCodeAt())};

const drawView=()=>{const b=cur&&bills.find(x=>x.id===cur.id)||cur;if(!b)return;cur=b;$('v-h').textContent=b.inv;$('v-pdf').hidden=$('v-img').hidden=!dl;paint($('cv'),b);$('v-wa').href='https://wa.me/'+digits(b.phone)+'?text='+encodeURIComponent(waText(b));
 const r=paid(b),q=bal(b);count('y-rec',r);count('y-bal',q);$('y-m').style.setProperty('--w',Math.min(100,b.total?r/b.total*100:100)+'%');
 sync($('plist'),paysOf(b).sort((a,c)=>String(a.date).localeCompare(c.date)||a.at-c.at),()=>{const d=document.createElement('div');d.className='pr';d.innerHTML='<span><span></span><small></small></span><b class="num"></b><button class="x">×</button>';return d},(e,p)=>{e.querySelector('span span').textContent=dmy(p.date);e.querySelector('small').textContent=[p.mode,p.ref].filter(Boolean).join(', ');e.querySelector('b').textContent=money(+p.amt||0);e.querySelector('.x').setAttribute('aria-label','Delete payment of '+money(+p.amt||0))});
 $('pay').hidden=q<=0;put($('y-amt'),$('y-amt').dataset.own?$('y-amt').value:q>0?q:'');if(!$('y-date').value)$('y-date').value=today();K.ymode.set(K.ymode.v||C().modes[0]);
 const done=q<=0&&loaded.pays;if(done&&stamped!==b.id&&moving())kick($('stamp'),'thud');stamped=done?b.id:stamped===b.id?null:stamped;$('stamp').hidden=!done};
const payReset=()=>{delete $('y-amt').dataset.own;$('y-amt').value='';$('y-date').value=today();$('y-ref').value='';$('y-msg').textContent=''};
const view=(b,feed)=>{cur=b;stamped=stateOf(b)==='Paid'?b.id:null;$('plist').innerHTML='';delete $('plist').dataset.up;$('v-msg').textContent='';payReset();show('view');scrollTo(0,0);if(feed&&moving())$('cv').animate([{transform:'translateY(-100%)'},{transform:'translateY(-62%)',offset:.35},{transform:'translateY(-58%)',offset:.45},{transform:'none'}],{duration:1400,easing:'cubic-bezier(.3,.6,.3,1)'})};
const fname=(s,e)=>String(s).replace(/[^\p{L}\p{M}\p{N}_-]+/gu,'-')+'.'+e;
const give=async(name,data,say)=>{try{await dl.save({filename:name,data});say('File ready.')}catch(e){say(e?.code==='declined'?'Download cancelled.':e?.code==='host_unavailable'?'This app cannot save files. Open the page in a browser to download.':'The file could not be saved. Please try again.')}};

const ink=()=>{const a=document.querySelector('nav a[aria-current]');if(a)$('ink').style.transform=`translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth})`};
const show=t=>{tab=t;for(const s of ['home','bill','bills','view','payments','ledger','items','fields','setup'])$('s-'+s).hidden=s!==t;all('nav a').forEach(a=>{const on=a.hash==='#'+(t==='view'?'bills':t);if(on){a.setAttribute('aria-current','page');const n=a.closest('nav');n.scrollTo({left:a.offsetLeft-n.clientWidth/2+a.offsetWidth/2,behavior:moving()?'smooth':'auto'})}else a.removeAttribute('aria-current')});ink();if(t==='home')chartKey='';drawTab()};
const go=t=>{if(location.hash==='#'+t)show(t);else location.hash=t;scrollTo(0,0)};
const route=()=>{const h=location.hash.slice(1);show(['bill','bills','payments','ledger','items','fields','setup'].includes(h)?h:'home')};
addEventListener('hashchange',route);addEventListener('resize',ink);all('nav a').forEach(a=>a.onclick=()=>{if(a.hash===location.hash)route()});all('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));

/* saving: one write at a time per record */
const chain={},fail=e=>e?.code==='quota_exceeded'?'Storage is full. Delete some old bills.':e?.code==='invalid_argument'?'You have view-only access, so this was not saved.':'Not saved. Check your connection and try again.';
const write=(p,d)=>{if(!db)return Promise.reject({});if(d===null)killed.add(p.split('/')[1]);const run=()=>d===null?db.doc(p).delete():db.doc(p).set(d);return chain[p]=(chain[p]||Promise.resolve()).catch(()=>{}).then(run)};
let tt;const toast=(m,undo)=>{const t=$('toast');t.hidden=true;void t.offsetWidth;t.hidden=false;t.firstElementChild.textContent=m;const b=t.lastElementChild;b.hidden=!undo;b.onclick=()=>{t.hidden=true;undo()};clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,undo?9000:4500)};
const body=({id,...d})=>d,status=m=>{$('status').hidden=!m;$('status').textContent=m||''},retry=f=>f().catch(x=>toast(fail(x)));

$('pad').oninput=e=>{const id=e.target.closest('.row')?.dataset.id;if(!id)return;if(!draft.add.includes(id))draft.add.push(id);const i=rows().find(i=>i.id===id),v=num(e.target.value),q=byKg(i)&&!loose(i)?r4(v*1000/num(i.g)):v;q?draft.qty[id]=q:delete draft.qty[id];$('msg').textContent='';keep();drawPad()};
$('pad').onclick=e=>{const r=e.target.closest('.row'),b=e.target.closest('button');if(!b||!r)return;const id=r.dataset.id;
 if('rm' in b.dataset){delete draft.qty[id];draft.add=draft.add.filter(x=>x!==id);$('msg').textContent='';keep();return drawPad()}
 if('set' in b.dataset){jumpItem(id);return}
 if(!draft.add.includes(id))draft.add.push(id);const i=rows().find(i=>i.id===id),v=Math.max(0,r4(num(draft.qty[id])+b.dataset.d*(loose(i)?.25:1)));v?draft.qty[id]=v:delete draft.qty[id];$('msg').textContent='';keep();drawPad()};
$('duedate').oninput=e=>{draft.due=isDate(e.target.value)?e.target.value:null;keep()};
for(const k of ['date','addr','phone','disc'])$(k).oninput=e=>{draft[k]=k==='date'&&!isDate(e.target.value)?null:e.target.value;$('msg').textContent='';keep();drawTop();drawTotal()};
$('xtra').oninput=e=>{if(e.target._c)return;const k=e.target.id.slice(2),x=C().extra.find(x=>x.id===k),o=draft.extra[k]||{};draft.extra[k]={...o,l:x?.label||o.l,v:e.target.value};keep()};
$('needb').onclick=()=>{onlyNeed=!onlyNeed;drawItems()};$('h-range').onchange=drawHome;
for(const k of ['per','from','to'])$('l-'+k).onchange=drawLedger;
const reset=()=>{showAll=false;draft=fresh();keep();$('msg').textContent='';$('find').value='';drawTop();drawPad()};
$('clear').onclick=()=>{const old=draft;reset();if(Object.keys(old.qty).length)toast(old.edit?'Edit cancelled':'Bill cleared',()=>{draft=old;keep();drawTop();drawPad()})};
const TAB=uid('t'),lock=async()=>{for(let i=0;i<12;i++){let a;try{a=await db.doc('locks/invoice').acquire({holder:TAB,ttlMs:4000})}catch{return}if(a.acquired)return;await new Promise(r=>setTimeout(r,450))}};
$('save').onclick=async()=>{if(busy)return;const c=calc(),m=t=>{$('msg').textContent=t};
 if(!db||!loaded.bills||!loaded.prefs)return m('Still connecting to your saved bills. Try again in a moment.');
 if(!c.ls.length)return m('Add at least one item first.');if(hasDue()&&D('due')<D('date'))return m('The due date is before the bill date.');
 if(c.ls.some(l=>!l.rate))return m('Set a rate for every item on this bill first.');
 const bad=c.ls.find(l=>!whole(l));if(bad)return m(P().weight?`${bad.name}: ${bad.kg} kg makes ${r2(bad.qty)} ${unit(bad)}s. Enter a weight that makes full ${unit(bad)}s of ${bad.g} g.`:`${bad.name}: enter full ${unit(bad)}s only.`);
 const was=bills.find(b=>b.id===draft.edit);if(draft.edit&&!was)return m('This bill was deleted. Cancel the edit and make a new bill.');
 busy=true;$('save').disabled=true;m('');const slow=setTimeout(()=>m('Still saving. Keep this page open.'),8000);
 try{const date=D('date'),f=fy(date),id=was?.id||uid('b');let seq=was?.seq,inv=was?.inv;
  if(!was||was.fy!==f){await lock();const s=await db.collection('bills').where('fy','==',f).get();seq=nextSeq(f,s.docs.map(x=>x.data()));inv=invFor(f,seq)}
  const extra=Object.entries(draft.extra).filter(([,o])=>o.v).map(([k,o])=>{const x=C().extra.find(x=>x.id===k);return{id:k,l:x?.label||o.l||'',v:o.v,type:x?.type||'text',p:x?x.print!==false:true}});
  const T=k=>String(D(k)||'').trim(),b={inv,fy:f,seq,date,due:hasDue()?D('due'):was?.due||'',cust:T('cust'),area:vis('area')?D('area')||'':was?.area||'',addr:vis('addr')?T('addr'):was?.addr||'',phone:vis('phone')?T('phone'):was?.phone||'',extra,lines:c.ls.map(l=>({...l,qty:loose(l)?l.qty:Math.round(l.qty)})),sub:c.sub,disc:c.disc,total:c.total,at:was?.at||Date.now()};
  await write('bills/'+id,b);reset();view({id,...b},true);$('v-msg').textContent=`Bill ${inv} saved.`}catch(e){m(fail(e))}finally{clearTimeout(slow);busy=false;$('save').disabled=false}};

$('list').onchange=async e=>{const r=e.target.closest('.it'),f=e.target.dataset.f,i=items.find(i=>i.id===r?.dataset.id);if(!i||!f)return;let v=e.target.value;
 if(f==='name'){v=v.trim();if(!v){e.target.value=i.name;return toast('An item needs a name.')}}else if(f!=='by'){if(v!==''&&!(parseFloat(v)>=0)){e.target.value=i[f]||'';return toast('Enter a number, 0 or more.')}v=num(v);if(f==='no'&&!v){e.target.value=i.no||'';return}}
 const n={...i,[f]:v};items=items.map(o=>o.id===i.id?n:o);order();drawItems();retry(()=>write('items/'+i.id,body(n)))};
$('list').addEventListener('focusout',()=>setTimeout(()=>tab==='items'&&drawItems(),150));
$('list').onclick=async e=>{const b=e.target.closest('.del');if(!b)return;const i=items.find(i=>i.id===b.closest('.it').dataset.id);if(!i)return;b.blur();
 retry(async()=>{await write('items/'+i.id,null);toast(i.name+' deleted',()=>retry(()=>write('items/'+i.id,body(i))))})};
$('add').onsubmit=async e=>{e.preventDefault();const name=$('a-name').value.trim(),m=t=>{$('a-msg').hidden=!t;$('a-msg').textContent=t};m('');if(!name)return;
 if(!loaded.items)return m('Still loading your items. Try again in a moment.');
 if(items.some(i=>same(i.name,name)))return m(name+' is already in the list.');
 const d={name,by:$('a-by').value,rate:num($('a-rate').value),g:num($('a-g').value),no:Math.max(0,...items.map(i=>+i.no||0))+1};
 try{await write('items/'+uid('i'),d);$('add').reset();$('a-name').focus();toast(name+' added')}catch(x){m(fail(x))}};
$('due').onclick=e=>{const b=bills.find(b=>b.id===e.target.closest('.b')?.dataset.id);if(b)view(b)};
$('v-new').onclick=()=>{if(draft.edit)reset();go('bill')};
$('v-pdf').onclick=()=>give(fname(cur.inv+(cur.cust?'-'+cur.cust:''),'pdf'),pdf([$('cv')]),t=>$('v-msg').textContent=t);
const waText=b=>[`${shop.name||'Bill'}`,`${lab('inv')} ${b.inv}, ${dmy(b.date)}`,`${lab('total')}: ${money(b.total)}`,paid(b)?`${lab('bal')}: ${money(Math.max(0,bal(b)))}`:'',b.due&&bal(b)>0?`${lab('due')}: ${dmy(b.due)}`:''].filter(Boolean).join('\n');
const onPhone=()=>matchMedia('(pointer:coarse)').matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
$('v-wa').onclick=e=>{const m=t=>$('v-msg').textContent=t,name=fname(cur.inv+(cur.cust?'-'+cur.cust:''),'pdf'),data=pdf([$('cv')]);let f=null;try{f=new File([data],name,{type:'application/pdf'});if(!onPhone()||!navigator.canShare?.({files:[f]}))f=null}catch{f=null}
 if(f){e.preventDefault();navigator.share({files:[f],title:cur.inv,text:waText(cur)}).then(()=>m('Shared.')).catch(x=>{if(x?.name!=='AbortError')give(name,data,t=>m(t==='File ready.'?'PDF downloaded. Attach it in WhatsApp.':t))});return}
 if(dl)give(name,data,t=>m(t==='File ready.'?'PDF downloaded. Attach it in the WhatsApp chat that opened.':t))};
$('v-img').onclick=()=>{const s=atob($('cv').toDataURL('image/png').split(',')[1]);give(fname(cur.inv+(cur.cust?'-'+cur.cust:''),'png'),Uint8Array.from(s,c=>c.charCodeAt()),t=>$('v-msg').textContent=t)};
$('l-pdf').onclick=()=>{const g=ledger();give(fname(['Ledger',g.cu||'All customers',g.ar,g.from,g.to].filter(Boolean).join('-'),'pdf'),pdf(ledgerPages(g),595),t=>$('l-msg').textContent=t)};
$('v-copy').onclick=async()=>{try{await navigator.clipboard.writeText(text(cur));$('v-msg').textContent='Copied. Paste it into WhatsApp or any message.'}catch{$('v-msg').textContent='Copying is blocked here.'}};
$('v-edit').onclick=()=>{const b=cur,old=draft;draft={...fresh(),edit:b.id,date:b.date,due:b.due||null,cust:b.cust||'',area:b.area||'',addr:b.addr||'',phone:b.phone||'',disc:b.disc||'',extra:Object.fromEntries((b.extra||[]).map(x=>[x.id,{l:x.l,v:x.v,old:1}])),qty:Object.fromEntries(b.lines.map(l=>[l.id,l.qty])),lock:Object.fromEntries(b.lines.map(l=>[l.id,{id:l.id,name:l.name,by:l.by,g:l.g,rate:l.rate}]))};
 keep();$('find').value='';go('bill');if(!old.edit&&Object.keys(old.qty).length)toast('Your unsaved bill was replaced',()=>{draft=old;keep();drawTop();drawPad()})};
$('v-del').onclick=()=>delBills([cur],()=>go('bills'));
$('y-amt').oninput=()=>{$('y-amt').dataset.own=1;$('y-msg').textContent=''};
$('pay').onsubmit=async e=>{e.preventDefault();if(busy||!cur)return;const a=r2(num($('y-amt').value)),q=bal(cur),m=t=>$('y-msg').textContent=t;if(!loaded.pays)return m('Still loading payments. Try again in a moment.');if(!a)return m('Enter the amount received.');if(a>q)return m('The balance on this bill is '+money(q)+'.');if(!isDate($('y-date').value))return m('Choose the payment date.');
 busy=true;try{await write('pays/'+uid('p'),{bill:cur.id,inv:cur.inv,date:$('y-date').value,amt:a,mode:K.ymode.v||C().modes[0],ref:$('y-ref').value.trim(),at:Date.now()});document.activeElement?.blur();payReset();drawView();toast(money(a)+' received')}catch(x){m(fail(x))}finally{busy=false}};
$('plist').onclick=e=>{const p=pays.find(p=>p.id===e.target.closest('.x')?.closest('.pr').dataset.id);if(p)retry(async()=>{await write('pays/'+p.id,null);toast('Payment of '+money(p.amt)+' deleted',()=>retry(()=>write('pays/'+p.id,body(p))))})};
const set=(doc,ch)=>{if(!loaded[doc]){toast('Still loading. Try again in a moment.');drawTab();return}let d;if(doc==='shop')d=shop={...shop,...ch};else if(doc==='prefs')d=prefs={...prefs,...ch};else d=custom={...custom,...ch};look();drawTab();retry(()=>write('settings/'+doc,d))};
for(const k of ['name','addr','cell','round'])$('p-'+k).onchange=e=>set('shop',{[k]:e.target.value.trim()});
$('n-days').onchange=e=>set('prefs',{dueDays:Math.min(365,Math.round(num(e.target.value)))});
for(const k of ['weight','discount','paid','motion','due'])$('o-'+k).onchange=e=>set('prefs',{[k]:e.target.checked});
$('n-prefix').onchange=e=>{const v=e.target.value.trim().replace(/\/+$/,'');if(!v){e.target.value=P().prefix;return toast('Enter the letters the number starts with.')}set('prefs',{prefix:v})};
$('n-start').onchange=e=>set('prefs',{start:Math.max(1,Math.floor(num(e.target.value))||1),startFy:fy(today())});
$('labs').onchange=e=>{const[a,k]=e.target.id.split('-');a==='vs'?set('custom',{hide:{...custom.hide,[k]:!e.target.checked}}):set('custom',{labels:{...custom.labels,[k]:e.target.value.trim()}})};
const list=v=>[...new Set(v.split(',').map(s=>s.trim()).filter(Boolean))];
const edits=(box,key)=>{$(box).onchange=e=>{const k=e.target.dataset.k,id=e.target.closest('.ar')?.dataset.id;if(!k||!id)return;let v=e.target.type==='checkbox'?e.target.checked:k==='opts'?list(e.target.value):e.target.value.trim();const a=C()[key],o=a.find(x=>x.id===id),ch={[key]:a.map(x=>x.id===id?{...x,[k]:v}:x)};if(key==='areas'&&k==='name'){if(a.some(x=>x.id!==id&&same(x.name,v))){e.target.value=o.name;return toast(v+' is already in the list.')}if(C().area===o.name&&o.name)ch.area=v}set('custom',ch)};
 $(box).onclick=e=>{const id=e.target.closest('.x')?.closest('.ar').dataset.id;if(!id)return;const a=C()[key],o=a.find(x=>x.id===id),was=C().area;set('custom',{[key]:a.filter(x=>x.id!==id),...(key==='areas'&&was===o.name?{area:''}:{})});toast((o.label||o.name||'Row')+' deleted',()=>set('custom',{[key]:[...C()[key],o],...(key==='areas'?{area:was}:{})}))}};
edits('exs','extra');edits('ars','areas');
$('ex-add').onclick=()=>{const id=uid('x');set('custom',{extra:[...C().extra,{id,label:'',type:'text',opts:[],print:true}]});setTimeout(()=>$('en-'+id)?.focus(),50)};
$('ar-add').onclick=()=>{const id=uid('a');set('custom',{areas:[...C().areas,{id,name:'',addr:'',phone:''}]});setTimeout(()=>$('an-'+id)?.focus(),50)};
$('c-cust').onchange=e=>set('custom',{cust:e.target.value.trim()});$('c-foot').onchange=e=>set('custom',{foot:e.target.value.trim()});
$('c-modes').onchange=e=>{const v=list(e.target.value);if(!v.length){e.target.value=C().modes.join(', ');return toast('Keep at least one payment type.')}set('custom',{modes:v})};
for(const u of ['pack','box','piece'])$('c-'+u).onchange=e=>set('custom',{units:{...custom.units,[u]:e.target.value.trim()||u}});
$('cols').onclick=e=>{const c=e.target.closest('[data-c]')?.dataset.c;if(c)set('custom',{colour:c})};

/* backup to the Google Sheet named in settings/backup. Rows are written first and old rows cleared after, so a failed run never empties the sheet */
const stamp=t=>new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});
const drawBackup=()=>{const ok=/^[\w-]{20,}$/.test(saved.sheet||''),n=saved.at?[...bills,...pays].filter(x=>x.at>saved.at).length:0;$('k-go').hidden=!ok||!mcp;$('k-open').hidden=!ok;if(ok)$('k-open').href='https://docs.google.com/spreadsheets/d/'+saved.sheet+'/edit';
 $('k-info').textContent=!ok?'No backup sheet is set up yet.':(saved.at?'Last backup: '+stamp(saved.at)+'.':'No backup yet.')+(n?` ${n} new ${n===1?'bill or payment':'bills or payments'} since then.`:'')+(mcp?'':' Backing up is not available in this view.')};
const backupTabs=async at=>{const t=v=>v===undefined||v===null||v===''?'':"'"+v,day=v=>isDate(v)?v:t(v),inv=p=>bills.find(b=>b.id===p.bill),raw=[];
 for(const c of ['items','bills','pays','settings'])for(const d of (await db.collection(c).get()).docs)if(d.id!=='backup'&&d.id!=='sign')raw.push([t(c+'/'+d.id),t(JSON.stringify(d.data()))]);
 return[['Bills',[['Invoice no','Date','Customer','Area','Phone','Address','Discount','Bill total','Received','Balance','Status'],...[...bills].sort((a,b)=>a.at-b.at).map(b=>[t(b.inv),day(b.date),t(b.cust),t(b.area),t(b.phone),t(b.addr),+b.disc||0,+b.total||0,paid(b),bal(b),stateOf(b)])]],
 ['Items sold',[['Invoice no','Date','Customer','Area','Item','Qty','Unit','Weight kg','Rate','Rate per','Amount'],...[...bills].sort((a,b)=>a.at-b.at).flatMap(b=>b.lines.map(l=>[t(b.inv),day(b.date),t(b.cust),t(b.area),t(l.name),l.qty,t(unit(l)),l.kg||0,l.rate,t(U(l.by)),l.amt]))]],
 ['Payments',[['Date','Invoice no','Customer','Area','Paid by','Note','Amount'],...[...pays].sort((a,b)=>a.at-b.at).map(p=>[day(p.date),t(p.inv),t(inv(p)?.cust),t(inv(p)?.area),t(p.mode),t(p.ref),+p.amt||0])]],
 ['Item rates',[['No','Item','Rate per','Rate','Pack weight g'],...items.map(i=>[+i.no||'',t(i.name),t(U(i.by)),num(i.rate)||'',num(i.g)||''])]],
 ['Customers',[['Type','Name','Contact','Phone','Address'],...names().map(n=>{const c=custOf(n)||{};return['Customer',t(n),t(c.contact),t(c.phone),t(c.addr)]}),...C().areas.map(a=>['Area',t(a.name),'',t(a.phone),t(a.addr)])]],
 ['Restore data',[['Record','Data'],...raw]],['Summary',[[t(stamp(at))]],'B2']]};
const backupJson=async()=>{const docs={};for(const c of ['items','bills','pays','settings'])for(const d of (await db.collection(c).get()).docs)if(c!=='settings'||!['backup','app'].includes(d.id))docs[c+'/'+d.id]=d.data();return JSON.stringify({kind:'billing-backup',version:VERSION,at:Date.now(),docs})};
$('k-file').onclick=async()=>{const m=t=>{$('k-msg').textContent=t;$('k-msg').className=''};if(!db||!dl)return m('Downloads are not available here.');m('Preparing the file…');try{await give('Billing-backup-'+today()+'.json',await backupJson(),m)}catch(e){m('The file could not be made. Check your connection and try again.')}};
const colOf=n=>String.fromCharCode(64+n);
const mcpSay=e=>({server_not_connected:'Google Sheets is not connected. Connect it in Claude under Settings, Connectors, then try again.',needs_reauth:'Google Sheets needs you to sign in again. Reconnect it in Claude under Settings, Connectors.',approval_required:'The backup needs your approval. Press Back up now again and choose Allow.',not_in_manifest:'Google Sheets is not allowed for this app. Allow it when Claude asks.',selection_required:'You have more than one Google Sheets connection. Choose one when Claude asks.',blocked_by_policy:'Google Sheets is not available to this app.',tool_error:'Google Sheets refused the backup. Check that the sheet still exists and its tab names are unchanged.'}[e?.code]||(e?.code==='held_export'&&e.message)||'The backup did not finish. Check your connection and try again.');
$('k-go').onclick=async()=>{const b=$('k-go'),m=(t,c)=>{$('k-msg').textContent=t;$('k-msg').className=c||''};if(!['items','bills','pays','shop','prefs','custom'].every(k=>loaded[k]))return m('Still loading your data. Try again in a moment.','red');
 b.disabled=true;b.textContent='Backing up…';m('');const call=(n,i)=>mcp.callTool('Google Sheets',n,{spreadsheetId:saved.sheet,...i});
 try{const at=Date.now(),tabs=await backupTabs(at);for(const[name,rows,cell]of tabs){if(cell){await call('update_values',{range:`'${name}'!${cell}`,values:rows});continue}m('Saving '+name+'…');const w=colOf(rows[0].length);
   for(let i=0;i<rows.length;){const part=[];let size=0;while(i+part.length<rows.length&&part.length<500&&size<3e5){const r=rows[i+part.length];part.push(r);size+=JSON.stringify(r).length*2}await call('update_values',{range:`'${name}'!A${i+1}:${w}${i+part.length}`,values:part});i+=part.length}
   await call('batch_clear_values',{ranges:[`'${name}'!A${rows.length+1}:${w}`]})}
  await write('settings/backup',{...saved,at});m('Backup finished.','ok')}catch(e){m(mcpSay(e),'red')}finally{b.disabled=false;b.textContent='Back up now';drawBackup()}};

$('g-file').onchange=async e=>{const f=e.target.files[0],m=(t,c='')=>{$('g-msg').textContent=t;$('g-msg').className=c};if(!f)return;if(f.size>15e6){e.target.value='';return m('This picture is too large. Use one under 15 MB.','red')}m('Preparing your signature…');try{const v=await cleanSign(f);await write('settings/sign',{img:v});setSign(v);m('Signature saved. It prints on every bill.','ok')}catch(x){m(x?.msg||(x?.code?fail(x):'This picture could not be used. Try a PNG or JPG.'),'red')}e.target.value=''};
$('g-del').onclick=()=>{const v=sign;retry(async()=>{await write('settings/sign',null);setSign('');$('g-msg').textContent='';toast('Signature removed',()=>retry(async()=>{await write('settings/sign',{img:v});setSign(v)}))})};
let mail=null;window.claude?.use?.('mail').then(x=>{mail=x;if(x)$('z-mail').textContent=' and emailed to '+x.to}).catch(()=>{});
$('z-go').onclick=()=>{if(!loaded.items||!loaded.bills||!loaded.pays)return toast('Still loading. Try again in a moment.');if(!dl)return toast('A backup cannot be downloaded here, so nothing can be deleted.');
 dlg('Delete data',`<p class="w" style="font-weight:600">A full backup is downloaded${mail?' and emailed to '+esc(mail.to):''} first. After that, deleting cannot be undone.</p><label class="sw w"><input type="checkbox" role="switch" id="z-items"><span>All items<small>${items.length} items with their rates</small></span></label><label class="sw w"><input type="checkbox" role="switch" id="z-bills"><span>All bills and payments<small>${bills.length} bills and ${pays.length} payments. Invoice numbers start again.</small></span></label><label class="sw w" id="z-nomw" hidden><input type="checkbox" role="switch" id="z-nom"><span>Delete without the email<small>Only after you have checked the downloaded file.</small></span></label><label class="w">Type DELETE to confirm<input id="z-word" autocomplete="off" autocapitalize="characters"></label>`,async()=>{const a=$('z-items').checked,b=$('z-bills').checked;if(!a&&!b)return'Choose what to delete.';if($('z-word').value.trim().toUpperCase()!=='DELETE')return'Type DELETE in the box to confirm.';
  const go=document.querySelector('#dlg .main'),post=mail&&!$('z-nom').checked,back=t=>{go.disabled=false;go.textContent='Delete';return t},ready=post?mail.ready():null;ready?.catch(()=>{});go.disabled=true;go.textContent='Backing up…';
  let json,name='Billing-backup-'+today();try{json=await backupJson()}catch{return back('The backup could not be made, so nothing was deleted. Check your connection and try again.')}
  if(post){go.textContent='Sending email…';try{await ready}catch(x){await dl.save({filename:name+'.json',data:json}).catch(()=>{});$('z-nomw').hidden=false;return back((x?.message||'The email could not be sent.')+' Nothing was deleted. The backup file was downloaded.')}}
  try{await dl.save({filename:name+'.json',data:json})}catch{return back('The backup was not downloaded, so nothing was deleted.')}
  if(post)try{await mail.send({subject:`${shop.name||'Billing'} backup, ${dmy(today())}`,body:`This is the full backup taken before data was deleted on ${stamp(Date.now())}.\n\nIt has ${items.length} items, ${bills.length} bills and ${pays.length} payments.\n\nTo bring everything back, open the billing website, go to Settings, Restore from a backup file, and choose the .json file. The Excel file is for reading.`,files:[{name:name+'.json',type:'application/json',data:json},{name:name+'.xlsx',type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',data:book(bills)}]})}catch(x){$('z-nomw').hidden=false;return back((x?.message||'The email could not be sent.')+' Nothing was deleted. The backup file was downloaded.')}
  let n=0;try{const had=JSON.parse(json).docs;for(const c of [...(b?['pays','bills']:[]),...(a?['items']:[])])for(const k of Object.keys(had).filter(k=>k.startsWith(c+'/'))){await write(k,null);killed.clear();go.textContent=`Deleted ${++n}…`}}catch(x){return back(`The backup is safe. ${n} records were deleted, then it stopped. `+fail(x))}
  draft=fresh();left=null;keepLeft();keep();B.sel.clear();cur=null;drawTab();toast(`${n} records deleted. Backup downloaded${post?' and emailed':''}.`)},'Delete')};
const menu=o=>{$('top').classList.toggle('open',o);$('menu').setAttribute('aria-expanded',o)};$('menu').onclick=()=>menu(!$('top').classList.contains('open'));$('shade').onclick=()=>menu(false);addEventListener('keydown',e=>{if(e.key==='Escape'&&$('top').classList.contains('open')){menu(false);$('menu').focus()}});$('nav').addEventListener('click',e=>{if(e.target.closest('a'))menu(false)});addEventListener('hashchange',()=>menu(false));
/* version */
$('ver').textContent=$('ver2').textContent=VERSION;$('news').innerHTML=NEWS.map(n=>`<li>${n}</li>`).join('');
const newer=(a,b)=>{const x=String(a).split('.'),y=b.split('.');for(let i=0;i<3;i++)if((+x[i]||0)!==(+y[i]||0))return(+x[i]||0)>(+y[i]||0);return false};
const updSay=(t,go)=>{$('upd').hidden=true;void $('upd').offsetWidth;$('upd').hidden=false;$('upd').firstElementChild.textContent=t;$('updgo').hidden=!go};
$('chk').onclick=async()=>{const b=$('chk');menu(false);b.disabled=true;b.textContent='Checking…';try{if(!db)throw 0;const s=await Promise.race([db.doc('settings/app').get(),new Promise((_,r)=>setTimeout(r,10000))]),l=s.exists&&s.data().latest;l&&newer(l,VERSION)?updSay(`Version ${l} is ready. You are using ${VERSION}.`,true):updSay(`You have the latest version, ${VERSION}.`)}catch{updSay('Could not check right now. Check your connection and try again.')}b.disabled=false;b.textContent='Check for update'};
$('updgo').onclick=()=>location.reload();$('updx').onclick=()=>$('upd').hidden=true;

/* dialogs */
const dlg=(title,html,go,label='Save')=>{const d=$('dlg'),f=d.firstElementChild;f.innerHTML=`<h3 id="dlg-h">${esc(title)}</h3><div class="grid two">${html}</div><p class="red" role="alert" style="margin-top:10px;font-weight:600"></p><div class="acts" style="margin-top:16px;justify-content:flex-end"><button type="button" data-x>Cancel</button><button class="main">${label}</button></div>`;f.querySelector('[data-x]').onclick=()=>d.close();let on=false;
 f.onsubmit=async e=>{e.preventDefault();if(on)return;on=true;try{const m=await go();if(m)f.querySelector('[role=alert]').textContent=m;else d.close()}catch(x){f.querySelector('[role=alert]').textContent=fail(x)}finally{on=false}};d.onclose=shut;d.onclick=e=>{if(e.target===d&&!pop)d.close()};if(d.open)d.close();d.showModal();return d};
const jumpItem=id=>{onlyNeed=false;go('items');setTimeout(()=>{const e=$('r-'+id);if(e){e.closest('.it').scrollIntoView({block:'center'});kick(e.closest('.it'),'flash');e.focus({preventScroll:true})}},90)};
const jumpPad=id=>{const i=items.find(i=>i.id===id);if(i&&!num(i.rate))return jumpItem(id);if(!draft.add.includes(id))draft.add.push(id);keep();drawPad();setTimeout(()=>{const e=[...$('pad').children].find(x=>x.dataset.id===id);if(!e)return;e.scrollIntoView({block:'center',behavior:moving()?'smooth':'auto'});kick(e,'flash');e.querySelector('.q').focus({preventScroll:true})},40)};
const dlgItem=(name,then)=>{dlg('Add item',`<label class="w">Item<input id="d-name" autocomplete="off" required></label><label>Rate is per<select id="d-by">${opts}</select></label><label>Rate ₹<input id="d-rate" type="number" min="0" step="any" inputmode="decimal"></label><label class="w">Pack weight, g (empty if loose or not by weight)<input id="d-g" type="number" min="0" step="any" inputmode="decimal"></label>`,async()=>{const n=$('d-name').value.trim();if(!n)return'Enter the item name.';if(!loaded.items)return'Still loading your items. Try again in a moment.';if(items.some(i=>same(i.name,n)))return n+' is already in the list.';const id=uid('i');await write('items/'+id,{name:n,by:$('d-by').value,rate:num($('d-rate').value),g:num($('d-g').value),no:Math.max(0,...items.map(i=>+i.no||0))+1});toast(n+' added');setTimeout(()=>then(id),30)},'Add item');$('d-name').value=name;all('#d-by option').forEach(o=>o.textContent=U(o.value));$('d-rate').focus()};
const dlgCust=n=>{const c=custOf(n)||{};dlg('Edit customer','<label class="w">Customer name<input id="d-name" autocomplete="off" required></label><label>Contact person<input id="d-contact" autocomplete="off"></label><label>Phone<input id="d-phone" inputmode="tel" autocomplete="off"></label><label class="w">Address<input id="d-addr" autocomplete="off"></label><p class="note w">If you change the name, it also changes on the bills already saved for this customer.</p>',async()=>{const v=$('d-name').value.trim();if(!v)return'Enter the customer name.';if(!loaded.custom)return'Still loading. Try again in a moment.';if(!same(v,n)&&names().some(x=>same(x,v)))return v+' is already a customer.';
  const row={...c,id:c.id||uid('c'),name:v,contact:$('d-contact').value.trim(),phone:$('d-phone').value.trim(),addr:$('d-addr').value.trim()};for(const b of v===n?[]:bills.filter(b=>same(b.cust,n)))await write('bills/'+b.id,{...body(b),cust:v});custom={...custom,customers:[...C().customers.filter(x=>x.id!==row.id),row],...(same(C().cust,n)?{cust:v}:{})};await write('settings/custom',custom);if(same(K.bcust.v,n))K.bcust.set(v);draw();toast('Customer saved')});
 for(const k of ['contact','phone','addr'])$('d-'+k).value=c[k]||'';$('d-name').value=n};
const dlgPay=(list,old,seed='')=>{let l=list.slice(),mode;const max=()=>r2(l.reduce((s,b)=>s+Math.max(0,bal(b)),0)+(old?+old.amt||0:0)),info=()=>{$('d-info').textContent=l.length>1?`${l.length} bills, ${money(max())} to collect. The oldest bill is paid first.`:l[0]?`${l[0].inv}, ${l[0].cust||'Cash customer'}. ${money(max())} ${old?'can be received on this bill.':'to collect.'}`:'Choose the bill that was paid.'};
 dlg(old?'Edit payment':'Record payment',`${list.length?'':'<label class="w">Bill<input id="d-bill" placeholder="Search invoice no. or customer"></label>'}<p class="note w" id="d-info"></p><label>Amount received ₹<input id="d-amt" type="number" min="0" step="any" inputmode="decimal" required></label><label>Payment date<input id="d-date" type="date" required></label><label>Paid by<input id="d-mode" placeholder="Choose or add"></label><label>Reference or note<input id="d-ref" autocomplete="off"></label>`,async()=>{const a=r2(num($('d-amt').value)),date=$('d-date').value;if(!l.length)return'Choose a bill first.';if(!a)return'Enter the amount received.';if(a>max())return'The most you can receive here is '+money(max())+'.';if(!isDate(date))return'Choose the payment date.';
  const m=mode.v||C().modes[0],ref=$('d-ref').value.trim();if(old){const{b,id,...p}=old;await write('pays/'+id,{...p,date,amt:a,mode:m,ref});toast('Payment saved');return}
  let rest=a;const split=[];for(const b of l.filter(b=>bal(b)>0).sort((x,y)=>String(x.date).localeCompare(y.date)||x.at-y.at)){const x=r2(Math.min(rest,bal(b)));if(x>0)split.push([b,x]);rest=r2(rest-x)}let n=0;try{for(const[b,x]of split){await write('pays/'+uid('p'),{bill:b.id,inv:b.inv,date,amt:x,mode:m,ref,at:Date.now()+n});n++}}catch(e){if(!n)throw e;toast(`Only ${n} of ${split.length} payments were saved. Check the bills and record the rest.`);return}
  B.sel.clear();drawTab();toast(money(a)+' received'+(split.length>1?` on ${split.length} bills`:''))},old?'Save':'Record payment');
 mode=combo('d-mode',{noun:'payment type',items:modeItems,pick(){},add:v=>addMode(v,()=>mode.set(v))});mode.set(old?.mode||C().modes[0]);$('d-date').value=old?.date||today();$('d-amt').value=old?.amt||max()||'';$('d-ref').value=old?.ref||'';info();
 if(!list.length){const c=combo('d-bill',{items:()=>bills.filter(b=>bal(b)>0).map(b=>({v:b.id,t:b.inv,s:`${b.cust||'Cash customer'}${b.area?', '+b.area:''}, ${money(bal(b))} to collect`})),pick:v=>{l=bills.filter(b=>b.id===v);$('d-amt').value=max()||'';info()}});c.e.blur();if(seed){c.e.focus();c.e.value=seed;c.e.dispatchEvent(new Event('input'))}else c.e.focus()}};
const delBills=(l,then)=>retry(async()=>{const ps=l.map(b=>[b,paysOf(b)]),n=ps.reduce((s,x)=>s+x[1].length,0);for(const[b,p]of ps){for(const x of p)await write('pays/'+x.id,null);await write('bills/'+b.id,null);B.sel.delete(b.id)}then?.();drawTab();
 toast((l.length>1?l.length+' bills':l[0].inv)+' deleted'+(n?' with payments':''),()=>retry(async()=>{const used=[];for(const[b,p]of ps){if(bills.some(x=>x.inv===b.inv)){used.push(b.inv);continue}await write('bills/'+b.id,body(b));for(const x of p)await write('pays/'+x.id,body(x))}if(used.length)toast(used.join(', ')+' has been used again, so it cannot come back.')}))});

/* every search box */
const setCust=v=>{draft.cust=v;$('msg').textContent='';keep();drawTop()},setArea=v=>{draft.area=v;draft.addr=draft.phone=null;keep();drawTop();if(moving()&&D('addr'))kick($('addr'),'bump')};
K.cust=combo('cust',{noun:'customer',free:1,items:custItems,input:v=>{draft.cust=v;keep()},pick:v=>{draft.addr=draft.phone=null;setCust(v)},add:v=>{addCust(v,n=>{draft.addr=draft.phone=null;setCust(n)})}});
K.area=combo('area',{noun:'area',items:areaItems,pick:setArea,add:v=>addArea(v,setArea,()=>setArea(''))});
K.find=combo('find',{noun:'item',clear:1,items:itemItems,pick:jumpPad,add:v=>{$('find').value='';dlgItem(v,jumpPad)}});
K.find2=combo('find2',{noun:'item',clear:1,items:itemItems,pick:jumpItem,add:v=>{$('find2').value='';dlgItem(v,jumpItem)}});
K.ymode=combo('y-mode',{noun:'payment type',items:modeItems,pick(){},add:v=>addMode(v,()=>K.ymode.set(v),()=>K.ymode.set(''))});
K.carea=combo('c-area',{noun:'area',items:areaItems,pick:v=>set('custom',{area:v}),add:v=>addArea(v,()=>set('custom',{area:v}),()=>set('custom',{area:''}))});
for(const[p,f]of [['b',()=>drawBills()],['r',()=>drawPays()],['l',()=>drawLedger()]]){const on=k=>v=>{K[k].set(v);f()};
 K[p+'cust']=combo(p+'-cust',{noun:'customer',none:'All customers',items:custItems,pick:on(p+'cust'),add:v=>addCust(v,on(p+'cust'),()=>on(p+'cust')(''))});
 K[p+'area']=combo(p+'-area',{noun:'area',none:'All areas',items:areaItems,pick:on(p+'area'),add:v=>addArea(v,on(p+'area'),()=>on(p+'area')(''))});
 if(p!=='l')for(const k of ['per','from','to'])$(p+'-'+k).onchange=f}
K.bitem=combo('b-item',{noun:'item',none:'All items',items:itemItems,pick:v=>{K.bitem.set(v);drawBills()},add:v=>dlgItem(v,id=>{K.bitem.set(id);drawBills()})});
K.rmode=combo('r-mode',{noun:'payment type',none:'All types',items:modeItems,pick:v=>{K.rmode.set(v);drawPays()},add:v=>addMode(v,n=>{K.rmode.set(n);drawPays()},()=>{K.rmode.set('');drawPays()})});
const newFor=v=>{const old=draft;draft={...fresh(),cust:v};keep();go('bill');if(Object.keys(old.qty).length)toast('Your unsaved bill was replaced',()=>{draft=old;keep();drawTop();drawPad()})};
const billItems=()=>bills.map(b=>({v:b.id,t:b.inv,s:[b.cust||'Cash customer',b.area,money(+b.total||0)].filter(Boolean).join(', ')}));
K.bq=combo('b-q',{free:1,items:billItems,input:v=>{B.q=v;drawBills()},pick:v=>{const b=bills.find(b=>b.id===v);if(b){B.q='';K.bq.set('');view(b)}else{B.q=v;drawBills()}},say:v=>`New bill for “${v}”`,add:v=>{B.q='';K.bq.set('');newFor(v)}});
K.rq=combo('r-q',{free:1,items:()=>billItems().filter(x=>pays.some(p=>p.bill===x.v)),input:v=>{R.q=v;drawPays()},pick:v=>{R.q=bills.find(b=>b.id===v)?.inv||v;drawPays()},say:v=>`Record payment for “${v}”`,add:v=>{R.q='';K.rq.set('');drawPays();dlgPay([],null,v)}});
$('pad').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.q')){e.preventDefault();$('find').scrollIntoView({block:'center'});$('find').focus()}});

/* bills and payments actions */
$('b-st').onclick=e=>{const s=e.target.closest('[data-st]')?.dataset.st;if(s){B.st=s;drawBills()}};$('b-more').onclick=()=>{B.max+=200;drawBills()};$('r-more').onclick=()=>{R.max+=200;drawPays()};
$('b-reset').onclick=()=>{K.bcust.v=K.barea.v=K.bitem.v=B.q='';B.st='all';$('b-per').value='all';K.bq.set('');drawBills()};$('r-reset').onclick=()=>{K.rcust.v=K.rarea.v=K.rmode.v=R.q='';$('r-per').value='all';K.rq.set('');drawPays()};
$('b-pick').onclick=()=>{B.pick=!B.pick;B.sel.clear();drawBills()};$('b-new').onclick=()=>{if(draft.edit)reset();K.bcust.v?newFor(K.bcust.v):go('bill')};$('b-edit').onclick=()=>dlgCust(oneCust());$('r-new').onclick=()=>dlgPay([]);
const edit=b=>{cur=b;$('v-edit').onclick()};
$('blist').onclick=e=>{const b=bills.find(b=>b.id===e.target.closest('.tr')?.dataset.id);if(!b)return;const a=e.target.closest('[data-a]')?.dataset.a;if(a==='pay')return dlgPay([b]);if(a==='edit')return edit(b);if(a==='del')return delBills([b]);if(e.target.closest('.go'))return;if(B.pick){B.sel.has(b.id)?B.sel.delete(b.id):B.sel.add(b.id);return setTimeout(drawBills)}view(b)};
$('rlist').onclick=e=>{const p=payRows().find(p=>p.id===e.target.closest('.tr')?.dataset.id);if(!p)return;const a=e.target.closest('[data-a]')?.dataset.a;if(a==='edit')return p.b.missing?0:dlgPay([p.b],p);if(a==='del'){const{b,id,...d}=p;return retry(async()=>{await write('pays/'+id,null);toast('Payment of '+money(d.amt)+' deleted',()=>retry(()=>write('pays/'+id,d)))})}if(!p.b.missing&&!e.target.closest('.go'))view(p.b)};
const chosen=()=>bills.filter(b=>B.sel.has(b.id)).sort((a,b)=>String(a.date).localeCompare(b.date)||a.at-b.at);
$('sel-all').onclick=()=>{shown().forEach(b=>B.sel.add(b.id));drawBills()};$('sel-pay').onclick=()=>dlgPay(chosen().filter(b=>bal(b)>0));$('sel-del').onclick=()=>delBills(chosen());
$('sel-pdf').onclick=()=>give('Bills-'+today()+'.pdf',pdf(chosen().map(b=>{const c=document.createElement('canvas');paint(c,b);return c})),toast);
$('b-state').onclick=()=>{const g=ledger(oneCust(),K.barea.v,per('b'));give(fname(['Statement',g.cu||'All customers',g.ar,today()].filter(Boolean).join('-'),'pdf'),pdf(ledgerPages(g),595),toast)};
/* Excel: a plain .xlsx built here, no library */
const crcT=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return~c>>>0};
const zip=fs=>{const te=new TextEncoder,out=[],dir=[];let at=0;const rec=(sig,a)=>{const b=new Uint8Array(4+a.reduce((s,x)=>s+x[0],0)),v=new DataView(b.buffer);v.setUint32(0,sig,true);let p=4;for(const[n,x]of a){n===4?v.setUint32(p,x,true):v.setUint16(p,x,true);p+=n}return b};
 for(const[n,t]of fs){const nm=te.encode(n),d=te.encode(t),h=[[2,20],[2,2048],[2,0],[2,0],[2,23697],[4,crc(d)],[4,d.length],[4,d.length],[2,nm.length],[2,0]];out.push(rec(0x04034b50,h),nm,d);dir.push(rec(0x02014b50,[[2,20],...h,[2,0],[2,0],[2,0],[4,0],[4,at]]),nm);at+=30+nm.length+d.length}
 const size=dir.reduce((s,x)=>s+x.length,0);return new Blob([...out,...dir,rec(0x06054b50,[[2,0],[2,0],[2,fs.length],[2,fs.length],[4,size],[4,at],[2,0]])])};
const xlsx=sheets=>{const X=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),col=n=>(n>25?String.fromCharCode(64+n/26|0):'')+String.fromCharCode(65+n%26),ns='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',O='http://schemas.openxmlformats.org/officeDocument/2006/relationships',Pk='http://schemas.openxmlformats.org/package/2006/';
 const cell=(v,r,c,h)=>{const a=`r="${col(c)}${r}"`;return h?`<c ${a} s="1" t="inlineStr"><is><t>${X(v)}</t></is></c>`:typeof v==='number'?`<c ${a} s="2"><v>${v}</v></c>`:isDate(v)?`<c ${a} s="3"><v>${Math.round(Date.UTC(+v.slice(0,4),v.slice(5,7)-1,+v.slice(8))/864e5)+25569}</v></c>`:v?`<c ${a} t="inlineStr"><is><t>${X(v)}</t></is></c>`:''};
 return zip([['[Content_Types].xml',`${H}<Types xmlns="${Pk}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
 ['_rels/.rels',`${H}<Relationships xmlns="${Pk}relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
 ['xl/workbook.xml',`${H}<workbook ${ns} xmlns:r="${O}"><sheets>${sheets.map(([n],i)=>`<sheet name="${X(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
 ['xl/_rels/workbook.xml.rels',`${H}<Relationships xmlns="${Pk}relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${O}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
 ['xl/styles.xml',`${H}<styleSheet ${ns}><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.##"/><numFmt numFmtId="165" formatCode="dd\\-mm\\-yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/><xf xfId="0" numFmtId="165" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
 ...sheets.map(([,rs],i)=>['xl/worksheets/sheet'+(i+1)+'.xml',`${H}<worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${rs[0].map((h,c)=>`<col min="${c+1}" max="${c+1}" width="${Math.min(44,Math.max(...rs.slice(0,200).map(r=>String(r[c]??'').length))+3)}" customWidth="1"/>`).join('')}</cols><sheetData>${rs.map((r,n)=>`<row r="${n+1}">${r.map((v,c)=>cell(v,n+1,c,n===0)).join('')}</row>`).join('')}</sheetData></worksheet>`])])};
const payTab=l=>['Payments',[['Date','Invoice no','Customer','Area','Paid by','Note','Amount'],...l.map(p=>[p.date,p.b.inv,p.b.cust,p.b.area,p.mode,p.ref,+p.amt||0])]];
const book=l=>{const ids=new Set(l.map(b=>b.id)),cs=[...new Set(l.map(b=>b.cust||'Cash customer'))],as=[...new Set(l.map(b=>b.area||'No area'))],due=(c,a)=>r2(l.filter(b=>(b.cust||'Cash customer')===c&&(!a||(b.area||'No area')===a)).reduce((s,b)=>s+Math.max(0,bal(b)),0));
 return xlsx([['Outstanding',[['Customer',...as,'Total'],...cs.map(c=>[c,...as.map(a=>due(c,a)),due(c)])]],['Bills',[['Date','Invoice no','Customer','Area','Phone','Bill','Received','Balance','Status','Due date'],...l.map(b=>[b.date,b.inv,b.cust||'Cash customer',b.area,b.phone,+b.total||0,paid(b),bal(b),stateOf(b),b.due||''])]],['Items sold',[['Date','Invoice no','Customer','Area','Item','Qty','Unit','Weight kg','Rate','Rate per','Amount'],...l.flatMap(b=>b.lines.map(x=>[b.date,b.inv,b.cust||'Cash customer',b.area,x.name,x.qty,unit(x),x.kg||'',x.rate,U(x.by),x.amt]))]],payTab(pays.filter(p=>ids.has(p.bill)).map(p=>({...p,b:l.find(b=>b.id===p.bill)}))),['Item rates',[['No','Item','Rate per','Rate','Pack weight g'],...items.map(i=>[+i.no||'',i.name,U(i.by),num(i.rate)||'',num(i.g)||''])]]])};
$('b-xl').onclick=()=>give('Bills-'+today()+'.xlsx',book(B.pick&&B.sel.size?chosen():shown()),toast);
$('r-xl').onclick=()=>give('Payments-'+today()+'.xlsx',xlsx([payTab(payRows())]),toast);
addEventListener('claude:export',e=>{e.detail?.setRows?.('#blist',shown().map(b=>({Date:dmy(b.date),Area:b.area||'',Invoice:b.inv,Customer:b.cust||'',Items:itemsText(b),Bill:money(b.total),Paid:money(paid(b)),Balance:money(bal(b))})))});


const order=()=>items.sort((a,b)=>(+a.no||1e9)-(+b.no||1e9)||String(a.name).localeCompare(b.name));
const LEFT=KEY+'-left',keepLeft=()=>{try{left?localStorage.setItem(LEFT,JSON.stringify(left)):localStorage.removeItem(LEFT)}catch{}};
$('left-go').onclick=()=>{const old=draft;draft={...fresh(),...left};left=Object.keys(old.qty).length&&!old.edit?old:null;keepLeft();keep();drawTop();drawPad()};$('left-no').onclick=()=>{const l=left;left=null;keepLeft();drawLeft();toast('Unfinished bill discarded',()=>{left=l;keepLeft();drawLeft()})};
$('allb').onclick=()=>{showAll=!showAll;drawPad()};
const boot=async d=>{try{if(d?.draft)draft={...fresh(),...d.draft};else{const o=JSON.parse(localStorage.getItem(KEY)||'{}'),l=JSON.parse(localStorage.getItem(LEFT)||'null');left=Object.keys(o.qty||{}).length&&!o.edit?o:l;keepLeft();keep()}}catch{}
 if(d?.add)['a-name','a-by','a-rate','a-g'].forEach((i,n)=>$(i).value=d.add[n]);
 window.claude?.hot?.snapshot?.(()=>({draft,add:['a-name','a-by','a-rate','a-g'].map(i=>$(i).value)}));
 look();route();document.fonts&&Promise.all(['400 80px Anton','500 30px Archivo','600 30px Archivo','700 30px Archivo'].map(f=>document.fonts.load(f))).then(()=>{ink();if(tab==='view')drawView();if(tab==='fields')sample()}).catch(()=>{});
 const KEYS=['items','bills','pays','shop','prefs','custom'],late=setTimeout(()=>status('Your saved data has not loaded yet. Check your connection; it will appear by itself.'),10000);
 window.claude?.use?.('downloads').then(x=>{dl=x;drawTab()}).catch(()=>{});
 window.claude?.use?.('mcp').then(x=>{mcp=x;if(tab==='setup')drawBackup()}).catch(()=>{});
 try{db=await window.claude?.use?.('db')}catch{}
 if(!db){clearTimeout(late);return status(window.claude?'Sign in to Claude to load and save your items and bills.':'This copy cannot save anything. Open the billing app in Claude to see and save your bills.')}
 const dead=()=>{clearTimeout(late);status('The connection to your saved data stopped. Reload the page to continue.')};
 const ok=(k,s)=>{if(!s.metadata?.fromCache){loaded[k]=1;if(KEYS.every(k=>loaded[k])){clearTimeout(late);status('')}}draw()};
 const all=s=>s.docs.map(x=>({...x.data(),id:x.id}));
 db.collection('items').onSnapshot(s=>{items=all(s);order();ok('items',s)},dead);
 db.collection('bills').onSnapshot(s=>{bills=all(s).map(b=>({...b,lines:b.lines||[],inv:b.inv||String(b.no??'')})).sort((a,b)=>String(b.date).localeCompare(a.date)||b.at-a.at);ok('bills',s)},dead);
 db.collection('pays').onSnapshot(s=>{pays=all(s);ok('pays',s)},dead);
 db.doc('settings/shop').onSnapshot(s=>{if(s.exists)shop={...s.data()};ok('shop',s)},dead);
 db.doc('settings/prefs').onSnapshot(s=>{if(s.exists)prefs={...s.data()};ok('prefs',s)},dead);
 db.doc('settings/sign').onSnapshot(s=>{const v=s.exists&&s.data().img;setSign(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v||'')?v:'')},()=>{});
 db.doc('settings/backup').onSnapshot(s=>{saved=s.exists?{...s.data()}:{};if(tab==='setup')drawBackup()},()=>{});
 db.doc('settings/custom').onSnapshot(s=>{if(s.exists)custom={...s.data()};ok('custom',s)},dead)};
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data);
}
