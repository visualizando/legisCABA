import {bindCheckboxFilter,checkedValues} from './checkbox-filter.mjs?v=20261205-ux';
import {eligible,historical,upcoming,ranking,comparisonStats,swarmLayout,monthly,localNow,commissionLeadership} from './commissions-model.mjs?v=20261205-presidencias';
import {personAutocomplete} from './person-autocomplete.mjs?v=20261016-explicacion';
import {politicalSpaceLookup} from './model.mjs?v=20261205-ux';
import {blockBadge,displayName} from './people-ui.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pretty=s=>s.toLocaleLowerCase('es-AR').replace(/(^|\s)\p{L}/gu,c=>c.toLocaleUpperCase('es-AR'));
const date=s=>new Date(s+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'short',year:'numeric'});
const source='<a href="https://parlamentaria.legislatura.gob.ar/pages/calendar.aspx" target="_blank" rel="noopener" data-icon-after="external">Agenda oficial</a>';
const officialPeople='https://parlamentaria.legislatura.gob.ar/pages/legislador.aspx?id=';
let request;
let rosterRequest;
async function load(){
  if(!request)request=fetch('data/comisiones.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Agenda no disponible');return r.json();}).catch(e=>{request=null;throw e;});
  return request;
}
function loadRosters(){
  rosterRequest??=fetch('data/composicion-comisiones.json',{cache:'no-cache'}).then(response=>{
    if(!response.ok)throw Error('Composición no disponible');
    return response.json();
  }).catch(error=>{rosterRequest=null;throw error;});
  return rosterRequest;
}
export async function commissionPresident(id){
  if(!/^\d+$/.test(id))return '';
  const {comisiones}=await loadRosters();
  return comisiones[id]?.integrantes.find(member=>/^president[ea]$/i.test(member.cargo))?.nombre||'';
}
const types={'1':'Diputados','2':'Asesores'};
const scopes={single:'Sin mención de conjunta',joint:'Conjuntas',unknown:'Sin detalle'};
const scopeLabel={single:scopes.single,joint:'Conjunta',unknown:scopes.unknown};
const fmt=new Intl.NumberFormat('es-AR',{maximumFractionDigits:1});
const countLabel=count=>`${count} ${count===1?'convocatoria':'convocatorias'}`;
function meeting(r){return `<li class="commission-meeting"><time datetime="${esc(r.fecha)}T${esc(r.hora||'00:00')}-03:00"><strong>${esc(date(r.fecha))}</strong><span>${esc(r.hora||'Hora a confirmar')} h</span></time><div><a href="${esc(r.url)}" target="_blank" rel="noopener" data-icon-after="external">${esc(pretty(r.nombre_comision))}</a><p>${types[r.tipo_id]} · ${scopeLabel[r.alcance]}${r.salon?` · ${esc(pretty(r.salon))}`:''}</p></div></li>`;}
function agenda(data,filters={},limit=6){
  const rows=upcoming(data.reuniones,filters);
  const stale=(Date.now()-new Date(data.actualizado).getTime())/86400000>2;
  return `${stale?'<p class="commission-stale">La captura tiene más de dos días. Consultá la agenda oficial para confirmar horarios.</p>':''}${rows.length?`<ol class="commission-agenda">${rows.slice(0,limit).map(meeting).join('')}</ol>${rows.length>limit?`<p class="note">${rows.length-limit} convocatorias más en la ${source}.</p>`:''}`:'<p>No hay próximas reuniones de diputados o asesores publicadas en la captura para esta selección.</p>'}<p class="note">Horarios de Buenos Aires. Consulta hasta el ${date(data.hasta)}. ${source}.</p>`;
}
function activityBars(target,series,heading,{annual=false,reference}={}){
  const width=Math.max(annual?150:240,target.clientWidth),height=annual?88:160,left=annual?8:28,right=annual?8:12,top=30,bottom=24;
  const peak=Math.max(1,...(reference||series).map(item=>item.count));
  const bars=globalThis.d3.scaleBand(series.map(item=>item.period),[left,width-right])
    .paddingInner(annual ? .55 : .22).paddingOuter(.1);
  const x=item=>bars(item.period)+bars.bandwidth()/2;
  const y=n=>height-bottom-n/peak*(height-top-bottom);
  const label=period=>annual?period:new Date(period+'-15T12:00:00').toLocaleDateString('es-AR',{month:'short',year:'numeric'});
  const years=globalThis.d3.groups(series,item=>item.period.slice(0,4));
  const stagger=!annual&&bars.step()<15;
  const patternId=`${target.id}-unknown`;
  const description=series.map((item,i)=>`${label(item.period)}: ${item.count}${reference?` de ${reference[i].count} en todas las comisiones`:''}`).join('; ');
  target.innerHTML=`<svg viewBox="0 0 ${width} ${height}" height="${height}" role="img" aria-label="${esc(heading)}" aria-description="${esc(description)}">
    <defs><pattern id="${patternId}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="4" fill="var(--ink)"/></pattern></defs>
    <path d="M${left},${y(0)}H${width-right}" stroke="var(--line)" fill="none"/>
    ${annual?'':years.slice(1).map(([,items])=>{
      const boundary=x(items[0])-bars.step()/2;
      return `<path class="commission-year-divider" d="M${boundary},${top-6}V${y(0)}"/>`;
    }).join('')}
    ${annual?'':`<text x="${left-7}" y="${y(0)+3}" text-anchor="end">0</text>`}
    ${reference?reference.map(item=>item.count?`<rect class="commission-activity-reference" x="${bars(item.month)}" y="${y(item.count)}" width="${bars.bandwidth()}" height="${y(0)-y(item.count)}"><title>${esc(label(item.month))} · Todas las comisiones: ${item.count}</title></rect>`:'').join(''):''}
    ${series.map(item=>{
      let base=0;
      return Object.entries(item.scopes).map(([scope,count])=>{
        const bottom=y(base);
        base+=count;
        const pattern=scope==='unknown'?` style="fill:url(#${patternId})"`:'';
        return count?`<rect x="${bars(item.period)}" y="${y(base)}" width="${bars.bandwidth()}" height="${bottom-y(base)}" data-scope="${scope}"${pattern}><title>${esc(label(item.period))} · ${scopes[scope]}: ${count}</title></rect>`:'';
      }).join('');
    }).join('')}
    ${series.map((item,index)=>{
      if(!annual&&!item.count)return '';
      const offset=stagger&&index%2?11:0;
      return `<text class="commission-activity-total" x="${x(item)}" y="${y(item.count)-5-offset}" text-anchor="middle">${item.count}</text>`;
    }).join('')}
    ${years.map(([year,items])=>`<text x="${(x(items[0])+x(items.at(-1)))/2}" y="${height-4}" text-anchor="middle">${year}</text>`).join('')}</svg>`;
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
    ${most[0].total? `<div><dt>${most.length===1?'Comisión que más veces se reunió':'Comisiones que más veces se reunieron'}</dt><dd>${most[0].total}<small>${most.length===1?esc(pretty(most[0].name)):`${most.length} comisiones empatadas`}</small></dd></div>`:''}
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

function commissionProfile(name,roster,capture,spaceForBlock,emptyMessage='La composición de esta comisión no está disponible en la captura oficial.',historicalNote=''){
  const members=roster?.integrantes||[];
  const authorities=members.filter(member=>member.cargo!=='Vocal');
  const person=member=>`<a href="${officialPeople}${encodeURIComponent(member.id)}" target="_blank" rel="noopener">${esc(displayName(member.nombre))}</a>`;
  return `<div class="commission-profile-heading">
    <div><p class="note">Ficha de comisión</p><h3 id="commission-profile-title">${esc(pretty(name))}</h3></div>
    ${roster?`<a class="action-link" href="${esc(roster.fuente)}" target="_blank" rel="noopener" data-icon-after="external">Ficha oficial</a>`:''}
  </div>
  ${members.length?`<p class="note">${members.length} integrantes · Composición publicada al ${esc(date(capture))}</p>
    ${authorities.length?`<dl class="commission-authorities">${authorities.map(member=>`<div><dt>${esc(member.cargo)}</dt><dd class="person-identity">${person(member)} ${blockBadge(member.bloque,spaceForBlock(member.bloque).color)}</dd></div>`).join('')}</dl>`:''}
    <details><summary>Ver los ${members.length} integrantes</summary>
      <div class="table-scroll"><table><thead><tr><th scope="col">Integrante</th><th scope="col">Cargo</th><th scope="col">Bloque</th><th scope="col">Desde</th></tr></thead>
      <tbody>${members.map(member=>`<tr><th scope="row">${person(member)}</th><td>${esc(member.cargo)}</td><td>${blockBadge(member.bloque,spaceForBlock(member.bloque).color)}</td><td>${esc(member.desde)}</td></tr>`).join('')}</tbody></table></div>
    </details>`:`<p class="note">${emptyMessage}</p>${historicalNote}`}`;
}

async function renderLeadership(target, names, spaceForBlock) {
  target.innerHTML = '<p class="note" role="status">Cargando composición…</p>';
  try {
    const {captura, comisiones} = await loadRosters();
    const {chairs, covered, total, blocks} = commissionLeadership(comisiones, names);
    if (!covered) {
      target.innerHTML = '<p class="note">La captura disponible no identifica presidencias.</p>';
      return;
    }

    const pct = new Intl.NumberFormat('es-AR', {style: 'percent', maximumFractionDigits: 1});
    const shares = blocks.map(([block, count]) => ({
      block, count, color: block === 'Bloque sin identificar' ? 'var(--muted)' : spaceForBlock(block).color,
      label: `${block}: ${count} de ${covered} (${pct.format(count / covered)})`,
    }));
    const crossRoles = chairs.filter(person => person.viceChairs.some(role => !person.chairs.some(chair => chair.id === role.id)));
    const link = role => `<a href="${esc(role.url)}" target="_blank" rel="noopener">${esc(pretty(role.name))}</a>`;
    const list = (roles, showTitle = false) => roles.length
      ? `<ul>${roles.map(role => `<li>${link(role)}${showTitle ? ` <small>${esc(role.title)}</small>` : ''}</li>`).join('')}</ul>`
      : '<p class="note">Sin cargos registrados.</p>';

    target.innerHTML = `
      <p class="note">Composición al ${esc(date(captura))} · ${covered === total ? `${covered} presidencias` : `${covered} de ${total} presidencias identificadas`}.</p>
      <figure class="commission-president-share" id="commission-presidencies">
        <figcaption data-export-ignore><h3>Presidencias por bloque</h3></figcaption>
        <div class="commission-president-bar" role="img" aria-label="${esc(shares.map(item => item.label).join('. '))}">
          ${shares.map(item => `<span style="flex-grow:${item.count};--block-color:${esc(item.color)}" title="${esc(item.label)}"></span>`).join('')}
        </div>
        <ul class="commission-president-key">${shares.map(item => `<li><i aria-hidden="true" style="--block-color:${esc(item.color)}"></i>
          <span>${esc(item.block)}</span> <strong>${item.count}</strong> <small>${pct.format(item.count / covered)}</small></li>`).join('')}</ul>
      </figure>
      <div class="commission-role-controls">
        <div class="votes-person-control">
          <label for="commission-president-person">Buscar legislador/a</label>
          <div class="votes-person-input">
            <input type="search" id="commission-president-person" placeholder="Buscar por nombre o apellido" autocomplete="off"
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="commission-president-options">
            <button type="button" aria-label="Quitar legislador seleccionado" id="commission-president-clear" hidden data-icon="close"></button>
          </div>
          <ul id="commission-president-options" role="listbox" aria-label="Legisladores encontrados" hidden></ul>
        </div>
        <p class="note"><strong>${crossRoles.length} de ${chairs.length}</strong> también vicepresiden otra comisión.</p>
      </div>
      <div id="commission-president-roles" aria-live="polite"></div>
      <details class="commission-president-directory"><summary>Ver todas las presidencias y sus cruces</summary>
        <div class="table-scroll"><table><thead><tr><th scope="col">Legislador/a</th><th scope="col">Presidencias</th><th scope="col">Vicepresidencias</th></tr></thead>
          <tbody>${chairs.map(person => `<tr><th scope="row" class="person-identity">${esc(displayName(person.name))} ${blockBadge(person.block,spaceForBlock(person.block).color)}</th>
            <td><strong>${person.chairs.length}</strong>${list(person.chairs)}</td>
            <td><strong>${person.viceChairs.length}</strong>${person.viceChairs.length ? list(person.viceChairs, true) : ''}</td></tr>`).join('')}</tbody>
        </table></div>
      </details>`;

    const input = target.querySelector('#commission-president-person');
    const clear = target.querySelector('#commission-president-clear');
    const roles = target.querySelector('#commission-president-roles');
    function draw(id) {
      clear.hidden = !input.value;
      const person = chairs.find(candidate => candidate.id === id);
      if (!person) {
        roles.replaceChildren();
        return;
      }
      const color = person.block ? spaceForBlock(person.block).color : 'var(--muted)';
      const roleRow = (label, items, showTitle = false) => `<div><dt>${label} <span>${items.length}</span></dt>
        <dd>${items.length ? items.map(role => `${link(role)}${showTitle ? ` <small>(${esc(role.title)})</small>` : ''}`).join(' · ') : '—'}</dd></div>`;
      roles.innerHTML = `${blockBadge(person.block,color)}
        <dl class="commission-role-map">
          ${roleRow('Preside', person.chairs)}
          ${roleRow('Vicepreside', person.viceChairs, true)}
        </dl>`;
    }
    const autocomplete = personAutocomplete(input, target.querySelector('#commission-president-options'), chairs, draw);
    clear.addEventListener('click', () => {
      autocomplete.clear();
      input.focus();
    });
    const initial = crossRoles[0] ?? chairs[0];
    input.value = initial.name;
    draw(initial.id);
  } catch {
    target.innerHTML = '<p class="note" role="status">No se pudo cargar la composición de las comisiones.</p><button type="button">Reintentar</button>';
    target.querySelector('button').addEventListener('click', () => renderLeadership(target, names, spaceForBlock));
  }
}

function comparisonSwarm(target,tip,{groups,stats,commission,selectedName},selectCommission){
  if(!groups.length){
    target.replaceChildren();
    tip.textContent='No hay comisiones con convocatorias registradas en este período.';
    return;
  }
  if(groups[0].total===0){
    target.replaceChildren();
    tip.textContent='No hay convocatorias para los filtros elegidos.';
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
      aria-pressed="${point===current}" aria-label="${esc(describe(point))}"><title>${esc(describe(point))}</title></circle>
      <text class="commission-dot-count${point.outside?' outside':''}" x="${point.x}" y="${middle+point.y}"
        text-anchor="middle" dominant-baseline="central" aria-hidden="true"${point.total>=100?' font-size="7"':''}>${point.total}</text>`).join('')}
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
  const shownScopes=filters.scope;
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

function comparisonTable(groups){
  return groups.map(g=>`<tr><th scope="row">${esc(pretty(g.name))}</th>
    <td>${g.total}</td><td>${g.deputies}</td><td>${g.advisors}</td>
    <td>${g.scopes['1'].joint+g.scopes['2'].joint}</td></tr>`).join('');
}
export async function renderMiniAgenda(){
  const root=document.querySelector('#home-agenda');
  if(!root||root.dataset.ready)return;
  root.innerHTML='<p role="status">Cargando próximas reuniones…</p>';
  try{const data=await load();root.innerHTML=`<div class="commission-mini-heading"><h2>Próximas reuniones</h2><a href="#comisiones" data-icon-after="arrow-right">Explorar comisiones</a></div>${agenda(data,{},4)}`;root.dataset.ready='1';}
  catch{root.innerHTML='<h2>Próximas reuniones</h2><p>No se pudo cargar la agenda.</p><button type="button">Reintentar cargar agenda</button>';root.querySelector('button').onclick=renderMiniAgenda;}
}
export async function renderCommissions(monitor){
  const root=document.querySelector('#view-comisiones');
  if(root.dataset.ready)return;
  root.innerHTML='<p role="status">Cargando historial de comisiones…</p>';
  try{
    const data=await load(),rows=eligible(data.reuniones);
    const years=[...new Set(rows.filter(r=>r.fecha<=localNow().slice(0,10)).map(r=>r.fecha.slice(0,4)))].sort().reverse();
    const names=[...new Map(rows.map(r=>[r.agrupacion,r.nombre_comision])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'es'));
    root.innerHTML=`<header class="commission-intro"><h2>El trabajo en comisiones</h2><p>Cuántas reuniones se convocan y qué viene en la agenda.</p></header><p class="note">Convocatorias publicadas de diputados y asesores, incluidas comisiones especiales y Labor Parlamentaria. La agenda no confirma realización ni asistencia.</p>
      <section class="commission-leadership" aria-labelledby="commission-leadership-title">
        <h2 id="commission-leadership-title">Quién preside las comisiones</h2>
        <div id="commission-leadership"></div>
      </section>
      <figure class="commission-activity"><figcaption><h3 id="commission-activity-title"></h3><p class="note">Convocatorias de diputados y asesores · todo el ciclo · primer y último año parciales</p></figcaption><div id="commission-activity-bars"></div><ul class="commission-activity-key" id="commission-activity-key"></ul><h3 id="commission-annual-title">Convocatorias por año</h3><div id="commission-activity-years"></div></figure>
      <div class="section-tools commission-filters">
        <label>Período estadístico<select id="commission-year"><option value="all">Todo el ciclo</option>${years.map(y=>`<option>${y}</option>`).join('')}</select></label>
        <label>Comisión<select id="commission-name"><option value="all">Todas las comisiones</option>${names.map(([id,n])=>`<option value="${esc(id)}">${esc(pretty(n))}</option>`).join('')}</select></label>
        <fieldset class="filter-options" id="commission-type"><legend>Tipo de reunión</legend>
          ${Object.entries(types).map(([id,name])=>`<label><input type="checkbox" value="${id}" checked> ${name}</label>`).join('')}
        </fieldset>
        <fieldset class="filter-options" id="commission-scope"><legend>Modalidad</legend>
          ${Object.entries(scopes).map(([id,name])=>`<label><input type="checkbox" value="${id}" checked> ${name}</label>`).join('')}
        </fieldset>
      </div>
      <p class="note" id="commission-capture"></p><p class="sr-only" role="status" id="commission-status"></p>
      <section class="commission-profile" id="commission-profile" aria-labelledby="commission-profile-title" hidden></section>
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
          <div class="sr-only" id="commission-ranking-data"><table>
              <caption>Convocatorias por comisión</caption>
              <thead><tr><th scope="col">Comisión</th><th scope="col">Total</th><th scope="col">Diputados</th><th scope="col">Asesores</th><th scope="col">Conjuntas</th></tr></thead>
              <tbody id="commission-ranking"></tbody>
            </table>
          </div>
        </section>
        <aside class="commission-next" aria-labelledby="commission-next-title"><h3 id="commission-next-title">Próximas reuniones</h3><p class="note">La agenda usa los filtros de tipo, modalidad y comisión para las fechas futuras.</p><div id="commission-next"></div></aside>
      </div>
      <section class="commission-history" aria-labelledby="commission-history-title"><h3 id="commission-history-title">Historial de convocatorias</h3><p class="note">Fechas pasadas de la agenda oficial. Abrí una convocatoria para ver sus notas y su registro de observación.</p><div id="commission-history"></div><button type="button" id="commission-more">Mostrar más convocatorias</button></section>
      <details class="commission-method"><summary>Cómo leer estos datos</summary><p>La carga comienza el ${date(data.desde)}. Las estadísticas incluyen convocatorias hasta la hora actual de Buenos Aires. Se excluyen actos protocolares, audiencias y actividades sin comisión identificada. Las comisiones especiales y Labor Parlamentaria sin ID de comisión se agrupan por el nombre publicado del originador.</p><p>Cada convocatoria cuenta una vez por ID, para la comisión principal publicada. Una convocatoria se marca como conjunta si sus notas indican que incluye un tramo con otra comisión. La categoría «Sin mención de conjunta» aproxima las exclusivas y «Sin detalle» indica que faltó el detalle diario para clasificarla.</p><p>La comparación incluye las comisiones con al menos una convocatoria de cualquier tipo en el período elegido. Pueden quedar en cero al filtrar por tipo o modalidad. Al elegir una comisión, su puesto usa los mismos filtros y el promedio del resto la excluye. Los meses sin convocatorias registradas se muestran en cero dentro del período cubierto. El año en curso es parcial. Los nombres corresponden a cada publicación y no prueban continuidad institucional entre períodos.</p><p>Un detalle diario está vacío en la primera carga. Su convocatoria se conserva desde el calendario mensual. El historial de cambios empieza con la primera captura. Se conservan versiones y observaciones en SQLite. Los registros que dejaron de aparecer en un rango actualizado se conservan en la base y quedan fuera de estas estadísticas.</p><p>Los temarios completos están enlazados en cada convocatoria. ${source}.</p></details>`;
    let limit=20;
    const q=s=>root.querySelector(s);
    const spaceForBlock=politicalSpaceLookup(monitor);
    renderLeadership(q('#commission-leadership'),new Map(names),spaceForBlock);
    let profileCommission;
    async function drawProfile(commission,name){
      if(commission===profileCommission)return;
      profileCommission=commission;
      const target=q('#commission-profile');
      target.hidden=!name;
      if(!name)return;
      if(commission.startsWith('originador:')){
        const history=commission==='originador:Comisión Especial de Cambio Climático'
          ? '<p class="note"><a href="https://www.legislatura.gob.ar/AgendaLCABADetalle/4721/29854">Convocatoria constitutiva del 30/4/2026</a> · <a href="https://www.legislatura.gob.ar/posts/se-constituyeron-las-comisiones-de-salud-y-cambio-climatico.html">Integración histórica de 2024</a></p>'
          : '';
        target.innerHTML=commissionProfile(name,null,null,spaceForBlock,'La agenda identifica este organismo por nombre. La composición vigente no está verificada.',history);
        return;
      }
      target.innerHTML=`<h3 id="commission-profile-title">${esc(pretty(name))}</h3><p class="note" role="status">Cargando composición…</p>`;
      try{
        const data=await loadRosters();
        if(commission===profileCommission)target.innerHTML=commissionProfile(name,data.comisiones[commission],data.captura,spaceForBlock);
      }catch{
        if(commission===profileCommission){
          target.innerHTML=commissionProfile(name,null,null,spaceForBlock,'No se pudo cargar la composición.');
          profileCommission=undefined;
        }
      }
    }
    const activityStart=data.desde.slice(0,7);
    const activity=q('#commission-activity-bars');
    const activityYears=q('#commission-activity-years');
    let activityMonths,activityReference,annualSeries,activityHeading,annualHeading,activityCommission;
    function drawActivity(commission,selectedName,now){
      if(commission===activityCommission)return;
      activityCommission=commission;
      activityHeading=selectedName?`Actividad mensual · ${pretty(selectedName)}`:'Actividad mensual de todas las comisiones';
      const end=[data.hasta.slice(0,7),localNow(now).slice(0,7)].sort()[0];
      const allMonths=monthly(historical(data.reuniones,{},now),'all',activityStart,end);
      activityReference=commission==='all'?undefined:allMonths;
      activityMonths=activityReference?monthly(historical(data.reuniones,{commission},now),'all',activityStart,end):allMonths;
      const hasUnknown=activityMonths.some(month=>month.scopes.unknown>0);
      const shownScopes=hasUnknown?Object.keys(scopes):['single','joint'];
      q('#commission-activity-title').textContent=activityHeading;
      q('#commission-activity-key').innerHTML=shownScopes.map(scope=>`<li data-scope="${scope}">${scopes[scope]}</li>`).join('')
        +(activityReference?'<li class="commission-reference-key">Total mensual de todas las comisiones</li>':'');
      const byYear=new Map();
      for(const month of activityMonths){
        const period=month.month.slice(0,4);
        if(!byYear.has(period))byYear.set(period,{period,count:0,scopes:{single:0,joint:0,unknown:0}});
        const year=byYear.get(period);
        year.count+=month.count;
        for(const scope of Object.keys(scopes))year.scopes[scope]+=month.scopes[scope];
      }
      annualSeries=[...byYear.values()];
      annualHeading=selectedName?`Convocatorias por año · ${pretty(selectedName)}`:'Convocatorias por año';
      q('#commission-annual-title').textContent=annualHeading;
      activityMonths=activityMonths.map(month=>({...month,period:month.month}));
      activityBars(activity,activityMonths,activityHeading,{reference:activityReference});
      activityBars(activityYears,annualSeries,annualHeading,{annual:true});
    }
    const swarm=q('#commission-swarm'),tip=q('#commission-swarm-tip');
    let comparison,swarmWidth;
    function drawSwarm(){
      swarmWidth=swarm.clientWidth;
      comparisonSwarm(swarm,tip,comparison,selectCommission);
    }
    const observer=new ResizeObserver(entries=>{
      for(const {target} of entries){
        if(target===activity&&activityMonths)activityBars(activity,activityMonths,activityHeading,{reference:activityReference});
        if(target===activityYears&&annualSeries)activityBars(activityYears,annualSeries,annualHeading,{annual:true});
        if(target===swarm&&comparison&&swarm.clientWidth!==swarmWidth)drawSwarm();
      }
    });
    observer.observe(activity);
    observer.observe(activityYears);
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
      const selectedTypes=checkedValues(q('#commission-type'));
      const filters={year:q('#commission-year').value,type:selectedTypes.length===1?selectedTypes[0]:'all',
        scope:checkedValues(q('#commission-scope')),commission:q('#commission-name').value};
      const now=new Date();
      const population=historical(data.reuniones,{year:filters.year},now);
      const groups=ranking(population,filters);
      const past=historical(data.reuniones,filters,now);
      const stats=comparisonStats(groups,filters.commission);
      const selectedName=stats.selected?.name||names.find(([id])=>id===filters.commission)?.[1];
      drawProfile(filters.commission,selectedName);
      drawActivity(filters.commission,selectedName,now);
      comparison={groups,stats,commission:filters.commission,selectedName};
      q('#commission-metrics').innerHTML=comparisonMetrics(groups,stats);
      q('#commission-selected').innerHTML=selectedSummary(groups,stats,selectedName);
      q('#commission-mix').innerHTML=meetingMix(selectedName?groups.filter(g=>g.id===filters.commission):groups,filters);
      q('#commission-ranking').innerHTML=comparisonTable(groups);
      q('#commission-ranking-data').hidden=!groups.length;
      q('#commission-status').textContent=`${countLabel(past.length)}. ${q('#commission-selected').textContent.trim()}`;
      drawSwarm();
      q('#commission-next').innerHTML=agenda(data,filters);
      q('#commission-history').innerHTML=past.slice(0,limit).map(r=>`<details class="commission-record"><summary data-icon-after="chevron-right"><time>${esc(date(r.fecha))}${r.hora?` · ${esc(r.hora)}`:''}</time><span>${esc(pretty(r.nombre_comision))}</span><small>${types[r.tipo_id]} <span data-scope="${r.alcance}">${scopeLabel[r.alcance]}</span></small></summary><div><p>${esc(pretty(r.salon))} · ${esc(r.ubicacion)}</p>${r.detalle_incompleto?'<p class="note">El detalle diario está vacío; se conserva la convocatoria del calendario mensual.</p>':''}${r.notas?`<p class="commission-notes">${esc(r.notas)}</p>`:''}<p><a href="${esc(r.url)}" target="_blank" rel="noopener" data-icon-after="external">Ver convocatoria y temario oficial</a></p><p class="note">Primera observación: ${date(r.primera_observacion.slice(0,10))}. Última: ${date(r.ultima_observacion.slice(0,10))}. ${r.versiones} ${r.versiones===1?'versión registrada':'versiones registradas'}.</p></div></details>`).join('')||'<p>No hay convocatorias pasadas en esta selección.</p>';
      q('#commission-more').hidden=past.length<=limit;
    }
    const resetAndDraw=()=>{limit=20;draw();};
    root.querySelectorAll('.commission-filters select').forEach(select=>select.addEventListener('change',resetAndDraw));
    for(const field of root.querySelectorAll('.commission-filters fieldset')){
      bindCheckboxFilter(field,resetAndDraw);
    }
    q('#commission-more').onclick=()=>{limit+=20;draw();};
    draw();root.dataset.ready='1';
  }catch(error){console.error(error);root.innerHTML='<h2>Comisiones</h2><p role="status">No se pudo cargar el historial. Revisá la conexión y volvé a intentarlo.</p><button type="button">Reintentar cargar comisiones</button>';root.querySelector('button').onclick=()=>renderCommissions(monitor);}
}
