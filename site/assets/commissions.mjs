import {eligible,historical,upcoming,ranking,comparisonStats,swarmLayout,monthly,localNow} from './commissions-model.mjs?v=20261202-actividad';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pretty=s=>s.toLocaleLowerCase('es-AR').replace(/(^|\s)\p{L}/gu,c=>c.toLocaleUpperCase('es-AR'));
const date=s=>new Date(s+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'short',year:'numeric'});
const source='<a href="https://parlamentaria.legislatura.gob.ar/pages/calendar.aspx" target="_blank" rel="noopener">Agenda oficial ↗</a>';
let request;
async function load(){
  if(!request)request=fetch('data/comisiones.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Agenda no disponible');return r.json();}).catch(e=>{request=null;throw e;});
  return request;
}
const types={'1':'Diputados','2':'Asesores'};
const scopes={single:'Sin mención de conjunta',joint:'Conjuntas',unknown:'Sin detalle'};
const scopeLabel={single:scopes.single,joint:'Conjunta',unknown:scopes.unknown};
const fmt=new Intl.NumberFormat('es-AR',{maximumFractionDigits:1});
const countLabel=count=>`${count} ${count===1?'convocatoria':'convocatorias'}`;
function meeting(r){return `<li class="commission-meeting"><time datetime="${esc(r.fecha)}T${esc(r.hora||'00:00')}-03:00"><strong>${esc(date(r.fecha))}</strong><span>${esc(r.hora||'Hora a confirmar')} h</span></time><div><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(pretty(r.nombre_comision))} ↗</a><p>${types[r.tipo_id]} · ${scopeLabel[r.alcance]}${r.salon?` · ${esc(pretty(r.salon))}`:''}</p></div></li>`;}
function agenda(data,filters={},limit=6){
  const rows=upcoming(data.reuniones,filters);
  const stale=(Date.now()-new Date(data.actualizado).getTime())/86400000>2;
  return `${stale?'<p class="commission-stale">La captura tiene más de dos días. Consultá la agenda oficial para confirmar horarios.</p>':''}${rows.length?`<ol class="commission-agenda">${rows.slice(0,limit).map(meeting).join('')}</ol>${rows.length>limit?`<p class="note">${rows.length-limit} convocatorias más en la ${source}.</p>`:''}`:'<p>No hay próximas reuniones de diputados o asesores publicadas en la captura para esta selección.</p>'}<p class="note">Horarios de Buenos Aires. Consulta hasta el ${date(data.hasta)}. ${source}.</p>`;
}
function activityBars(target,months,heading){
  const width=Math.max(280,target.clientWidth),height=132,left=28,right=12,top=8,bottom=24;
  const peak=Math.max(1,...months.map(m=>m.count));
  const bars=globalThis.d3.scaleBand(months.map(m=>m.month),[left,width-right]).padding(.22);
  const x=i=>bars(months[i].month)+bars.bandwidth()/2;
  const y=n=>height-bottom-n/peak*(height-top-bottom);
  const label=m=>new Date(m+'-15T12:00:00').toLocaleDateString('es-AR',{month:'short',year:'numeric'});
  const ticks=months.map((m,i)=>i===0||i===months.length-1||(m.month.endsWith('-01')&&i>3&&i<months.length-4)?i:-1).filter(i=>i>=0);
  const visibleTicks=width<500?ticks.filter((i,j)=>j===0||j===ticks.length-1||months[i].month==='2025-01'):ticks;
  const description=months.map(m=>`${label(m.month)}: ${m.count}`).join('; ');
  target.innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(heading)}"><title>${esc(description)}</title>
    <defs><pattern id="commission-activity-unknown" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="4" fill="var(--ink)"/></pattern></defs>
    <path d="M${left},${y(0)}H${width-right}" stroke="var(--line)" fill="none"/>
    <text x="${left-7}" y="${y(peak)+4}" text-anchor="end">${peak}</text><text x="${left-7}" y="${y(0)+3}" text-anchor="end">0</text>
    ${months.map(m=>{
      let base=0;
      return Object.entries(m.scopes).map(([scope,count])=>{
        const bottom=y(base);
        base+=count;
        return count?`<rect x="${bars(m.month)}" y="${y(base)}" width="${bars.bandwidth()}" height="${bottom-y(base)}" data-scope="${scope}"><title>${esc(label(m.month))} · ${scopes[scope]}: ${count}</title></rect>`:'';
      }).join('');
    }).join('')}
    ${visibleTicks.map(i=>`<text x="${x(i)}" y="${height-4}" text-anchor="${i===0?'start':i===months.length-1?'end':'middle'}">${esc(i===0||i===months.length-1?label(months[i].month):months[i].month.slice(0,4))}</text>`).join('')}</svg>`;
}

function comparisonMetrics(groups,stats){
  if(!groups.length)return '';
  const min=groups.at(-1).total;
  const least=groups.filter(group=>group.total===min);
  const most=groups.filter(group=>group.total===groups[0].total);
  const minimumLabel=min===0?'Comisiones sin reuniones':`Comisiones que se reunieron ${min===1?'una vez':`${min} veces`}`;
  return `<dl class="commission-metrics">
    <div><dt>${minimumLabel}</dt><dd>${least.length}</dd></div>
    <div><dt>Promedio de reuniones de comisiones</dt><dd>${fmt.format(stats.mean)}<small>${groups.length} ${groups.length===1?'comisión registrada':'comisiones registradas'}</small></dd></div>
    <div><dt>${most.length===1?'Comisión que más veces se reunió':'Comisiones que más veces se reunieron'}</dt><dd>${most[0].total}<small>${most.map(group=>esc(pretty(group.name))).join(', ')}</small></dd></div>
  </dl>`;
}

function selectedSummary(groups,stats,selectedName){
  if(!selectedName)return '';
  const {selected,position,tied,peerMean}=stats;
  const count=selected?.total??0;
  const positionText=selected
    ? `Puesto ${position} de ${groups.length}${tied?', compartido':''}.`
    : 'Sin convocatorias registradas en el período.';
  const meanText=peerMean===null?'':` El resto promedió ${fmt.format(peerMean)}.`;
  return `<div class="commission-selected"><strong>${esc(pretty(selectedName))}</strong>
    <p>${countLabel(count)}. ${positionText}${meanText}</p></div>`;
}

function comparisonSwarm(target,tip,{groups,stats,commission,selectedName},selectCommission){
  if(!groups.length){
    target.replaceChildren();
    tip.textContent='No hay comisiones con convocatorias registradas en este período.';
    return;
  }
  const d3=globalThis.d3;
  const width=target.clientWidth||300,margin=22;
  const axis=d3.scaleLinear().domain([0,Math.max(1,groups[0].total)]).nice(width<360?4:6)
    .range([margin,width-margin]);
  const ticks=axis.ticks(width<360?4:6).filter(Number.isInteger);
  const plotted=stats.selected||!selectedName?groups:[...groups,{id:commission,name:selectedName,total:0,outside:true}];
  const radius=width<480?7:9;
  const points=swarmLayout(plotted,axis,radius,d3);
  const spread=Math.max(0,...points.map(point=>Math.abs(point.y)));
  const middle=spread+radius+8, axisY=2*middle, height=axisY+22;
  const current=points.find(point=>point.id===commission);
  const describe=point=>`${pretty(point.name)} · ${countLabel(point.total)}`;
  const hint=current?describe(current):'Elegí un punto para comparar una comisión.';
  tip.textContent=hint;

  target.innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Convocatorias por comisión">
    <path class="commission-swarm-axis" d="M${margin},${axisY}H${width-margin}"/>
    ${ticks.map(value=>`<text x="${axis(value)}" y="${axisY+15}" text-anchor="middle">${value}</text>`).join('')}
    <line class="commission-swarm-mean" x1="${axis(stats.mean)}" x2="${axis(stats.mean)}" y1="2" y2="${axisY}"/>
    ${points.map(point=>`<circle class="commission-dot${point.outside?' outside':''}" data-commission="${esc(point.id)}"
      cx="${point.x}" cy="${middle+point.y}" r="${radius}" role="button" tabindex="0"
      aria-pressed="${point===current}" aria-label="${esc(describe(point))}"><title>${esc(describe(point))}</title></circle>`).join('')}
  </svg>`;
  target.querySelectorAll('.commission-dot').forEach((dot,index)=>{
    const point=points[index];
    const activate=()=>selectCommission(point.id,target);
    const show=()=>{tip.textContent=describe(point);};
    const clear=()=>{tip.textContent=hint;};
    dot.addEventListener('click',activate);
    dot.addEventListener('focus',show);
    dot.addEventListener('blur',clear);
    dot.addEventListener('pointerenter',show);
    dot.addEventListener('pointerleave',clear);
    dot.addEventListener('keydown',event=>{
      if(event.key!=='Enter'&&event.key!==' ')return;
      event.preventDefault();
      activate();
    });
  });
}

function meetingMix(groups,filters){
  const shownTypes=Object.keys(types).filter(type=>filters.type==='all'||type===filters.type);
  const shownScopes=Object.keys(scopes).filter(scope=>filters.scope==='all'||scope===filters.scope);
  const counts=shownTypes.map(type=>shownScopes.map(scope=>({
    scope,count:groups.reduce((sum,group)=>sum+group.scopes[type][scope],0),
  })));
  const max=Math.max(1,...counts.map(row=>row.reduce((sum,entry)=>sum+entry.count,0)));
  return `<dl class="commission-mix">${counts.map((row,index)=>`<div>
    <dt>${types[shownTypes[index]]}</dt><dd>
    <div class="commission-mix-bar" aria-hidden="true">${row.map(({scope,count})=>`<span data-scope="${scope}" style="width:${100*count/max}%"></span>`).join('')}</div>
    <ul>${row.map(({scope,count})=>`<li data-scope="${scope}"><strong>${count}</strong> ${scopes[scope].toLocaleLowerCase('es-AR')}</li>`).join('')}</ul>
    </dd></div>`).join('')}</dl>`;
}

function comparisonTable(groups,commission){
  return groups.map(g=>`<tr${g.id===commission?' class="commission-table-selected"':''}>
    <th scope="row"><button type="button" data-commission="${esc(g.id)}" aria-pressed="${g.id===commission}">${esc(pretty(g.name))}</button></th>
    <td>${g.total}</td><td>${g.deputies}</td><td>${g.advisors}</td>
    <td>${g.scopes['1'].joint+g.scopes['2'].joint}</td></tr>`).join('');
}
export async function renderMiniAgenda(){
  const root=document.querySelector('#home-agenda');
  if(!root||root.dataset.ready)return;
  root.innerHTML='<p role="status">Cargando próximas reuniones…</p>';
  try{const data=await load();root.innerHTML=`<div class="commission-mini-heading"><h2>Próximas reuniones</h2><a href="#comisiones">Explorar comisiones →</a></div>${agenda(data,{},4)}`;root.dataset.ready='1';}
  catch{root.innerHTML='<h2>Próximas reuniones</h2><p>No se pudo cargar la agenda.</p><button type="button">Reintentar cargar agenda</button>';root.querySelector('button').onclick=renderMiniAgenda;}
}
export async function renderCommissions(){
  const root=document.querySelector('#view-comisiones');
  if(root.dataset.ready)return;
  root.innerHTML='<p role="status">Cargando historial de comisiones…</p>';
  try{
    const data=await load(),rows=eligible(data.reuniones);
    const years=[...new Set(rows.filter(r=>r.fecha<=localNow().slice(0,10)).map(r=>r.fecha.slice(0,4)))].sort().reverse();
    const names=[...new Map(rows.map(r=>[r.agrupacion,r.nombre_comision])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'es'));
    root.innerHTML=`<header class="commission-intro"><h2>El trabajo en comisiones</h2><p>Cuántas reuniones se convocan y qué viene en la agenda.</p></header><p class="note">Convocatorias publicadas de diputados y asesores, incluidas comisiones especiales y Labor Parlamentaria. La agenda no confirma realización ni asistencia.</p>
      <figure class="commission-activity"><figcaption><h3 id="commission-activity-title"></h3><p class="note">Convocatorias de diputados y asesores · todo el ciclo · último mes parcial</p></figcaption><div id="commission-activity-bars"></div><ul class="commission-activity-key" id="commission-activity-key"></ul><details class="commission-activity-data"><summary>Ver valores mensuales</summary><div class="table-scroll"><table><thead><tr><th scope="col">Mes</th><th scope="col">Total</th><th scope="col">Sin mención de conjunta</th><th scope="col">Conjuntas</th><th scope="col" id="commission-activity-unknown-heading">Sin detalle</th></tr></thead><tbody id="commission-activity-values"></tbody></table></div></details></figure>
      <div class="section-tools commission-filters">
        <label>Período estadístico<select id="commission-year"><option value="all">Todo el ciclo</option>${years.map(y=>`<option>${y}</option>`).join('')}</select></label>
        <label>Tipo de reunión<select id="commission-type"><option value="all">Diputados y asesores</option>${Object.entries(types).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
        <label>Modalidad<select id="commission-scope"><option value="all">Todas</option>${Object.entries(scopes).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
        <label>Comisión<select id="commission-name"><option value="all">Todas las comisiones</option>${names.map(([id,n])=>`<option value="${esc(id)}">${esc(pretty(n))}</option>`).join('')}</select></label>
      </div>
      <p class="note" id="commission-capture"></p><p class="sr-only" role="status" id="commission-status"></p>
      <div class="commission-layout">
        <section class="commission-comparison" aria-labelledby="commission-ranking-title">
          <h3 id="commission-ranking-title">Convocatorias por comisión</h3>
          <div id="commission-metrics"></div>
          <figure class="commission-swarm">
            <figcaption class="note"><span>Cada punto es una comisión</span><span class="commission-mean-key">Promedio</span></figcaption>
            <div id="commission-swarm"></div>
            <p id="commission-swarm-tip" class="note"></p>
          </figure>
          <div id="commission-selected"></div>
          <div id="commission-mix"></div>
          <p class="note commission-scope-note">Las conjuntas surgen de las notas de agenda. «Sin mención de conjunta» aproxima las exclusivas.</p>
          <details class="commission-activity-data"><summary>Ver todas las comisiones ordenadas por cantidad</summary>
            <div class="table-scroll"><table class="commission-comparison-table">
              <thead><tr><th scope="col">Comisión</th><th scope="col">Total</th><th scope="col">Diputados</th><th scope="col">Asesores</th><th scope="col">Conjuntas</th></tr></thead>
              <tbody id="commission-ranking"></tbody>
            </table></div>
          </details>
        </section>
        <aside class="commission-next" aria-labelledby="commission-next-title"><h3 id="commission-next-title">Próximas reuniones</h3><p class="note">La agenda usa los filtros de tipo, modalidad y comisión para las fechas futuras.</p><div id="commission-next"></div></aside>
      </div>
      <section class="commission-history" aria-labelledby="commission-history-title"><h3 id="commission-history-title">Historial de convocatorias</h3><p class="note">Fechas pasadas de la agenda oficial. Abrí una convocatoria para ver sus notas y su registro de observación.</p><div id="commission-history"></div><button type="button" id="commission-more">Mostrar más convocatorias</button></section>
      <details class="commission-method"><summary>Cómo leer estos datos</summary><p>La carga comienza el ${date(data.desde)}. Las estadísticas incluyen convocatorias hasta la hora actual de Buenos Aires. Se excluyen actos protocolares, audiencias y actividades sin comisión identificada. Las comisiones especiales y Labor Parlamentaria sin ID de comisión se agrupan por el nombre publicado del originador.</p><p>Cada convocatoria cuenta una vez por ID, para la comisión principal publicada. Una convocatoria se marca como conjunta si sus notas indican que incluye un tramo con otra comisión. La categoría «Sin mención de conjunta» aproxima las exclusivas y «Sin detalle» indica que faltó el detalle diario para clasificarla.</p><p>La comparación incluye las comisiones con al menos una convocatoria de cualquier tipo en el período elegido. Pueden quedar en cero al filtrar por tipo o modalidad. Al elegir una comisión, su puesto usa los mismos filtros y el promedio del resto la excluye. Los meses sin convocatorias registradas se muestran en cero dentro del período cubierto. El año en curso es parcial. Los nombres corresponden a cada publicación y no prueban continuidad institucional entre períodos.</p><p>Un detalle diario está vacío en la primera carga. Su convocatoria se conserva desde el calendario mensual. El historial de cambios empieza con la primera captura. Se conservan versiones y observaciones en SQLite. Los registros que dejaron de aparecer en un rango actualizado se conservan en la base y quedan fuera de estas estadísticas.</p><p>Los temarios completos están enlazados en cada convocatoria. ${source}.</p></details>`;
    let limit=20;
    const q=s=>root.querySelector(s);
    const activityStart=data.desde.slice(0,7);
    const activity=q('#commission-activity-bars');
    let activityMonths,activityHeading,activityCommission;
    function drawActivity(commission,selectedName,now){
      if(commission===activityCommission)return;
      activityCommission=commission;
      activityHeading=selectedName?`Actividad mensual · ${pretty(selectedName)}`:'Actividad mensual de todas las comisiones';
      const end=[data.hasta.slice(0,7),localNow(now).slice(0,7)].sort()[0];
      activityMonths=monthly(historical(data.reuniones,{commission},now),'all',activityStart,end);
      const hasUnknown=activityMonths.some(month=>month.scopes.unknown>0);
      const shownScopes=hasUnknown?Object.keys(scopes):['single','joint'];
      q('#commission-activity-title').textContent=activityHeading;
      q('#commission-activity-key').innerHTML=shownScopes.map(scope=>`<li data-scope="${scope}">${scopes[scope]}</li>`).join('');
      q('#commission-activity-unknown-heading').hidden=!hasUnknown;
      q('#commission-activity-values').innerHTML=activityMonths.map(m=>`<tr><th scope="row">${esc(new Date(m.month+'-15T12:00:00').toLocaleDateString('es-AR',{month:'long',year:'numeric'}))}</th><td>${m.count}</td>${shownScopes.map(scope=>`<td>${m.scopes[scope]}</td>`).join('')}</tr>`).join('');
      activityBars(activity,activityMonths,activityHeading);
    }
    const swarm=q('#commission-swarm'),tip=q('#commission-swarm-tip');
    let comparison,swarmWidth;
    function drawSwarm(){
      swarmWidth=swarm.clientWidth;
      comparisonSwarm(swarm,tip,comparison,selectCommission);
    }
    const observer=new ResizeObserver(entries=>{
      for(const {target} of entries){
        if(target===activity&&activityMonths)activityBars(activity,activityMonths,activityHeading);
        if(target===swarm&&comparison&&swarm.clientWidth!==swarmWidth)drawSwarm();
      }
    });
    observer.observe(activity);
    observer.observe(swarm);
    if(years.length)q('#commission-year').value=years[0];
    q('#commission-capture').textContent=`Captura: ${new Date(data.actualizado).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',hour12:false})}. Cobertura: ${date(data.desde)} — ${date(data.hasta)}.`;
    function selectCommission(id,focusTarget){
      q('#commission-name').value=id;
      limit=20;
      draw();
      focusTarget.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
    function draw(){
      const filters={year:q('#commission-year').value,type:q('#commission-type').value,
        scope:q('#commission-scope').value,commission:q('#commission-name').value};
      const now=new Date();
      const population=historical(data.reuniones,{year:filters.year},now);
      const groups=ranking(population,filters);
      const past=historical(data.reuniones,filters,now);
      const stats=comparisonStats(groups,filters.commission);
      const selectedName=stats.selected?.name||names.find(([id])=>id===filters.commission)?.[1];
      drawActivity(filters.commission,selectedName,now);
      comparison={groups,stats,commission:filters.commission,selectedName};
      q('#commission-metrics').innerHTML=comparisonMetrics(groups,stats);
      q('#commission-selected').innerHTML=selectedSummary(groups,stats,selectedName);
      q('#commission-mix').innerHTML=meetingMix(selectedName?groups.filter(g=>g.id===filters.commission):groups,filters);
      q('#commission-ranking').innerHTML=comparisonTable(groups,filters.commission);
      q('#commission-ranking').closest('details').hidden=!groups.length;
      q('#commission-status').textContent=`${countLabel(past.length)}. ${q('#commission-selected').textContent.trim()}`;
      drawSwarm();
      q('#commission-next').innerHTML=agenda(data,filters);
      q('#commission-history').innerHTML=past.slice(0,limit).map(r=>`<details class="commission-record"><summary><time>${esc(date(r.fecha))}${r.hora?` · ${esc(r.hora)}`:''}</time><span>${esc(pretty(r.nombre_comision))}</span><small>${types[r.tipo_id]} <span data-scope="${r.alcance}">${scopeLabel[r.alcance]}</span></small></summary><div><p>${esc(pretty(r.salon))} · ${esc(r.ubicacion)}</p>${r.detalle_incompleto?'<p class="note">El detalle diario está vacío; se conserva la convocatoria del calendario mensual.</p>':''}${r.notas?`<p class="commission-notes">${esc(r.notas)}</p>`:''}<p><a href="${esc(r.url)}" target="_blank" rel="noopener">Ver convocatoria y temario oficial ↗</a></p><p class="note">Primera observación: ${date(r.primera_observacion.slice(0,10))}. Última: ${date(r.ultima_observacion.slice(0,10))}. ${r.versiones} ${r.versiones===1?'versión registrada':'versiones registradas'}.</p></div></details>`).join('')||'<p>No hay convocatorias pasadas en esta selección.</p>';
      q('#commission-more').hidden=past.length<=limit;
    }
    root.querySelectorAll('select').forEach(s=>s.addEventListener('change',()=>{limit=20;draw();}));
    q('#commission-ranking').addEventListener('click',event=>{
      const button=event.target.closest('button[data-commission]');
      if(button)selectCommission(button.dataset.commission,event.currentTarget);
    });
    q('#commission-more').onclick=()=>{limit+=20;draw();};
    draw();root.dataset.ready='1';
  }catch(error){console.error(error);root.innerHTML='<h2>Comisiones</h2><p role="status">No se pudo cargar el historial. Revisá la conexión y volvé a intentarlo.</p><button type="button">Reintentar cargar comisiones</button>';root.querySelector('button').onclick=renderCommissions;}
}
