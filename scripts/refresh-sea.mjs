import { writeFile } from 'node:fs/promises';

const source = 'https://github.com/users/oceanzove/contributions';
const dayMs = 86_400_000;
const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const short = iso => fmt.format(new Date(iso));
const sum = days => days.reduce((total, day) => total + day.n, 0);
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Use the public calendar only. Match tooltips by ID rather than relying on row order.
function parseCalendar(html) {
  const attr = (tag, key) => tag.match(new RegExp('\\b' + key + '="([^"]*)"'))?.[1];
  const counts = new Map();
  for (const [, attrs, text] of html.matchAll(/<tool-tip\b([^>]*)>([^<]+)<\/tool-tip>/g)) {
    const match = text.trim().match(/^(No|[\d,]+) contributions? on /i);
    if (!match) continue;
    const id = attr(attrs, 'for');
    if (!id || counts.has(id)) throw Error('Missing or duplicate day ID');
    counts.set(id, match[1].toLowerCase() === 'no' ? 0 : Number(match[1].replaceAll(',', '')));
  }

  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*data-date="[^"]+"[^>]*>/g)) {
    const d = attr(tag, 'data-date');
    const level = Number(attr(tag, 'data-level'));
    const n = counts.get(attr(tag, 'id'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || new Date(d).toISOString().slice(0, 10) !== d ||
        !Number.isSafeInteger(n) || n < 0 || !Number.isInteger(level) || level < 0 ||
        level > 4 || (n === 0) !== (level === 0)) {
      throw Error('Unrecognized public contribution day');
    }
    days.push({ d, n });
  }
  days.sort((a, b) => a.d.localeCompare(b.d));
  if (days.length !== counts.size || days.length < 365 || days.length > 371 ||
      days.some(({ d }, i) => i > 0 && Date.parse(d) - Date.parse(days[i - 1].d) !== dayMs)) {
    throw Error('Incomplete or non-contiguous calendar');
  }
  const total = html.match(/<h2\b[^>]*>\s*([\d,]+)\s+contributions?\s+in the last year/i)?.[1];
  if (!total || Number(total.replaceAll(',', '')) !== sum(days)) {
    throw Error('Daily sum does not match the public GitHub total');
  }
  return days;
}

async function loadCalendar() {
  const res = await fetch(source, {
    headers: { 'Accept-Language': 'en-US', 'User-Agent': 'oceanzove-profile-art' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw Error('GitHub returned ' + res.status);
  const days = parseCalendar(await res.text());
  const age = Date.now() - Date.parse(days.at(-1).d);
  if (age < -dayMs || age > 2 * dayMs) throw Error('Unexpected public calendar date');
  return days;
}

// Twelve consecutive seven-day periods, including the latest public day.
function weekly(days) {
  const tail = days.slice(-84);
  return Array.from({ length: 12 }, (_, i) => {
    const week = tail.slice(i * 7, i * 7 + 7);
    return { start: week[0].d, end: week[6].d, total: sum(week) };
  });
}

function range(first,last){
  return short(first)+(first.slice(0,4)!==last.slice(0,4)?', '+first.slice(0,4):'')+' – '+short(last)+', '+last.slice(0,4);
}
const box=(x,y,w,h,c,op=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${op===1?'':` opacity="${op}"`}/>`;
const path=(d,c,op=1)=>`<path fill="${c}" d="${d}"${op===1?'':` opacity="${op}"`}/>`;
const group=(x,y,content,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`;
const label=(x,y,text,size,fill='#dce6f6',anchor='start',weight=500,mono=false)=>`<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" font-family="${mono?'ui-monospace,Menlo,Consolas,monospace':'-apple-system,BlinkMacSystemFont,Arial,sans-serif'}">${esc(text)}</text>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
function rand(seed){
  let a=seed;
  return n=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return Math.floor(n*a/4294967296)};
}
const defs=`<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#081125"/><stop offset=".44" stop-color="#10224a"/><stop offset=".78" stop-color="#253f76"/><stop offset="1" stop-color="#466198"/></linearGradient>
<linearGradient id="water" x2="0" y2="1"><stop stop-color="#1b5581"/><stop offset=".24" stop-color="#0a3458"/><stop offset=".53" stop-color="#0b223d"/><stop offset="1" stop-color="#08152b"/></linearGradient>
<radialGradient id="halo"><stop stop-color="#ffcd83" stop-opacity=".68"/><stop offset=".46" stop-color="#e99246" stop-opacity=".17"/><stop offset="1" stop-color="#ffab46" stop-opacity="0"/></radialGradient>
<style>
@keyframes heave{0%,100%{transform:translate(0,-1.7px) rotate(-1.3deg)}50%{transform:translate(0,1.7px) rotate(1.3deg)}}
@keyframes flash{0%,100%{opacity:.42}50%{opacity:1}}
@keyframes drift{0%,100%{transform:translateX(-2px);opacity:.65}50%{transform:translateX(2px);opacity:1}}
.bob{animation:heave 4.8s ease-in-out infinite}.shine{animation:flash 4s ease-in-out infinite}.ripple{animation:drift 5s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.bob,.shine,.ripple{animation:none}}
</style>
</defs>`;
function frame(w,h,title,desc,body){
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="name description"><title id="name">${esc(title)}</title><desc id="description">${esc(desc)}</desc>${defs}<clipPath id="frame"><rect width="${w}" height="${h}" rx="10"/></clipPath><g clip-path="url(#frame)">${body}</g></svg>\n`;
}

const glow=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#halo)"/>`;
const star=(x,y,c)=>group(x,y,path('M-1 -5h2v4h4v2h-4v4h-2v-4h-4v-2h4z',c));
function moon(x,y,r=1){
  const disc='M-5 -14h10v1h2v1h2v2h2v2h1v2h1v3h1v6h-1v3h-1v2h-1v2H9v2H7v1H5v1H-5v-1h-2v-1h-2v-2h-2v-2h-1v-2h-1V3h-1v-6h1v-3h1v-2h1v-2h2v-2h2v-1h2z';
  return group(x,y,glow(0,0,45)+path(disc,'#f8aa49')+path('M-5 -13H5v1h2v1h2v2h2v2h1v3h1v7h-1v2h-2v3H8v2H5v1h-9v-1h-3V8h-2V6h-2V4h-1v-9h1v-3h2v-2h2v-2h2z','#ffda7f')+path('M-5 -13H3v1h3v1h2v2H4v2h-5v2h3v2h5v2H3v2h-5v3h-4v2h-4V3h-2v-8h1v-3h2v-2h2v-2h2z','#ffefb0')+path('M-5 -7h3v2h-3zM6 3h4v2H6zM-1 6h2v2h-2zM-10 -1h3v2h-3zM7 -6h3v2H7z','#ef9948',.53)+path('M-3 -10h4v1h-4zM-9 -5h2v1h-2zM-4 -1h3v2h-3zM3 5h3v1H3z','#ffffde'),r);
}
function cloud(x,y,scale,opacity){
  return `<g opacity="${opacity}">`+group(x,y,
    path('M0 10h8V8h5V6h4V4h4V2h8v2h4v2h4V5h5v2h4v2h6v1h10v2H0zM51 5h7v1h-7zM-3 13h12v1H-3z','#506796')+
    path('M8 9h6V7h5V5h7v2h5v2h14v1H8zM53 11h20v1H53z','#7082ac')+
    path('M17 11h13v1H17zM36 13h8v1h-8zM24 15h13v1H24z','#9c90a7'),scale)+'</g>';
}
function beacon(x,y,k=1){
  return group(x,y,
    path('M-42 0v-3h8v-2h4v-3h4v-2h3v-6h4v-3h4v4h4v-4H3v3h5v3h5v2h5v4h5v2h9v3h7v2z','#08172d')+
    path('M-16 -19h5v2h7v1h10v3h4v1h3v2H5v-2H0v-2h-8v2h-7zM7 -8h8v2h5v1H11v-1H7z','#1a385c')+
    path('M-5 -16v-6h1v-10h8v10h1v6z','#edb085')+
    path('M-2 -31h5v9h1v6h-6z','#ffde9e')+
    path('M-4 -29h8v4h-8zM-5 -21H5v4H-5zM-5 -34h10v2H-5z','#cc4a42')+
    path('M-4 -29h3v4h-3zM-5 -21h3v4h-3z','#84383d')+
    path('M-4 -34v-6h8v6zM-5 -39v-1h2v-2h2v-3h2v3h2v2h2v1zM-6 -34h12v2H-6zM-1 -19h2v3h-2zM-1 -24h1v2h-1z','#11203b')+
    path('M-3 -40h6v1h-6zM-1 -42h2v2h-2z','#e45843')+
    path('M-3 -38h6v4h-6z','#feb04a')+box(-1,-38,3,4,'#fffada')+
    path('M-12 -12v-4h6v4zM7 -10v-4h6v4z','#b06245')+path('M-14 -16v-1h2v-2h4v2h2v1zM6 -14v-1h2v-2h4v2h2v1z','#de6745')+
    path('M-10 -15h2v2h-2zM8 -13h2v2H8zM-20 -9h2v2h-2zM16 -6h1v1h-1z','#ffc974')+
    `<g class="shine">${glow(0,-36,16)}${path('M2 -37 48 -41V-32L2 -35z','#ffde95',.12)}</g>`,k);
}
function night(w,h,Y){
  const rnd=rand(7057),right=w-10,mx=w>650?(Y===122?552:600):434,my=w>650?Y-57:66;
  let scene=box(0,0,w,Y+1,'url(#sky)')+box(0,Y,w,h-Y,'url(#water)');
  scene+='<g shape-rendering="crispEdges">';
  const stars=repeat(Math.floor(w*.12),()=>{
    const x=rnd(w),y=rnd(Y-6),sz=1+rnd(2);
    if(w<=650?y<73&&x<370:y<43&&(x<415||x>w-265))return '';
    return box(x,y,sz,sz,['#fff0c4','#9da8d0','#789ccc','#ffbd6d'][rnd(4)],.7);
  });
  scene+=stars;
  if(w>650)scene+=`<g class="shine">${star(Math.round(w*.48),27,'#f9cf8c')}${star(Math.round(w*.29),Y-48,'#d9ebff')}${star(Math.round(w*.84),Y-46,'#ffdea0')}</g>`;
  if(w>650)scene+=cloud(29,Y-62,1.8,.4)+cloud(279,Y-34,1.7,.3)+cloud(w-166,Y-79,2,.28);
  scene+=moon(mx,my,w>650?1.67:1.26);
  if(w>650)scene+=cloud(mx-128,Y-43,1.7,.6)+cloud(mx+27,Y-65,1.6,.47)+cloud(w-212,Y-39,2,.39);
  else scene+=cloud(76,Y-23,1.25,.4)+cloud(248,Y-28,1.25,.5)+cloud(378,Y-21,1,.48);
  for(const [x,y,k] of [[mx-87,my-5,1.4],[mx-67,my-13,1.1],[mx-55,my,.75]]){
    scene+=group(x,y,path('M0 0h3v1h2v1h1v-1h2V0h3v1H9v1H7v1H6v1H5V3H4V2H2V1H0z','#ccdcf2'),k);
  }
  for(const layer of [0,1,2]){
    const color=['#263d6a','#172f55','#0c203f'][layer];
    let d='M0 '+Y+' ';
    for(let x=0;x<w;x+=4){
      const edge=Math.pow(Math.abs(x-w*.54)/(w*.54),2.6);
      const hills=Math.sin(.024*x+layer*7)*.15+Math.sin(.067*x+layer)*.13+Math.sin(.012*x)*.15;
      const ht=Math.max(0,Math.round((1+hills)*(14*edge-2.2*layer+1.9+rnd(2))))*3;
      d+=`V${Y-ht}h4`;
    }
    scene+=path(d+`V${Y}Z`,color);
  }
  scene+=path(`M0 ${Y-27}h8v3h9v3h9v1h9v3h12v2h9v4h15v3h8v4h21v4H0z`,'#0b1930');
  if(w>650)scene+=beacon(83,Y+1,1.42);
  for(const k of [1,-1]){
    for(let i=0;i<32;i++){
      const gap=rnd(w*.205)|0;
      const x=k>0?gap:right-gap;
      const y=Y-3-rnd(Math.max(2,Math.floor(12*(1-gap/(w*.23)))));
      if(k===1&&Math.abs(x-83)<34)continue;
      scene+=box(x,y,rnd(4)+1,2,i%5===0?'#ffe099':'#ee9451',.84);
      if(i%3===0)scene+=box(x,Y+2+rnd(8),rnd(6)+1,1,'#ffaf58',.75);
    }
  }
  scene+=box(0,Y,w,1,'#87bad6',.55);
  const waterNoise=repeat(Math.round(w*.30),i=>{
    const yy=Y+1+rnd(Math.min(78,h-Y-10)),xx=rnd(w);
    const colors=['#73cbde','#77a6d8','#17335c','#0c2343','#3d81ab'];
    return box(xx,yy,rnd(14)+3,1+rnd(2),colors[i%5],yy>Y+48?.23:.48);
  });
  scene+=waterNoise;
  scene+=`<g class="ripple">${repeat(50,i=>{
    const y=Y+1+rnd(Y===122?31:20),spread=6+Math.round(.28*(y-Y));
    return box(mx+rnd(spread*2)-spread,y,3+rnd(8),1+rnd(2),i%4?'#ffbf6a':'#fee8aa',+(1-(y-Y)/55).toFixed(2));
  })}</g>`;
  scene+=`<g opacity=".36">${repeat(110,i=>box(rnd(w),Y+2+rnd(25),3+rnd(13),1,i%3?'#59aee8':'#c3d6e9'))}</g>`;
  return scene+'</g>';
}

const wood='#773932',rail='#df8744',brass='#ffc260',oak='#3d2430',rim='#0d1a32';
function pennant(x,y,len,base='#e9503e'){
  return group(x,y,path(`M0 0h-4v1h-${len-4}v3h${len-4}V3h4z`,base)+box(-4,0,4,1,'#ffb96a'));
}
function squareSail(x,y,w,h,tone){
  const [sh,mid,hi]=tone;
  let d1='',d2='',d3='';
  for(let j=0;j<h;j++){
    const shift=Math.round(-Math.sin(Math.PI*j/(h-1))*2),take=j<h-1?0:2;
    const start=shift+take;
    const len=w-2*take;
    d1+=`M${start} ${j}h${len}v1h-${len}z`;
    if(j<h-2){
      d2+=`M${start+2} ${j}h${len-2}v1h-${len-2}z`;
      if(j<h-3)d3+=`M${start+Math.floor(w*.5)} ${j}h${Math.floor(len*.5)}v1h-${Math.floor(len*.5)}z`;
    }
  }
  return group(x,y,path(d1,sh)+path(d2,mid)+path(d3,hi)+box(-2,-1,w+4,1,'#9b6141')+box(w-3,0,2,1,'#fff5b4'));
}
function jib(x,y,w,h,tone){
  let s='',b='';
  for(let i=0;i<h;i++){
    const xx=Math.floor(i*w/h),j=Math.max(0,Math.floor(Math.sin(i/h*Math.PI)*2));
    s+=`M${j} ${i}h${xx+1}v1h-${xx+1}z`;
    if(i>2&&i<h-2)b+=`M${j+1} ${i}h${xx}v1h-${xx}z`;
  }
  return group(x,y,path(s,tone[0])+path(b,tone[1]));
}
const cream=['#bd7b48','#f4be71','#fff0ad'],ice=['#5f83b2','#aedeee','#e8faff'],apricot=['#b15a34','#f19344','#ffda7c'];
function craft(rank){
  if(rank===0)return path('M-3 -1v-5h1v-4h1v-6h2v6h1v4h1v5z',rim)+box(-2,-9,4,6,'#ed5c50')+box(-2,-6,4,2,'#eeefc9')+box(-4,-3,8,2,'#e47245')+box(-5,-1,10,1,rim)+`<g class="shine">${glow(0,-14,8)}${box(-1,-15,2,2,'#ffd979')}</g>`;
  if(rank===1){
    return path('M-11 -5h22v2H9v2H6v1H-7v-2h-2v-1h-2z',rim)+box(-10,-5,20,1,brass)+box(-7,-3,13,2,wood)+box(-2,-22,1,17,rail)+pennant(-1,-22,5)+jib(0,-19,8,13,ice)+path('M-3 -16v10h-7v-2h2v-3h2v-3h1v-2z','#68b9d1');
  }
  if(rank===2){
    return path('M-15 -6h31v2h-3v2h-3v2H-9v-1h-3v-2h-2z',rim)+box(-14,-6,29,2,rail)+box(-11,-4,23,2,wood)+box(-8,-3,15,1,brass)+box(-2,-26,1,20,'#ffc075')+pennant(-1,-27,7)+jib(0,-23,12,16,ice)+squareSail(-10,-19,7,5,ice)+squareSail(-11,-13,8,6,ice);
  }
  const big=rank===4, t=big?cream:ice;
  let ship=path('M-20 -9h39v-2h4v2h-2v2h-2v2h-3v2h-2v2h-3v1h-22v-1h-4v-2h-2v-2h-2z',rim);
  ship+=path('M-19 -9H6v-1h9v-1h6v2h-2v2h-3v2h-3v2h-25v-1h-4v-2h-3z',wood);
  ship+=path('M-20 -9h9v1H9v-1h7v-2h6v1h-4v2h-4v1h-4v1h-20v-1h-9z',rail);
  ship+=box(-11,-3,23,1,oak)+repeat(6,i=>box(-11+i*4,-5,2,1,brass));
  ship+=box(-18,-12,7,4,wood)+box(-18,-13,7,1,brass)+box(-16,-11,2,2,brass)+box(-12,-11,1,2,brass);
  ship+=box(-4,-37,1,30,brass)+box(7,-30,1,21,brass)+box(-14,-26,1,13,brass);
  ship+=pennant(-3,-38,9)+pennant(8,-31,6,big?'#ff7a47':'#e33c44');
  ship+=path('M-4 -30h1v4h-1v3h-1v2h-2v2h-1v2h-1v2h-2v2h-1v-2h1v-2h1v-2h2v-2h1v-2h1v-3h1v-3z',rail);
  ship+=squareSail(-7,-32,7,5,t)+squareSail(-8,-25,9,7,t)+squareSail(-9,-16,11,7,t);
  ship+=squareSail(5,-26,6,6,t)+squareSail(4,-18,8,8,t)+jib(13,-22,6,10,t);
  ship+=squareSail(-17,-23,6,4,big?apricot:cream)+squareSail(-17,-17,6,4,t);
  if(big)ship+=box(-5,-14,3,3,'#da4834')+box(-4,-15,1,5,'#da4834');
  return ship;
}
function ship(x,y,total,index,extraScale=1){
  const rank=total===0?0:total<5?1:total<15?2:total<30?3:4;
  const scale=+([1.25,1.36,1.4,1.31,1.61][rank]*extraScale).toFixed(3);
  const a=[6,11,15,20,21][rank];
  const surf=box(-a-3,0,a*2+5,1,'#80c5df',.9)+box(-a+2,2,a*1.6,1,'#1f557b')+box(-a-2,3,5,1,'#e5e3c3',.86)+box(a-6,1,10,1,'#fbedd1',.84)+box(-a*.6,5,a,1,rank>2?'#e89955':'#61b0db',.63);
  const float=`<g class="bob" style="animation-duration:${4.2+index%4*.5}s;animation-delay:-${(index*.75).toFixed(2)}s">${craft(rank)}</g>`;
  return group(x,y,`<g shape-rendering="crispEdges">${float}<g class="ripple">${surf}</g></g>`,scale);
}
function motif(x,y){
  return group(x,y,path('M-3 -10h6v2h2v5H3v2H1v3h5v2H1v7h2V9h3V7H4V5h6v6H8V9H7v2H5v2H2v1h-4v-1h-3v-2h-2V9h-1v2h-2V5h6v2h-2v2h3v2h2V4h-5V2h5v-3h-2v-2h-2v-5h2zM-2 -8v4h4v-4z','#ffca7b')+box(-2,-8,4,4,'#0e1b34'));
}
function countTitle(n){return n.toLocaleString('en-US')+' contribution'+(n===1?'':'s')}
function fleet(days,small=false){
  const weeks=weekly(days),w=small?504:960,h=small?420:256,Y=small?120:122;
  const a=weeks[0].start,b=weeks.at(-1).end,rangeText=range(a,b),title=countTitle(sum(days.slice(-84)))+' in 12 weeks';
  let s=night(w,h,Y)+motif(30,26)+label(52,34,title,small?21:22,'#fff1d2','start',650);
  if(small)s+=label(20,62,rangeText,17,'#c7daef','start',450,true);
  else s+=label(w-22,33,rangeText,16,'#c0d0e7','end',500,true);
  if(small){
    const R=rand(123);
    s+=box(0,255,w,165,'url(#water)',.54)+repeat(88,()=>box(R(w),259+R(60),R(12)+5,1+R(2),'#6597cb',.33));
  }
  for(const [i,t] of weeks.entries()){
    const x=(small?42:62)+(i%(small?6:12))*(small?84:76),y=small?(i>=6?326:164):167;
    const c=t.total===0?'#84a4c0':t.total>=30?'#ffcf78':'#fff0cc';
    const name=range(t.start,t.end)+', '+countTitle(t.total);
    s+=`<g data-week="${i+1}"><title>${esc(name)}</title>`+ship(x,y,t.total,i);
    s+=label(x,y+39,t.total,small?24:22,c,'middle',700,true);
    s+=label(x,y+64,short(t.start),small?16:14,'#bad0e4','middle',500,true)+'</g>';
  }
  return frame(w,h,title,rangeText+'. Weekly totals by start date. Larger ships mark busier weeks. A buoy marks a week without contributions. '+weeks.map(t=>short(t.start)+' '+t.total).join(', ')+'.',s);
}

const days = await loadCalendar();
for (const mobile of [false, true]) {
  const name = mobile ? 'contributions-mobile.svg' : 'contributions.svg';
  await writeFile(new URL('../assets/' + name, import.meta.url), fleet(days, mobile));
}
console.log('Updated fleet through', days.at(-1).d, '·', countTitle(sum(days.slice(-84))));
