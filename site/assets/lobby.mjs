import {lobbyProjects, lobbyRanking, lobbyIntervals, commissionProjects, median, flowStages, lobbyPaths} from './lobby-model.mjs?v=20261204-sankey-paleta';
import {bindCheckboxFilter, checkedValues} from './checkbox-filter.mjs?v=20261205-ux';
import {projectTypeFilters, politicalSpaceLookup} from './model.mjs?v=20261205-ux';
import {loadingMarkup} from './loading.mjs';
import {blockBadge} from './people-ui.mjs';

const fmt = new Intl.NumberFormat('es-AR');
const percent = new Intl.NumberFormat('es-AR', {style: 'percent', maximumFractionDigits: 1});
const date = day => day.split('-').reverse().join('/');
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

async function load(name) {
  const response = await fetch(`data/${name}.json`, {cache: 'no-cache'});
  if (!response.ok) throw new Error(`No se pudo cargar ${name}`);
  return response.json();
}

function pagerMarkup(id, label) {
  return `<div class="project-toolbar lobby-pager" id="${id}">
    <p data-range role="status"></p>
    <div class="pagination">
      <button type="button" data-prev aria-label="Página anterior ${label}">←</button>
      <span data-page></span>
      <button type="button" data-next aria-label="Página siguiente ${label}">→</button>
    </div>
  </div>`;
}

function bindPager(toolbar, render) {
  const size = 8;
  const prev = toolbar.querySelector('[data-prev]');
  const next = toolbar.querySelector('[data-next]');
  let page = 0;
  let rows = [];
  function draw() {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const offset = page * size;
    toolbar.hidden = rows.length === 0;
    toolbar.querySelector('[data-range]').textContent = rows.length
      ? `${fmt.format(offset + 1)}–${fmt.format(Math.min(rows.length, offset + size))} de ${fmt.format(rows.length)}` : '';
    toolbar.querySelector('[data-page]').textContent = `${page + 1} / ${pages}`;
    prev.disabled = page === 0;
    next.disabled = page === pages - 1;
    render(rows.slice(offset, offset + size));
  }
  for (const [button, other, step] of [[prev, next, -1], [next, prev, 1]]) {
    button.addEventListener('click', () => {
      page += step;
      draw();
      if (button.disabled) other.focus({preventScroll: true});
    });
  }
  return results => {
    rows = results;
    page = 0;
    draw();
  };
}

const typeChecks = (id, all = false) => `<fieldset id="${id}" class="filter-options"><legend>Tipo de proyecto</legend>
  ${projectTypeFilters.map(category => `<label><input type="checkbox" value="${category.id}" ${all || category.id === 'ley' ? 'checked' : ''}> ${category.label}</label>`).join('')}
</fieldset>`;

function renderFlow(target, projects, totalProjects, grouping) {
  const paths = lobbyPaths(projects, grouping);
  const origins = new Map();
  for (const {origin, count} of paths) {
    if (!origins.has(origin.id)) origins.set(origin.id, {...origin, count: 0});
    origins.get(origin.id).count += count;
  }
  const originIds = [...origins.values()].sort((a, b) =>
    a.order - b.order || b.count - a.count || a.label.localeCompare(b.label, 'es')).map(origin => origin.id);
  const columns = [12, 177, 342, 507];
  const scale = 150 / Math.max(1, totalProjects);
  // Unlabeled lanes reserve space for routes that skip a stage and continue.
  const layout = [originIds, [0, null, 1, 2], [0, null, 1], [0]];
  const routes = paths.map(path => {
    const last = path.stages.findLastIndex(index => index !== null);
    const lanes = path.stages.slice(0, last + 1).map((index, stage) => layout[stage].indexOf(index));
    return {path, lanes, points: []};
  });
  function compareNext(a, b, stage) {
    for (let next = stage + 1; next < layout.length; next++) {
      const first = a.lanes[next] ?? Infinity;
      const second = b.lanes[next] ?? Infinity;
      if (first !== second) return first - second;
    }
    return a.points.at(-1)?.y - b.points.at(-1)?.y || 0;
  }
  const nodes = layout.flatMap((lanes, stage) => {
    let offset = 43;
    return lanes.flatMap((index, lane) => {
      const passing = routes.filter(route => route.lanes[stage] === lane);
      const count = passing.reduce((sum, route) => sum + route.path.count, 0);
      if (!count) return [];
      const origin = stage === 0 ? origins.get(index) : null;
      const node = {key: `${stage}-${index}`, x: columns[stage], y: offset, count,
        label: origin?.label ?? flowStages[stage].nodes[index], color: origin?.color};
      passing.sort((a, b) => compareNext(a, b, stage));
      for (const route of passing) {
        route.points.push({x: node.x, y: offset});
        offset += route.path.count * scale;
      }
      offset += grouping && stage === 0 ? 24 : 32;
      return index === null ? [] : [node];
    });
  });

  const describe = path => path.stages.map((index, stage) => stage === 0 ? path.origin.label : flowStages[stage].nodes[index] ?? '—');
  function edge(points, offset = 0) {
    return points.slice(1).map(({x, y}, index) => {
      const from = points[index];
      const middle = (from.x + x) / 2;
      return `C${middle},${from.y + offset} ${middle},${y + offset} ${x},${y + offset}`;
    }).join(' ');
  }
  const ribbons = routes.map(({path, points}) => {
    const width = path.count * scale;
    return {...path, sanctioned: path.stages[3] === 0,
      shape: `M${points[0].x},${points[0].y} ${edge(points)} v${width} ${edge([...points].reverse(), width)} Z`,
      label: `${describe(path).filter(label => label !== '—').join(' → ')} · ${fmt.format(path.count)}`};
  });

  const d3 = globalThis.d3;
  const svg = d3.select(target.querySelector('svg'));
  const height = Math.max(332, ...nodes.map(node => node.y + node.count * scale + 16));
  svg.attr('viewBox', `0 0 645 ${height}`);
  svg.selectAll('.lobby-flow-heading').attr('x', (_, index) => columns[index]);
  const animate = target.dataset.rendered && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const update = selection => animate ? selection.transition('lobby-flow').duration(320).ease(d3.easeCubicOut) : selection;
  function remove(selection) {
    update(selection).style('opacity', 0).remove();
  }

  const bands = svg.select('.lobby-flow-bands').selectAll('path').interrupt('lobby-flow')
    .data(ribbons, ribbon => ribbon.key).join(
      enter => enter.append('path').attr('class', 'lobby-ribbon').attr('d', ribbon => ribbon.shape).style('opacity', 0),
      existing => existing,
      remove,
    );
  bands.attr('data-sanction', ribbon => ribbon.sanctioned)
    .style('fill', ribbon => grouping ? ribbon.origin.color || 'var(--muted)' : null);
  bands.attr('tabindex', 0).attr('role', 'img').attr('aria-label', ribbon => ribbon.label)
    .on('focus pointerenter click', (_, ribbon) => { target.querySelector('.lobby-flow-readout').textContent = ribbon.label; });
  bands.selectAll('title').data(ribbon => [ribbon.label]).join('title').text(label => label);
  update(bands).attr('d', ribbon => ribbon.shape).style('opacity', null);

  const marks = svg.select('.lobby-flow-nodes').selectAll('g').interrupt('lobby-flow')
    .data(nodes, node => node.key).join(
      enter => {
        const group = enter.append('g').attr('transform', node => `translate(${node.x},${node.y})`).style('opacity', 0);
        group.append('rect').attr('x', -3).attr('width', 6).attr('height', 0);
        group.append('text').attr('class', 'lobby-flow-label').attr('y', -8);
        return group;
      },
      existing => existing,
      remove,
    );
  marks.select('rect').style('fill', node => node.color ?? null);
  marks.select('text').text(node => `${node.label} · ${fmt.format(node.count)}`);
  update(marks).attr('transform', node => `translate(${node.x},${node.y})`).style('opacity', null)
    .select('rect').attr('height', node => Math.max(1, node.count * scale));

  target.dataset.rendered = 'true';
  target.querySelector('.lobby-flow-total').textContent = `${fmt.format(projects.length)} expedientes presentados`;
  target.querySelector('.lobby-flow-scroll').hidden = !paths.length;
  target.querySelector('.lobby-flow-empty').hidden = Boolean(paths.length);
  target.querySelector('.lobby-path-data').hidden = !paths.length;
  target.querySelector('.lobby-flow-readout').textContent = paths.length ? 'Seleccioná un recorrido para ver su cantidad.' : '';
  target.querySelector('tbody').innerHTML = paths.map(path => `<tr>${describe(path).map(label => `<td>${escape(label)}</td>`).join('')}
    <td>${fmt.format(path.count)}</td></tr>`).join('');
}

function renderScatter(target, points, {heading, note, xLabel, yLabel, volume, outcome, bubbles = false}) {
  if (!points.length) {
    target.innerHTML = '';
    return;
  }
  const left = 56, top = 36, right = 510, bottom = 490;
  const max = Math.ceil(Math.max(1, ...points.map(point => point.x)) / 4) * 4;
  const x = value => left + (right - left) * value / max;
  const y = value => bottom - (bottom - top) * value;
  const middleX = median(points.map(point => point.x));
  const middleY = median(points.map(point => point.rate));
  const maxSize = Math.max(1, ...points.map(point => point.size));
  const groups = new Map();
  for (const point of points) {
    const key = `${point.x}:${point.rate}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(point);
  }
  const marks = [...groups.values()].map((group, index) => ({
    group, point: group[0], colors: [...new Set(group.map(point => point.color))],
    radius: bubbles ? Math.sqrt(Math.max(...group.map(point => point.size)) / maxSize) * 10 : 4.5,
    gradient: `${target.id}-color-${index}`,
  }));
  const legend = new Map(points.map(point => [point.space,point.color]));
  target.innerHTML = `
    <h3>${heading}</h3>
    <p class="note">${note} Las líneas marcan las medianas (${fmt.format(middleX)} ${volume} y ${percent.format(middleY)} ${outcome}).</p>
    <svg class="lobby-scatter" viewBox="0 0 538 538" role="group" aria-label="${heading}">
      <defs>${marks.filter(mark => mark.colors.length > 1).map(({gradient, colors}) => `
        <linearGradient id="${gradient}">${colors.map((color, index) => `
          <stop offset="${index / colors.length}" stop-color="${color}"/>
          <stop offset="${(index + 1) / colors.length}" stop-color="${color}"/>`).join('')}</linearGradient>`).join('')}</defs>
      <text x="${left}" y="15">${yLabel}</text>
      ${[0, .25, .5, .75, 1].map(value => `<line class="lobby-gridline" x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/>
        <text x="${left - 9}" y="${y(value) + 4}" text-anchor="end">${percent.format(value)}</text>`).join('')}
      ${[0, .25, .5, .75, 1].map(value => `<text x="${x(max * value)}" y="512" text-anchor="middle">${fmt.format(max * value)}</text>`).join('')}
      <line class="lobby-median" x1="${x(middleX)}" x2="${x(middleX)}" y1="${top}" y2="${bottom}"/>
        <line class="lobby-median" x1="${left}" x2="${right}" y1="${y(middleY)}" y2="${y(middleY)}"/>
      <text x="${(left + right) / 2}" y="532" text-anchor="middle">${xLabel}</text>
      ${marks.map(({group, point, colors, radius, gradient}, index) => {
        const label = group.map(item => item.detail).join(' · ');
        return `<circle tabindex="0" data-point="${index}" cx="${x(point.x)}" cy="${y(point.rate)}"
          r="${Math.max(3, radius)}" fill="${colors.length === 1 ? colors[0] : `url(#${gradient})`}"
          aria-label="${escape(label)}"><title>${escape(label)}</title></circle>`;
      }).join('')}
    </svg>
    <div class="legend lobby-political-legend" role="group" aria-label="Espacios políticos">${[...legend].map(([space,color])=>blockBadge(space,color)).join('')}</div>
    <div class="lobby-quadrants" aria-label="Lectura de los cuadrantes">
      <small>Arriba izquierda · Menos ${volume}, mayor tasa</small><small>Arriba derecha · Más ${volume}, mayor tasa</small>
      <small>Abajo izquierda · Menos ${volume}, menor tasa</small><small>Abajo derecha · Más ${volume}, menor tasa</small>
    </div>
    <p class="note lobby-point" role="status">Seleccioná un punto para ver el detalle.</p>`;
  target.querySelectorAll('[data-point]').forEach(point => {
    const show = () => {
      target.querySelector('.lobby-point').textContent = marks[Number(point.dataset.point)].group.map(item => item.detail).join(' · ');
    };
    point.addEventListener('focus', show);
    point.addEventListener('pointerenter', show);
    point.addEventListener('click', show);
  });
}

function mount(view, monitor, people, commissions, votes, rosters, {groupBadge, displayName, group}) {
  const spaceForBlock = politicalSpaceLookup(monitor);
  const {projects, meetings} = lobbyProjects(monitor, commissions, votes);
  const commissionNames = new Map(meetings.map(meeting => [meeting.agrupacion, meeting.nombre_comision]));
  const commissionOptions = [...commissionNames].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  const years = [...new Set(projects.map(project => project.fecha.slice(0, 4)))].sort().reverse();
  view.innerHTML = `
    <div class="lobby-controls">
      <label>Año de presentación<select id="lobby-year"><option value="">Todos los años</option>
        ${years.map(year => `<option>${year}</option>`).join('')}</select></label>
      <p class="note">Expedientes desde el ${date(monitor.desde)}. Datos al ${date(monitor.actualizado.slice(0, 10))}.</p>
    </div>
    <p id="lobby-status" class="sr-only" role="status"></p>
    <section class="lobby-panel lobby-flow-panel" aria-labelledby="lobby-flow-heading">
      <h2 id="lobby-flow-heading">¿Qué camino tomaron los proyectos?</h2>
      <p class="note">El origen surge de la letra del expediente. En esta captura no aparece un origen ciudadano identificado. Los hitos reflejan los registros disponibles al corte.</p>
      <div class="lobby-flow-controls">
        <div id="lobby-flow-origin" class="sort-controls" role="group" aria-label="Agrupar expedientes por origen">
          <button type="button" data-origin="type" aria-pressed="true">Tipo de origen</button>
          <button type="button" data-origin="block" aria-pressed="false">Bloque de origen</button>
        </div>
        ${typeChecks('lobby-flow-types', true)}
      </div>
      <p class="note" id="lobby-flow-block-note" hidden>El bloque del autor principal al presentar el expediente se agrupa en los espacios políticos de Panorama. Los expedientes no legislativos conservan su tipo de origen.</p>
      <div id="lobby-flow">
        <p class="note"><strong class="lobby-flow-total" role="status"></strong> · El grosor de las bandas usa la misma escala al cambiar los filtros.</p>
        <p class="note">Cada ramal termina en el último hito registrado. Si falta un registro intermedio, el flujo pasa directo al siguiente.</p>
        <div class="table-scroll lobby-flow-scroll">
          <svg class="lobby-flow" viewBox="0 0 645 332" role="group" aria-label="Flujo de expedientes por origen y último hito registrado">
            <g class="lobby-flow-bands"></g>
            ${flowStages.map(({label}, stage) => `<text class="lobby-flow-heading" x="${12 + stage * 165}" y="14">${label}</text>`).join('')}
            <g class="lobby-flow-nodes"></g>
          </svg>
        </div>
        <p class="empty lobby-flow-empty" hidden>Sin expedientes para esta selección.</p>
        <p class="note lobby-flow-readout"></p>
        <div class="sr-only lobby-path-data"><table>
            <caption>Expedientes por recorrido</caption>
            <thead><tr>${flowStages.map(stage => `<th scope="col">${stage.label}</th>`).join('')}<th scope="col">Expedientes</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
    </section>
    <div class="lobby-grid">
      <section class="lobby-panel" aria-labelledby="lobby-path">
        <h2 id="lobby-path">¿Hasta dónde llegaron?</h2>
        <p class="note">Cada barra usa como base los proyectos de ley presentados. Los registros de cada etapa tienen distinta cobertura.</p>
        <div id="lobby-stages"></div>
      </section>
      <section class="lobby-panel" aria-labelledby="lobby-timing">
        <h2 id="lobby-timing">¿Cuánto tardaron?</h2>
        <p class="note">Medianas en días corridos. Cada tramo tiene su propia muestra.</p>
        <label class="lobby-commission-filter">Comparar con una comisión<select id="lobby-commission">
          <option value="">Todas las comisiones</option>
          ${commissionOptions.map(([key, name]) => `<option value="${escape(key)}">${escape(name)}</option>`).join('')}
        </select></label>
        <div id="lobby-intervals" aria-live="polite"></div>
      </section>
    </div>
    <section class="lobby-panel lobby-ranking" aria-labelledby="lobby-authors">
      <div class="lobby-controls">
        <div><h2 id="lobby-authors">Sanciones por legislador</h2>
          <p class="note">Expedientes con sanción sobre el total presentado como autor principal.</p></div>
        <div class="lobby-author-filters">
        ${typeChecks('lobby-type')}
        <label>Mínimo de proyectos<select id="lobby-minimum">
          <option value="5">5 proyectos</option><option value="10">10 proyectos</option>
          <option value="20">20 proyectos</option><option value="1">1 proyecto</option>
        </select></label>
        </div>
      </div>
      ${pagerMarkup('lobby-author-toolbar', 'del ranking')}
      <div id="lobby-ranking"></div>
      <div id="lobby-scatter"></div>
    </section>
    <section class="lobby-panel lobby-ranking" aria-labelledby="lobby-commission-heading">
      <h2 id="lobby-commission-heading">Actividad por comisión</h2>
      <p class="note">Reuniones publicadas y expedientes identificados por número de expediente en las agendas. Se cuenta cuántos tuvieron su primer registro en recinto a partir de esa mención.</p>
      ${typeChecks('lobby-commission-types')}
      ${pagerMarkup('lobby-commission-toolbar', 'de comisiones')}
      <div id="lobby-commission-table"></div>
      <div id="lobby-commission-scatter"></div>
    </section>
    <section class="lobby-panel lobby-ranking" aria-labelledby="lobby-outcomes">
      <h2 id="lobby-outcomes">En recinto sin sanción registrada</h2>
      <p class="note">Incluye proyectos sin sanción propia al corte, aunque hayan sido acumulados a otro expediente. La categoría también puede incluir trámites pendientes.</p>
      <div id="lobby-cases"></div>
    </section>
    <details class="method-note"><summary>Cómo se construyen los indicadores</summary>
      <p>El Sankey incluye inicialmente todos los tipos y permite combinarlos. Los paneles de etapas, tiempos y casos sin sanción usan proyectos de ley. Actividad por comisión y autoría usan sus propios filtros de tipo. En el ranking se incluyen expedientes de origen legislativo (D) con autor principal identificado en el padrón. Los años recientes tuvieron menos tiempo para avanzar.</p>
      <p>La fecha de comisión es la primera mención por número completo en las notas de una reunión de comisión publicada en la agenda. La mención acredita que el expediente figuró en agenda. La fecha de recinto es la primera votación nominal vinculada o el primer registro de sanción en los asuntos considerados. Los cambios de giro se excluyen del indicador de recinto. La agenda ofrece un piso de actividad visible: la cobertura textual es parcial y un expediente puede figurar en varias comisiones. Un registro posterior en recinto tampoco acredita qué comisión emitió despacho. El filtro de año usa la presentación del expediente y, para contar reuniones, la fecha de agenda.</p>
      <p>El estado de sanción proviene del indicador oficial del expediente. El conteo mide sanciones registradas por expediente. La cobertura de votaciones nominales, asuntos de sesión y agendas puede ser parcial.</p>
      <p>Fuentes: expedientes, asuntos considerados, votaciones nominales y agenda de comisiones de la Legislatura de la Ciudad de Buenos Aires.</p>
    </details>`;

  const year = view.querySelector('#lobby-year');
  const commission = view.querySelector('#lobby-commission');
  const type = view.querySelector('#lobby-type');
  const flowTypes = view.querySelector('#lobby-flow-types');
  const flowOrigin = view.querySelector('#lobby-flow-origin');
  const commissionTypes = view.querySelector('#lobby-commission-types');
  const minimum = view.querySelector('#lobby-minimum');
  const rateBar = rate => rate === null ? '—' : `${percent.format(rate)}
    <div class="lobby-track" aria-hidden="true"><i style="width:${100 * rate}%"></i></div>`;
  let authorCount = 0;
  const showAuthorPage = bindPager(view.querySelector('#lobby-author-toolbar'), authors => {
    view.querySelector('#lobby-ranking').innerHTML = authors.length ? `
      <table aria-label="Ranking por proporción de proyectos con sanción">
        <thead><tr><th scope="col">Legislador</th><th scope="col">Sancionados / presentados</th><th scope="col" aria-sort="descending">Tasa</th></tr></thead>
        <tbody>${authors.map(author => `<tr>
          <th scope="row" class="person-identity"><a href="#ficha/${encodeURIComponent(author.id)}">${escape(displayName(author.name))}</a> ${groupBadge(people.get(author.id))}</th>
          <td>${fmt.format(author.sanctioned)} / ${fmt.format(author.total)}</td>
          <td>${rateBar(author.rate)}</td>
        </tr>`).join('')}</tbody>
      </table>` : '<p class="empty">Ningún autor alcanza el mínimo con estos filtros.</p>';
  });

  const selectedProjects = () => projects.filter(project => !year.value || project.fecha.startsWith(year.value));

  function byType(root) {
    const types = new Set(checkedValues(root));
    return selectedProjects().filter(project => types.has(project.categoria));
  }

  const selectedLaws = () => selectedProjects().filter(project => project.categoria === 'ley');

  function renderAuthors() {
    const authors = lobbyRanking(byType(type), people, Number(minimum.value));
    authorCount = authors.length;
    showAuthorPage(authors);
    renderScatter(view.querySelector('#lobby-scatter'), authors.map(author => {
      const person = people.get(author.id);
      const space = group(person);
      return {x: author.total, rate: author.rate, size: 1, color: space.color, space: space.nombre,
        detail: `${author.name} (${person.bloque_referencia || space.nombre}) · ${author.sanctioned} de ${author.total} con sanción (${percent.format(author.rate)})`};
    }), {heading: 'Volumen y tasa de sanción', note: 'El color sigue la agrupación política de Panorama para cada autor.',
      xLabel: 'Proyectos presentados', yLabel: '% con sanción', volume: 'proyectos', outcome: 'con sanción'});
  }

  function renderTiming(cohort) {
    const baseline = lobbyIntervals(cohort);
    const selected = commission.value ? lobbyIntervals(commissionProjects(cohort, commission.value)) : baseline;
    const scale = Math.max(1, ...[...baseline, ...selected].map(interval => interval.median ?? 0));
    view.querySelector('#lobby-intervals').innerHTML = selected.map(({label, median, count}, index) => {
      const reference = commission.value ? baseline[index].median : null;
      return `<div class="lobby-interval"><strong>${label}</strong>
        <div class="lobby-interval-label"><small>${fmt.format(count)} expedientes</small>
          <span>${median === null ? 'Sin datos' : `${fmt.format(median)} días`}</span></div>
        ${median === null && reference === null ? '' : `<div class="lobby-track">
          ${median === null ? '' : `<i aria-hidden="true" style="width:${100 * median / scale}%"></i>`}
          ${reference === null ? '' : `<span class="lobby-benchmark" style="left:${100 * reference / scale}%" title="Mediana general: ${fmt.format(reference)} días"><span class="sr-only">Mediana general: ${fmt.format(reference)} días</span></span>`}
        </div>`}
      </div>`;
    }).join('') + (commission.value ? '<p class="note lobby-marker-note">La línea punteada marca la mediana general.</p>' : '');
  }

  const showCommissionPage = bindPager(view.querySelector('#lobby-commission-toolbar'), rows => {
    view.querySelector('#lobby-commission-table').innerHTML = rows.length ? `
      <div class="table-scroll"><table aria-label="Reuniones y expedientes por comisión">
        <thead><tr><th scope="col">Comisión</th><th scope="col">Reuniones</th><th scope="col" aria-sort="descending">En agenda</th>
          <th scope="col">Luego en recinto</th></tr></thead>
        <tbody>${rows.map(row => `<tr><th scope="row">${escape(row.name)}</th><td>${fmt.format(row.calls)}</td>
          <td>${fmt.format(row.total)}</td><td>${fmt.format(row.reached)} · ${rateBar(row.rate)}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="empty">Sin actividad registrada para este año.</p>';
  });

  function renderCommissions() {
    const cohort = byType(commissionTypes);
    const meetingCounts = new Map();
    for (const meeting of meetings) {
      if (year.value && !meeting.fecha.startsWith(year.value)) continue;
      if (!meetingCounts.has(meeting.agrupacion)) meetingCounts.set(meeting.agrupacion, new Set());
      meetingCounts.get(meeting.agrupacion).add(meeting.id);
    }
    const rows = commissionOptions.map(([id, name]) => {
      const mentioned = commissionProjects(cohort, id);
      const reached = mentioned.filter(project => project.recinto).length;
      return {id, name, calls: meetingCounts.get(id)?.size ?? 0, total: mentioned.length, reached,
        rate: mentioned.length ? reached / mentioned.length : null};
    }).filter(row => row.calls || row.total).sort((a, b) => b.total - a.total || b.calls - a.calls);
    showCommissionPage(rows);
    renderScatter(view.querySelector('#lobby-commission-scatter'), rows.filter(row => row.rate !== null).map(row => {
      const president = rosters?.comisiones?.[row.id]?.integrantes.find(member => /^president[ea]$/i.test(member.cargo));
      const person = people.get(president?.id);
      const space = person ? group(person) : president?.bloque ? spaceForBlock(president.bloque) : group();
      return {x: row.calls, rate: row.rate, size: row.total, color: space.color, space: space.nombre,
        detail: `${row.name} · ${row.calls} reuniones · ${row.reached} de ${row.total} en recinto (${percent.format(row.rate)}) · ${president ? `${president.nombre} (${president.bloque})` : 'Presidencia sin datos'}`};
    }), {heading: 'Reuniones y avance a recinto',
      note: 'El tamaño indica los expedientes en agenda. El color de la presidencia usa la misma agrupación política que Panorama. El gráfico incluye comisiones con expedientes identificados.',
      xLabel: 'Reuniones publicadas', yLabel: '% con registro posterior en recinto', volume: 'reuniones', outcome: 'en recinto', bubbles: true});
  }

  function renderSelectedFlow() {
    const byBlock = flowOrigin.querySelector('[aria-pressed="true"]').dataset.origin === 'block';
    view.querySelector('#lobby-flow-block-note').hidden = !byBlock;
    renderFlow(view.querySelector('#lobby-flow'), byType(flowTypes), projects.length, byBlock ? {people, spaceForBlock} : undefined);
  }

  function render() {
    const cohort = selectedLaws();
    const chamber = cohort.filter(project => project.recinto);
    const without = chamber.filter(project => !project.sancion);
    const stages = [
      ['Presentados', cohort.length],
      ['En agenda de comisión', cohort.filter(project => project.agenda).length],
      ['Con registro en recinto', chamber.length],
      ['Con sanción', cohort.filter(project => project.sancion).length],
    ];
    view.querySelector('#lobby-stages').innerHTML = stages.map(([label, count]) => `
      <div class="lobby-stage"><span>${label}</span><strong>${fmt.format(count)}</strong>
        <div class="lobby-track" aria-hidden="true"><i style="width:${cohort.length ? 100 * count / cohort.length : 0}%"></i></div>
      </div>`).join('');
    renderTiming(cohort);
    renderSelectedFlow();
    renderCommissions();
    renderAuthors();
    view.querySelector('#lobby-cases').innerHTML = `
      <p class="lobby-result"><strong>${fmt.format(without.length)}</strong> de ${fmt.format(chamber.length)} con registro en recinto
      ${chamber.length ? `(${percent.format(without.length / chamber.length)})` : ''}</p>
      ${without.length ? `<details><summary>Ver expedientes y estado oficial</summary>
        <ul class="lobby-cases">${without.sort((a, b) => b.recinto.localeCompare(a.recinto)).map(project => `
          <li><a href="${escape(project.url)}">${escape(project.numero)}</a>
          <span class="note"> · Primer registro en recinto el ${date(project.recinto)}</span>
          <p>${escape(project.sumario)}</p><small>${escape(project.estado)}</small></li>`).join('')}</ul>
      </details>` : ''}`;
    view.querySelector('#lobby-status').textContent = `${fmt.format(cohort.length)} proyectos, ${fmt.format(authorCount)} autores en el ranking y ${fmt.format(without.length)} expedientes con registro en recinto sin sanción.`;
  }
  year.addEventListener('change', render);
  minimum.addEventListener('change', renderAuthors);
  const originButtons = flowOrigin.querySelectorAll('button');
  originButtons.forEach(button => button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    originButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    renderSelectedFlow();
  }));
  bindCheckboxFilter(flowTypes, renderSelectedFlow);
  bindCheckboxFilter(type, renderAuthors);
  bindCheckboxFilter(commissionTypes, renderCommissions);
  commission.addEventListener('change', () => renderTiming(selectedLaws()));
  render();
}

let status;
export async function renderLobby(view, monitor, people, presentation) {
  if (status) return;
  status = 'loading';
  view.innerHTML = loadingMarkup('chart', 'Cargando datos de Lobby…');
  try {
    const [commissions, votes, rosters] = await Promise.all([
      load('comisiones'), load('votaciones'), load('composicion-comisiones').catch(() => null),
    ]);
    mount(view, monitor, people, commissions, votes, rosters, presentation);
    status = 'ready';
  } catch {
    status = null;
    view.innerHTML = '<p class="empty" role="status">No se pudieron cargar los datos de Lobby. <button type="button">Reintentar</button></p>';
    view.querySelector('button').addEventListener('click', () => renderLobby(view, monitor, people, presentation));
  }
}
