/* Calendar arithmetic uses Santa Fe civil days, not the visitor's time zone. */
(() => {
  const bar = document.getElementById('agenda-filtros');
  if (!bar) return;
  const grid = document.getElementById('agenda-tarjetas');
  const cards = [...grid.querySelectorAll('[data-agenda-card]')];
  const buttons = [...bar.querySelectorAll('[data-agenda-mode]')];
  const freeButton = document.getElementById('agenda-gratis');
  const status = document.getElementById('agenda-resultados');
  const empty = document.getElementById('agenda-vacia');
  const reset = document.getElementById('agenda-restablecer');
  const dayMS = 86400000;
  const tz = 'America/Argentina/Buenos_Aires';
  const dateFormat = new Intl.DateTimeFormat('es-AR', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
  const weekdayFormat = new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'});
  const argentinaFormat = new Intl.DateTimeFormat('en-CA', {year:'numeric',month:'2-digit',day:'2-digit',timeZone:tz});
  function today(){
    const parts = Object.fromEntries(argentinaFormat.formatToParts(new Date()).map(x=>[x.type,x.value]));
    return Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day));
  }
  function parse(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s||'')) return NaN;
    const t = Date.parse(s+'T00:00:00Z');
    return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:NaN;
  }
  function split(s){return (s||'').split(',').map(parse).filter(Number.isFinite);}
  function day(t){return new Date(t).getUTCDay();}
  function nextDays(c,start,end=Infinity){
    const d=c.dataset;
    if(d.dates)return split(d.dates).filter(x=>x>=start&&x<=end).sort((a,b)=>a-b);
    const first=parse(d.start),last=parse(d.end);
    if(!Number.isFinite(first)||!Number.isFinite(last)||last<first)return [];
    const allowed=(d.days||'').split(',').map(Number);
    const omitted=split(d.exclude);
    const matches=[];
    for(let t=Math.max(start,first);t<=Math.min(last,end)&&matches.length<366;t+=dayMS){
      if(allowed.includes(day(t))&&!omitted.includes(t))matches.push(t);
      if(t-first>366*dayMS&&matches.length===0)break;
    }
    return matches;
  }
  let mode='all',free=false;
  function weekend(t){
    const w=day(t);
    // During Friday–Sunday show the remaining days of this weekend; otherwise the next Friday.
    const start=w===5||w===6||w===0?t:t+((5-w+7)%7)*dayMS;
    const end=w===0?t:w===6?t+dayMS:start+2*dayMS;
    return [start,end];
  }
  function render(){
    const now=today();
    const [start,end]=mode==='today'?[now,now]:mode==='weekend'?weekend(now):[now,Infinity];
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.agendaMode===mode)));
    freeButton.setAttribute('aria-pressed',String(free));
    const ranked=[];
    for(const c of cards){
      const d=c.dataset, dates=nextDays(c,start,end);
      const allowed=dates.length>0&&(!free||d.cost==='free');
      c.hidden=!allowed;
      if(!allowed)continue;
      const label=c.querySelector('.agenda-context');
      if(d.dates){
        const shown=dates.map(x=>weekdayFormat.format(x)).join(' · ');
        label.textContent=shown+' · '+d.time;
      }else{
        const shown=mode==='all'?weekdayFormat.format(dates[0]):dates.map(x=>weekdayFormat.format(x)).join(' · ');
        label.textContent=(mode==='all'?'Próxima visita según horario habitual: ':'Visita según horario habitual: ')+shown+' · '+d.time+' · Hasta '+dateFormat.format(parse(d.end));
      }
      ranked.push({c,first:dates[0]});
    }
    ranked.sort((a,b)=>a.first-b.first).forEach(({c})=>grid.append(c));
    const n=ranked.length;
    const span=mode==='today'?weekdayFormat.format(now):mode==='weekend'?dateFormat.format(start)+(end===start?'':' al '+dateFormat.format(end)):'desde '+dateFormat.format(now);
    status.textContent=(n===1?'1 actividad':n+' actividades')+' · '+span+' · hora argentina'+(free?' · gratis':'');
    empty.hidden=n!==0;
  }
  for (const b of buttons) b.addEventListener('click',()=>{
    mode=b.dataset.agendaMode;if(mode==='all')free=false;render();
  });
  freeButton.addEventListener('click',()=>{free=!free;render();});
  reset.addEventListener('click',()=>{mode='all';free=false;render();buttons[0].focus();});
  bar.hidden=false;
  render();
  window.addEventListener('pageshow',render);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
  setInterval(render,60000);
})();
