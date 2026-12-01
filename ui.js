/* Общие элементы оформления: склонения, цвета команд и людей, мой результат сессии, дуэль двух игроков
   и график очков сезона. Хелперы esc/fmt/api — из index.html, lineChart — из race.js (вызываются позже). */
const plural=(n,one,few,many)=>{const a=Math.abs(n)%100,b=a%10;return `${n} ${a>10&&a<20?many:b===1?one:b>=2&&b<=4?few:many}`};

// цвета команд (как в трансляциях Ф1) и людей: я — голубой, друг — розовый, во всех таблицах и графиках
const TEAM_COLOR={Ferrari:'#E8002D',McLaren:'#FF8000',Mercedes:'#27F4D2','Red Bull':'#3671C6',Williams:'#64C4FF',
  'Aston Martin':'#229971',Alpine:'#FF87BC','Racing Bulls':'#6692FF',RB:'#6692FF',Haas:'#B6BABD',Audi:'#F50537',
  Sauber:'#52E252',Cadillac:'#C8AA6E'};
const teamColor=t=>TEAM_COLOR[t]||'#797A9E';
const teamCell=t=>`<span class="tbar" style="background:${teamColor(t)}"></span>${esc(t||'—')}`;
const ME_COLOR='#4aa8ff', FRIEND_COLOR='#ff7bd5';
const personColor=d=>d.me?ME_COLOR:d.ai?null:FRIEND_COLOR;
const personRow=d=>d.me?'background:rgba(74,168,255,.16)':d.ai?'':'background:rgba(255,123,213,.12)';
const personName=(d,name=d.name)=>{const c=personColor(d);
  return `<b${c?` style="color:${c}"`:''}>${esc(name)}</b>${d.me?'<span class="tag pb">я</span>':d.ai?'':'<span class="tag">игрок</span>'}`};

/* ---------- мой результат наверху страницы сессии ---------- */
function myResultHTML(s,res){
  const me=res.find(r=>r.me); if(!me) return '';
  const card=(k,v,sub='',cls='')=>`<div class="card"><div class="k">${k}</div><div class="v ${cls}">${v}</div>${sub?`<div class="sub" style="margin:2px 0 0">${sub}</div>`:''}</div>`;
  const win=res.find(r=>r.pos===1)||res[0], race=s.type.startsWith('Race')||s.type==='Sprint';
  const out=me.status!==3&&STATUS[me.status];
  if(race){
    const grid=me.start_grid||me.grid, gained=grid&&!out?grid-me.pos:null;
    const gap=me.pos===1?'победа':out?out:me.laps<win.laps?`+${plural(win.laps-me.laps,'круг','круга','кругов')}`:me.time_s&&win.time_s?'+'+(me.time_s-win.time_s).toFixed(3)+' с':'—';
    const fl=Math.min(...res.map(r=>r.best_ms).filter(Boolean));
    return `<div class="cards myres">
      ${card(s.type==='Sprint'?'Финиш спринта':'Финиш',out?out:'P'+me.pos,`из ${res.length}`,me.pos<=3&&!out?'pos'+me.pos:'')}
      ${card('Старт',grid?'P'+grid:'—',me.grid_penalty>0?`штраф +${me.grid_penalty} поз.`:'')}
      ${card('Отыграно',gained==null?'—':(gained>0?'+':'')+gained,gained>0?'позиций':gained<0?'потеряно':'')}
      ${card('Отставание',gap,me.pos===1?'':'от победителя')}
      ${card('Лучший круг',fmt(me.best_ms),me.best_ms&&me.best_ms===fl?'лучший в гонке':'',me.best_ms===fl?'p':'')}
      ${card('Пит-стопы',me.pits??'—')}</div>`;
  }
  if(/^Q\d$|Qualifying|Shootout/.test(s.type)){
    const pole=res.find(r=>r.pos===1)||res[0];
    return `<div class="cards myres">${card('Место',`P${me.pos}`,`из ${res.length}`,me.pos<=3?'pos'+me.pos:'')}
      ${card('Отставание от первого',me.pos===1||!me.best_ms||!pole.best_ms?'—':'+'+((me.best_ms-pole.best_ms)/1e3).toFixed(3)+' с')}
      ${card('Лучший круг',fmt(me.best_ms),'',me.pos===1?'p':'')}</div>`;
  }
  return '';
}

/* ---------- дуэль двух игроков по сезону ---------- */
function duelStats(d){
  const me=d.drivers.find(x=>x.me), fr=d.drivers.find(x=>!x.me&&!x.ai);
  if(!me||!fr) return null;
  const S={race:[0,0],sprint:[0,0],quali:[0,0],rounds:[0,0]};
  const live=s=>s.results&&s.results.length&&!s.superseded;
  d.rounds.forEach((r,i)=>{
    for(const k of ['race','sprint']){
      const s=r.sessions.filter(x=>x.role_final===k&&live(x)).pop(); if(!s) continue;
      const a=s.results.find(x=>x.display===me.name), b=s.results.find(x=>x.display===fr.name);
      if(a&&b) S[k][a.pos<b.pos?0:1]++;
      // квалификация — итоговое место (последний сегмент, где пилот участвовал), его считает сервер
      if(k==='race'&&a?.quali_final&&b?.quali_final) S.quali[a.quali_final<b.quali_final?0:1]++;
    }
    const pa=me.by_round[i]||0, pb=fr.by_round[i]||0;
    if(pa!==pb) S.rounds[pa>pb?0:1]++;
  });
  return {me,fr,S,pos:[d.drivers.indexOf(me)+1,d.drivers.indexOf(fr)+1]};
}
function duelHTML(d){
  const D=duelStats(d); if(!D) return '';
  const {me,fr,S,pos}=D;
  const row=(label,a,b)=>{const t=a+b||1;
    return `<div class="drow"><b style="color:${ME_COLOR}">${a}</b><div class="dbar"><span style="width:${a/t*100}%;background:${ME_COLOR}"></span><span style="width:${b/t*100}%;background:${FRIEND_COLOR}"></span></div><b style="color:${FRIEND_COLOR}">${b}</b><div class="dlabel">${label}</div></div>`};
  const lead=me.points-fr.points;
  return `<div class="duel">
    <div class="dhead">
      <div><span class="dpos">P${pos[0]}</span><div class="dname" style="color:${ME_COLOR}">${esc(me.name)}</div><div class="dpts">${me.points}</div></div>
      <div class="dvs">${lead===0?'поровну':`${lead>0?esc(me.name):esc(fr.name)} впереди на ${plural(Math.abs(lead),'очко','очка','очков')}`}</div>
      <div style="text-align:right"><span class="dpos">P${pos[1]}</span><div class="dname" style="color:${FRIEND_COLOR}">${esc(fr.name)}</div><div class="dpts">${fr.points}</div></div>
    </div>
    ${row('Победы',me.wins,fr.wins)}${row('Подиумы',me.podiums,fr.podiums)}${row('Поулы',me.poles,fr.poles)}
    ${row('Кто выше в квалификации',...S.quali)}${row('Кто выше в гонке',...S.race)}${S.sprint[0]+S.sprint[1]?row('Кто выше в спринте',...S.sprint):''}
    ${row('Больше очков за этап',...S.rounds)}</div>`;
}

/* ---------- очки по ходу сезона: люди — толстыми линиями своих цветов, лидеры среди ботов — тонкими ---------- */
function pointsChart(d,top=6){
  if(!d.rounds.length||!d.drivers.length) return '';
  const pick=[...d.drivers.slice(0,top),...d.drivers.filter(x=>!x.ai)].filter((x,i,a)=>a.indexOf(x)===i);
  const series=pick.map(x=>{let s=0;return {name:x.name,color:personColor(x)||teamColor(x.team),width:x.ai?1.5:3.5,opacity:x.ai?.75:1,
    dots:!x.ai,points:[[0,0],...x.by_round.map((p,i)=>[i+1,s+=p])]}});
  return lineChart(series,{h:300,yMin:0,yFmt:v=>Math.round(v),xLabel:x=>x?x:'старт'});
}
