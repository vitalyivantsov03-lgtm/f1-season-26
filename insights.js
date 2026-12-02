/* Разборы по уже записанным данным: таблица сезона «этап × пилот», рекорды, разбор дуэли по секторам,
   страница пилота, картинка этапа; в гонке — ключевые моменты и темп от возраста шин; предупреждения.
   Данные сезона — /api/season (у итогов есть s1b/s2b/s3b — лучшие секторы, pace — медиана чистых кругов,
   speed — спидтрап). Хелперы: esc/fmt/api (index.html), lineChart/dS (race.js), plural/цвета (ui.js). */
const liveSes=s=>s.results&&s.results.length&&!s.superseded;
const roundSes=(r,role)=>r.sessions.filter(s=>s.role_final===role&&liveSes(s));
const roundRace=(r,role='race')=>roundSes(r,role).pop();
const resOf=(s,name)=>s?s.results.find(x=>x.display===name):null;
const startOf=x=>x?(x.start_grid||x.grid||0):0;
const finished=x=>x&&x.status===3;
const isWet=s=>s&&s.weather>=3;
const driverLink=(sid,name)=>`#/driver/${sid}:${encodeURIComponent(name)}`;
const signMs=v=>v==null||isNaN(v)?'—':(v>0?'+':'')+(v/1e3).toFixed(3);
// дельта «я минус друг»: минус — я быстрее (голубой), плюс — друг быстрее (розовый)
// разница больше lim — дождь, ошибка или сход: показываем серым и в средние не берём
const OUTLIER={q:3000,s1:2000,s2:2000,s3:2000,pace:3000};
const deltaCell=(v,lim=1e9)=>v==null||isNaN(v)?'<td style="color:var(--mute)">—':Math.abs(v)>lim
  ?`<td style="color:var(--mute)" title="Необычно большая разница (дождь, ошибка или сход) — в средние не входит">${signMs(v)}`
  :`<td style="color:${v<0?ME_COLOR:v>0?FRIEND_COLOR:'var(--peri)'};font-weight:700">${signMs(v)}`;

/* ---------- таблица сезона «этап × пилот», как в Википедии ---------- */
function matrixHTML(d){
  const R=d.rounds; if(!R.length||!d.drivers.length) return '';
  const meta=R.map(r=>{const race=roundRace(r),spr=roundRace(r,'sprint');
    const fl=race?Math.min(...race.results.filter(finished).map(x=>x.best_ms).filter(Boolean)):0;
    return {race,spr,fl,pole:r.pole}});
  const cell=(x,m,name)=>{
    if(!x) return '<td class="mx"></td>';
    const out=!finished(x), p=x.pos;
    const cls=out?'mx-out':p===1?'mx-1':p===2?'mx-2':p===3?'mx-3':p<=10?'mx-pts':'mx-no';
    const pole=m.pole===name, fl=m.fl&&x.best_ms===m.fl;
    const sp=m.spr?resOf(m.spr,name):null;
    return `<td class="mx ${cls}" title="${out?STATUS[x.status]||'сход':'P'+p}${pole?', поул':''}${fl?', лучший круг':''}${sp?`, спринт P${sp.pos}`:''}">`
      +`<span style="${pole?'font-weight:800;text-decoration:underline':''}">${out?(STATUS[x.status]||'—'):p}</span>${fl?'<sup>●</sup>':''}${sp?`<small>S${finished(sp)?sp.pos:'×'}</small>`:''}</td>`};
  return `<h2>Таблица сезона</h2><div class="sub">Место в гонке на каждом этапе. <b style="color:var(--gold)">Золото</b>, серебро, бронза — подиум,
    зелёный — очки, красный — сход. <u>Подчёркнуто</u> — поул, ● — лучший круг гонки, S — место в спринте.</div>
    <div class="panel"><table class="mxt"><thead><tr><th>Пилот${R.map((r,i)=>`<th title="${esc(r.track)}, ${r.date}">${i+1}<br><small>${esc(tinfo(r.track)[0].slice(0,3))}</small>`).join('')}<th>Очки</tr></thead><tbody>
    ${d.drivers.map(dr=>`<tr style="${personRow(dr)}"><td><a href="${driverLink(d.season.id,dr.name)}" style="color:inherit;text-decoration:none">${personName(dr)}</a>
      ${meta.map(m=>cell(m.race?resOf(m.race,dr.name):null,m,dr.name)).join('')}<td><b>${dr.points}</b></td>`).join('')}</tbody></table></div>`;
}

/* ---------- рекорды сезона ---------- */
function recordsHTML(d){
  const R=d.rounds; if(!R.length) return '';
  const dr=name=>d.drivers.find(x=>x.name===name)||{name,ai:1};
  const recs=[];
  // максимальная скорость на спидтрапе (гонки и квалификации)
  let sp=null;
  R.forEach(r=>r.sessions.filter(liveSes).forEach(s=>s.results.forEach(x=>{if(x.speed&&(!sp||x.speed>sp.v))sp={v:x.speed,who:x.display,where:r.track}})));
  if(sp) recs.push(['Максимальная скорость',`${Math.round(sp.v)} км/ч`,sp.who,tinfo(sp.where)[0]]);
  // больше всего отыграно позиций за гонку
  let gain=null;
  R.forEach(r=>{const s=roundRace(r);if(s)s.results.filter(finished).forEach(x=>{const g=startOf(x)-x.pos;if(startOf(x)&&(!gain||g>gain.v))gain={v:g,who:x.display,where:r.track,from:startOf(x),to:x.pos}})});
  if(gain&&gain.v>0) recs.push(['Отыграно за гонку',`+${gain.v}`,gain.who,`${tinfo(gain.where)[0]}: P${gain.from} → P${gain.to}`]);
  // самая крупная победа (отрыв от второго)
  let win=null;
  R.forEach(r=>{const s=roundRace(r);if(!s)return;const a=s.results.find(x=>x.pos===1),b=s.results.find(x=>x.pos===2);
    if(a&&b&&finished(b)&&a.time_s&&b.time_s&&b.laps===a.laps){const v=b.time_s-a.time_s;if(!win||v>win.v)win={v,who:a.display,where:r.track}}});
  if(win) recs.push(['Самая крупная победа',`+${win.v.toFixed(1)} с`,win.who,tinfo(win.where)[0]]);
  // серии: очки подряд и победы подряд
  const streak=(f)=>{let best=null;d.drivers.forEach(x=>{let cur=0;x.by_round.forEach((p,i)=>{cur=f(x,i,p)?cur+1:0;if(cur>0&&(!best||cur>best.v))best={v:cur,who:x.name}})});return best};
  const pts=streak((x,i,p)=>p>0);
  if(pts) recs.push(['Очки подряд',plural(pts.v,'этап','этапа','этапов'),pts.who,'самая длинная серия']);
  const wins=streak((x,i)=>R[i].winner===x.name);
  if(wins&&wins.v>1) recs.push(['Победы подряд',plural(wins.v,'победа','победы','побед'),wins.who,'']);
  const pole=[...d.drivers].sort((a,b)=>b.poles-a.poles)[0];
  if(pole&&pole.poles) recs.push(['Больше всего поулов',pole.poles,pole.name,'']);
  if(!recs.length) return '';
  return `<h2>Рекорды сезона</h2><div class="cards">${recs.map(([k,v,who,sub])=>{const x=dr(who),c=personColor(x);
    return `<div class="card"><div class="k">${k}</div><div class="v" style="font-size:24px">${v}</div>
      <div class="sub" style="margin:4px 0 0"><b style="color:${c||'var(--text)'}">${esc(who)}</b>${sub?' · '+esc(sub):''}</div></div>`}).join('')}</div>`;
}

/* ---------- разбор дуэли: где друг быстрее ---------- */
function duelAnalysisHTML(d){
  const D=duelStats(d); if(!D) return '';
  const {me,fr}=D, rows=[], sum={q:[],s1:[],s2:[],s3:[],pace:[]};
  d.rounds.forEach((r,i)=>{
    const qs=roundSes(r,'quali'); if(!qs.length&&!roundRace(r)) return;
    const best=(name,k)=>{const v=qs.map(s=>resOf(s,name)?.[k]).filter(Boolean);return v.length?Math.min(...v):null};
    const dif=k=>{const a=best(me.name,k),b=best(fr.name,k);return a&&b?a-b:null};
    const race=roundRace(r),ra=resOf(race,me.name),rb=resOf(race,fr.name);
    const row={i,r,q:dif('best_ms'),s1:dif('s1b'),s2:dif('s2b'),s3:dif('s3b'),pace:ra?.pace&&rb?.pace?ra.pace-rb.pace:null,ra,rb,
      tele:[...qs].reverse().find(s=>resOf(s,me.name)&&resOf(s,fr.name))||race};
    for(const k in sum) if(row[k]!=null&&Math.abs(row[k])<=OUTLIER[k]) sum[k].push(row[k]);
    rows.push(row);
  });
  if(!rows.length) return '';
  const avg=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};  // медиана
  const sec=['s1','s2','s3'].map(k=>[k,avg(sum[k])]).filter(x=>x[1]!=null);
  const worst=sec.length?sec.reduce((a,b)=>b[1]>a[1]?b:a):null, bestS=sec.length?sec.reduce((a,b)=>b[1]<a[1]?b:a):null;
  const pos=x=>x?(finished(x)?'P'+x.pos:STATUS[x.status]||'—'):'—';
  const verdict=sec.length?`<div class="cards" style="margin-bottom:12px">
      <div class="card"><div class="k">Квалификация, обычно</div><div class="v" style="font-size:22px;color:${avg(sum.q)<0?ME_COLOR:FRIEND_COLOR}">${signMs(avg(sum.q))} с</div><div class="sub" style="margin:2px 0 0">${esc(me.name)} минус ${esc(fr.name)}</div></div>
      <div class="card"><div class="k">Темп в гонке, обычно</div><div class="v" style="font-size:22px;color:${avg(sum.pace)<0?ME_COLOR:FRIEND_COLOR}">${signMs(avg(sum.pace))} с</div><div class="sub" style="margin:2px 0 0">медиана чистых кругов</div></div>
      ${worst&&worst[1]>0?`<div class="card"><div class="k">Где ${esc(me.name)} теряет больше всего</div><div class="v" style="font-size:22px;color:${FRIEND_COLOR}">${worst[0].toUpperCase()}: ${signMs(worst[1])} с</div><div class="sub" style="margin:2px 0 0">обычно за этап (медиана)</div></div>`:''}
      ${bestS&&bestS[1]<0?`<div class="card"><div class="k">Где ${esc(me.name)} сильнее</div><div class="v" style="font-size:22px;color:${ME_COLOR}">${bestS[0].toUpperCase()}: ${signMs(bestS[1])} с</div><div class="sub" style="margin:2px 0 0">обычно за этап (медиана)</div></div>`:''}</div>`:'';
  return `<h2>Где кто быстрее</h2><div class="sub">Разница «${esc(me.name)} минус ${esc(fr.name)}» по лучшим кругам квалификации, лучшим секторам и темпу гонки (медиана чистых кругов).
    <span style="color:${ME_COLOR}">Голубое</span> — быстрее ${esc(me.name)}, <span style="color:${FRIEND_COLOR}">розовое</span> — ${esc(fr.name)}. «Телеметрия» откроет сравнение ваших кругов по поворотам.</div>
    ${verdict}
    <div class="panel"><table class="lt"><thead><tr><th>#<th>Этап<th>Квал.<th>S1<th>S2<th>S3<th>Темп гонки<th>Гонка<th></tr></thead><tbody>
    ${rows.map(x=>`<tr><td>${x.i+1}<td>${esc(tinfo(x.r.track)[0])}${deltaCell(x.q,OUTLIER.q)}${deltaCell(x.s1,OUTLIER.s1)}${deltaCell(x.s2,OUTLIER.s2)}${deltaCell(x.s3,OUTLIER.s3)}${deltaCell(x.pace,OUTLIER.pace)}
      <td><span style="color:${ME_COLOR}">${pos(x.ra)}</span> / <span style="color:${FRIEND_COLOR}">${pos(x.rb)}</span>
      <td>${x.tele?`<a href="#/session/${x.tele.uid}" onclick="window.openTab='tele';window.teleRivalName=${esc(JSON.stringify(fr.name))}" style="color:var(--peri)">Телеметрия ›</a>`:''}`).join('')}</tbody></table></div>`;
}

/* ---------- страница пилота ---------- */
window.driverPage=async function(arg){
  const i=arg.indexOf(':'), sid=arg.slice(0,i), name=decodeURIComponent(arg.slice(i+1));
  const d=await api('/api/season?id='+sid);
  const dr=d&&d.drivers.find(x=>x.name===name);
  if(!dr){app.innerHTML='<div class="empty">Пилот не найден</div>';return}
  const rows=d.rounds.map((r,ri)=>{const race=roundRace(r),x=resOf(race,name),sp=resOf(roundRace(r,'sprint'),name);
    return {ri,r,race,x,sp,start:startOf(x),pts:dr.by_round[ri]||0}}).filter(o=>o.x||o.sp);
  const fin=rows.filter(o=>finished(o.x)), avg=a=>a.length?(a.reduce((s,v)=>s+v,0)/a.length).toFixed(1):'—';
  const dnf=rows.filter(o=>o.x&&!finished(o.x)).length, pen=rows.reduce((s,o)=>s+(o.x?.penalty_s||0),0);
  const pos=d.drivers.indexOf(dr)+1, c=personColor(dr)||teamColor(dr.team);
  const dry=fin.filter(o=>!isWet(o.race)), wet=fin.filter(o=>isWet(o.race));
  const sorted=[...fin].sort((a,b)=>a.x.pos-b.x.pos);
  const card=(k,v,sub='')=>`<div class="card"><div class="k">${k}</div><div class="v">${v}</div>${sub?`<div class="sub" style="margin:2px 0 0">${sub}</div>`:''}</div>`;
  const series=[{name:'Старт',color:'#797A9E',width:1.5,dots:true,points:rows.filter(o=>o.start).map(o=>[o.ri+1,o.start])},
    {name:'Финиш',color:c,width:3,dots:true,points:fin.map(o=>[o.ri+1,o.x.pos])}];
  app.innerHTML=`<span class="back" onclick="history.back()">← назад</span>
  <h1><span style="color:${c}">${esc(dr.name)}</span>${dr.me?'<span class="tag pb">я</span>':dr.ai?'<span class="tag">бот</span>':'<span class="tag">игрок</span>'}</h1>
  <div class="sub">${teamCell(dr.team)} · ${esc(d.season.name)}</div>
  <div class="cards">${card('Место',`P${pos}`,plural(dr.points,'очко','очка','очков'))}${card('Победы',dr.wins)}${card('Подиумы',dr.podiums)}${card('Поулы',dr.poles)}
    ${card('Средний старт',avg(rows.filter(o=>o.start).map(o=>o.start)))}${card('Средний финиш',avg(fin.map(o=>o.x.pos)))}
    ${card('Сходы',dnf)}${card('Штрафы',pen?`+${pen} с`:'нет')}</div>
  <h2>Старт и финиш по этапам</h2><div class="chart">${lineChart(series,{h:260,invert:true,yMin:1,yMax:Math.max(22,...series.flatMap(s=>s.points.map(p=>p[1]))),yFmt:v=>'P'+Math.round(v),xLabel:x=>x})}</div>
  ${fin.length>=2?`<div class="duo" style="margin-top:16px">
    <div><h2 style="margin-top:8px">Лучшие трассы</h2><div class="panel"><table class="lt"><tbody>${sorted.slice(0,3).map(o=>`<tr><td class="pos${o.x.pos}">P${o.x.pos}<td>${esc(tinfo(o.r.track)[0])}<td>${o.r.date}`).join('')}</tbody></table></div></div>
    <div><h2 style="margin-top:8px">Худшие трассы</h2><div class="panel"><table class="lt"><tbody>${sorted.slice(-3).reverse().map(o=>`<tr><td>P${o.x.pos}<td>${esc(tinfo(o.r.track)[0])}<td>${o.r.date}`).join('')}</tbody></table></div></div></div>`:''}
  ${dry.length&&wet.length?`<h2>Сухо и дождь</h2><div class="cards">${card('Сухо: средний финиш',avg(dry.map(o=>o.x.pos)),plural(dry.length,'гонка','гонки','гонок'))}
    ${card('Дождь: средний финиш',avg(wet.map(o=>o.x.pos)),plural(wet.length,'гонка','гонки','гонок'))}</div>`:''}
  <h2>Все этапы</h2><div class="panel"><table class="lt"><thead><tr><th>#<th>Этап<th>Дата<th>Старт<th>Финиш<th>±<th>Спринт<th>Очки<th>Лучший круг<th>Погода</tr></thead><tbody>
  ${rows.map(o=>{const x=o.x,g=x&&o.start&&finished(x)?o.start-x.pos:null;
    return `<tr class="click" onclick="location.hash='#/session/${(o.race||{}).uid||''}'"><td>${o.ri+1}<td>${esc(tinfo(o.r.track)[0])}<td>${o.r.date}<td>${o.start?'P'+o.start:'—'}
      <td class="${x&&finished(x)?'pos'+x.pos:''}">${x?(finished(x)?'P'+x.pos:STATUS[x.status]||'—'):'—'}<td style="color:${g>0?'var(--green)':g<0?'#ff7b7b':'var(--mute)'}">${g==null?'—':(g>0?'+':'')+g}
      <td>${o.sp?(finished(o.sp)?'P'+o.sp.pos:STATUS[o.sp.status]):'—'}<td><b>${o.pts}</b><td>${fmt(x?.best_ms)}<td>${o.race?(isWet(o.race)?'дождь':'сухо'):'—'}`}).join('')}</tbody></table></div>`;
};

/* ---------- картинка этапа: подиум, поул, лучший круг, пилот дня, положение в чемпионате ---------- */
function stageCanvas(d,ri){
  const r=d.rounds[ri], race=roundRace(r), [country,col]=tinfo(r.track);
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d'), F=(w,s)=>`${w} ${s}px Poppins, "Segoe UI", sans-serif`;
  const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,col);g.addColorStop(.55,'#1D2033');g.addColorStop(1,'#141724');
  x.fillStyle=g;x.fillRect(0,0,W,H);
  x.fillStyle='rgba(255,255,255,.05)';for(let i=-H;i<W;i+=70){x.beginPath();x.moveTo(i,0);x.lineTo(i+30,0);x.lineTo(i+30+H*.5,H);x.lineTo(i+H*.5,H);x.fill()}
  const txt=(t,X,Y,font,color='#fff',align='left')=>{x.font=font;x.fillStyle=color;x.textAlign=align;x.fillText(t,X,Y)};
  txt(`${d.season.name} · ЭТАП ${ri+1}`,70,110,F(700,30),'rgba(255,255,255,.75)');
  txt(country.toUpperCase(),70,200,F(800,86));
  txt(`${r.track} · ${r.date}${r.sprint?' · спринт-уикенд':''}`,70,255,F(600,32),'#C0C1DB');
  const nameColor=n=>{const dr=d.drivers.find(y=>y.name===n);return dr?(personColor(dr)||'#fff'):'#fff'};
  let y=320;
  if(race){
    txt('ПОДИУМ',70,y,F(700,30),'#C0C1DB');y+=20;
    const medal=['#DCBE55','#8A97A4','#c08552'];
    race.results.filter(z=>z.pos<=3).forEach((z,i)=>{y+=86;
      x.fillStyle='rgba(20,23,36,.75)';x.fillRect(70,y-66,W-140,80);
      x.fillStyle=medal[i];x.fillRect(70,y-66,12,80);
      txt(String(i+1),118,y-12,F(800,46),medal[i]);
      txt(z.display,180,y-12,F(700,44),nameColor(z.display));
      x.fillStyle=teamColor(z.team);x.fillRect(W-360,y-46,8,40);
      txt(z.team,W-340,y-14,F(600,30),'#C0C1DB')});
    y+=80;
    const fl=race.results.filter(finished).reduce((a,b)=>b.best_ms&&(!a||b.best_ms<a.best_ms)?b:a,null);
    const day=race.results.filter(finished).map(z=>({z,g:startOf(z)-z.pos})).sort((a,b)=>b.g-a.g)[0];
    const facts=[['Поул',r.pole||'—',''],['Лучший круг',fl?fl.display:'—',fl?fmt(fl.best_ms):''],
      ['Пилот дня',day&&day.g>0?day.z.display:'—',day&&day.g>0?`+${day.g} поз.`:'']];
    facts.forEach(([k,v,s],i)=>{const X=70+i*320;txt(k.toUpperCase(),X,y,F(700,24),'#C0C1DB');txt(v,X,y+48,F(700,34),nameColor(v));if(s)txt(s,X,y+88,F(600,26),'#C0C1DB')});
    y+=128;
    const humans=d.drivers.filter(z=>!z.ai);
    if(humans.length){txt('ИГРОКИ',70,y,F(700,24),'#C0C1DB');y+=10;
      humans.forEach(h=>{const z=resOf(race,h.name);if(!z)return;y+=48;
        txt(h.name,70,y,F(700,34),personColor(h)||'#fff');
        txt(`${finished(z)?'P'+z.pos:STATUS[z.status]||'—'}${startOf(z)&&finished(z)?`  (старт P${startOf(z)})`:''}  +${d.drivers.find(q=>q.name===h.name).by_round[ri]||0} очк.`,420,y,F(600,32))});
      y+=10}
  }
  // положение после этапа: сумма очков по этапам до этого включительно
  y=Math.max(y+56,H-400);
  const fit=Math.max(2,Math.min(5,Math.floor((H-90-y)/52)));  // сколько строк влезает над подписью
  const after=d.drivers.map(z=>({z,p:z.by_round.slice(0,ri+1).reduce((a,b)=>a+b,0)})).sort((a,b)=>b.p-a.p).slice(0,fit);
  txt('ЧЕМПИОНАТ ПОСЛЕ ЭТАПА',70,y,F(700,24),'#C0C1DB');
  after.forEach((o,i)=>{y+=52;txt(`${i+1}.`,70,y,F(700,32),'#C0C1DB');txt(o.z.name,130,y,F(700,32),personColor(o.z)||'#fff');txt(String(o.p),W-70,y,F(800,32),'#fff','right')});
  txt('F1 Laps',W-70,H-36,F(700,24),'rgba(255,255,255,.45)','right');
  return c;
}
async function shareStage(d,ri){
  const c=stageCanvas(d,ri), r=d.rounds[ri];
  const blob=await new Promise(res=>c.toBlob(res,'image/png'));
  const file=new File([blob],`этап-${ri+1}-${r.track}.png`,{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:`Этап ${ri+1}: ${tinfo(r.track)[0]}`});return}catch{}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();
}

/* ---------- гонка: ключевые моменты ---------- */
function keyMomentsHTML(s,R,nm,meCar){
  if(!(s.type.startsWith('Race')||s.type==='Sprint')||!R.drivers.length) return '';
  const humans=R.drivers.filter(x=>x.me||!x.ai), hs=new Set(humans.map(x=>x.car));
  const who=c=>{const x=R.drivers.find(y=>y.car===c)||{};return `<b style="color:${personColor(x)||'var(--text)'}">${esc(nm(c))}</b>`};
  const items=[], lap1={};
  R.laps.filter(l=>l.lap===1).forEach(l=>lap1[l.car]=l.pos);
  humans.forEach(h=>{if(h.grid&&lap1[h.car]){const g=h.grid-lap1[h.car];
    items.push([0,`Старт: ${who(h.car)} P${h.grid} → P${lap1[h.car]}${g?` (${g>0?'+':''}${g})`:''}`])}});
  const stintsOf=c=>R.stints.filter(x=>x.car===c).sort((a,b)=>a.idx-b.idx);
  R.pits.filter(p=>hs.has(p.car)).forEach(p=>{const st=stintsOf(p.car),k=st.findIndex(x=>x.end_lap>=p.lap);
    const from=st[k]?VIS[st[k].visual]:'',to=st[k+1]?VIS[st[k+1].visual]:'';
    items.push([p.lap,`${who(p.car)} — пит-стоп${from&&to?`, ${from} → ${to}`:''}${p.stop_ms?` (стоянка ${(p.stop_ms/1e3).toFixed(1)} с)`:''}`])});
  for(const e of R.events||[]){
    const both=e.car!=null&&e.other!=null&&hs.has(e.car)&&hs.has(e.other), mine=e.car!=null&&hs.has(e.car);
    if(e.code==='OVTK'&&both) items.push([e.lap,`${who(e.car)} обгоняет ${who(e.other)}`]);
    else if(e.code==='COLL'&&(hs.has(e.car)||hs.has(e.other))) items.push([e.lap,`Контакт: ${who(e.car)} и ${who(e.other)}`]);
    else if(['PENA','RTMT','DMG'].includes(e.code)&&mine&&!(e.code==='PENA'&&isWarning(e))) items.push([e.lap,eventText(e,nm,meCar)]);
    else if(['SCAR','RDFL'].includes(e.code)) items.push([e.lap,eventText(e,nm,meCar)]);
  }
  const win=R.drivers.find(x=>x.pos===1), last=Math.max(0,...R.laps.map(l=>l.lap));
  const fin=humans.filter(h=>h.pos).map(h=>`${who(h.car)} ${h.status&&h.status!==3?STATUS[h.status]||'сход':'P'+h.pos}`);
  if(win) items.push([last+1,`Финиш: победа ${who(win.car)}${fin.length?'; '+fin.join(', '):''}`]);
  if(!items.length) return '';
  // без номера круга — до старта; одинаковые события подряд (игра шлёт повторно) — один раз
  const seen=new Set(), list=items.map(([l,t])=>[l||0,t]).filter(([l,t])=>!seen.has(l+t)&&seen.add(l+t));
  list.sort((a,b)=>a[0]-b[0]);
  return `<h2>Ключевые моменты</h2><div class="panel" style="padding:6px 14px">${list.map(([l,t])=>`<div style="display:flex;gap:12px;padding:7px 0;border-top:1px solid var(--line)">
    <span style="color:var(--mute);min-width:64px">${l===0?'старт':l>last?'финиш':'круг '+l}</span><span>${t}</span></div>`).join('')}</div>`;
}

/* ---------- стратегия: темп от возраста шин ---------- */
function tyreDegHTML(R,nm,meCar){
  if(!R.stints.length) return '';
  const lapsOf=c=>R.laps.filter(l=>l.car===c&&l.time_ms);
  const pit=(c,l)=>R.pits.some(p=>p.car===c&&(l===p.lap||l===p.lap+1));
  const win=R.drivers.find(x=>x.pos===1);
  const cars=[...R.drivers.filter(x=>x.me||!x.ai),...(win&&!(win.me||!win.ai)?[win]:[])];
  const rows=[], series=[];
  for(const dr of cars){
    const L=lapsOf(dr.car), best=Math.min(...L.filter(l=>l.valid).map(l=>l.time_ms));
    let from=1;
    R.stints.filter(x=>x.car===dr.car).sort((a,b)=>a.idx-b.idx).forEach((st,k)=>{
      const end=st.end_lap===255?Math.max(from,...L.map(l=>l.lap)):st.end_lap;
      const pts=L.filter(l=>l.lap>=from&&l.lap<=end&&l.lap>1&&l.valid&&!pit(dr.car,l.lap)&&l.time_ms<=best*1.07).map(l=>[l.lap-from+1,l.time_ms,l.lap]);
      if(pts.length>=3){
        const n=pts.length,mx=pts.reduce((a,p)=>a+p[0],0)/n,my=pts.reduce((a,p)=>a+p[1],0)/n;
        const slope=pts.reduce((a,p)=>a+(p[0]-mx)*(p[1]-my),0)/(pts.reduce((a,p)=>a+(p[0]-mx)**2,0)||1);
        rows.push({dr,k,tyre:VIS[st.visual]||st.visual,from,end,avg:my,slope});
        series.push({name:`${nm(dr.car)} · ${VIS[st.visual]||''}`,color:dr.me?ME_COLOR:!dr.ai?FRIEND_COLOR:TYRE[VIS[st.visual]]||'#aaa',
          width:dr.ai?1.5:2.5,dots:true,label:false,points:pts.map(p=>[p[2],p[1]])});
      }
      from=end+1;
    });
  }
  if(!rows.length) return '';
  return `<h2>Темп и износ шин по стинтам</h2><div class="sub">По чистым кругам: без первого круга, кругов с питом и медленнее 107% лучшего.
    «Потеря за круг» — насколько круг в среднем медленнее с каждым кругом на этих шинах (наклон прямой).</div>
    <div class="panel"><table class="lt"><thead><tr><th>Стинт<th>Пилот<th>Шины<th>Круги<th>Средний темп<th>Потеря за круг</tr></thead><tbody>
    ${rows.map(x=>`<tr style="${personRow(x.dr)}"><td>${x.k+1}<td>${personName(x.dr,nm(x.dr.car))}<td>${tyre(x.tyre)}<td>${x.from}–${x.end}<td>${fmt(Math.round(x.avg))}
      <td style="color:${x.slope>80?'#ff7b7b':x.slope>30?'var(--yellow)':'var(--green)'}"><b>${x.slope>=0?'+':''}${(x.slope/1e3).toFixed(3)} с</b>`).join('')}</tbody></table></div>
    <div class="chart" style="margin-top:12px">${lineChart(series,{h:260,yFmt:fmt,xLabel:x=>x})}</div>
    <div class="sub" style="margin-top:6px"><span style="color:${ME_COLOR}">■</span> ${esc(nm(meCar))} &nbsp; <span style="color:${FRIEND_COLOR}">■</span> соперник-игрок, остальные — цветом шин</div>`;
}

/* ---------- предупреждения на дашборде (только у хозяина) ---------- */
async function warningsHTML(){
  if(STATIC) return '';
  const W=await api('/api/warnings').catch(()=>[]); if(!W.length) return '';
  return `<div class="panel" style="padding:10px 16px;margin-bottom:8px;border-left:4px solid ${W.some(w=>w.level==='bad')?'var(--red)':'var(--blue)'}">
    <div style="font:700 15px var(--display);margin:4px 0 6px">Стоит проверить</div>
    ${W.map(w=>`<div style="padding:6px 0;border-top:1px solid var(--line);line-height:1.4"><span style="color:${w.level==='bad'?'#ff7b7b':'var(--peri)'}">${w.level==='bad'?'●':'○'}</span>
      ${esc(w.text)} ${w.link?`<a href="${w.link}" style="color:var(--peri)">Открыть ›</a>`:''}</div>`).join('')}</div>`;
}
