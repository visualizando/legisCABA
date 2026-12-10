import {chartPng} from './chart-image.mjs?v=20261205-ux';
import {commissionPresident} from './commissions.mjs?v=20261210-controls';

const charts = {
  'type-chart': ['Proyectos por tipo', 'Proyectos únicos según el tipo de iniciativa.'],
  'monthly-chart': ['Proyectos por mes', 'Último mes parcial.', '#type-legend'],
  ranking: ['Autorías', 'Diez legisladores con más proyectos como autores.'],
  'profile-metrics': ['Participación en proyectos', 'Los proyectos con sanción y con registro en sesión pueden coincidir.', '.profile-role-legend', '.chart'],
  'profile-types': ['Participación por tipo de proyecto', 'Autorías y coautorías según el tipo de iniciativa.', '.chart-references'],
  'profile-partners': ['Cofirmantes frecuentes', 'Legisladores con más proyectos compartidos.'],
  'profile-timeline': ['Trayectoria por bloque', 'Bloques declarados y períodos de pertenencia.', null, '.timeline-periods'],
  network: ['Red de proyectos compartidos', 'Cada círculo representa un legislador. Las líneas indican proyectos compartidos.', '#network-legend'],
  'atlas-map': ['Atlas de proyectos', 'Cada punto representa un proyecto de ley. La cercanía indica afinidad temática.', '#project-atlas .key'],
  'commission-presidencies': ['Presidencias por bloque', '#commission-leadership > .note'],
  'commission-activity-bars': ['#commission-activity-title', 'Convocatorias de diputados y asesores. Todo el ciclo, con años extremos parciales.', '#commission-activity-key'],
  'commission-activity-years': ['#commission-annual-title', 'Convocatorias anuales de diputados y asesores. Primer y último año parciales.', '#commission-activity-key'],
  'commission-swarm': ['Convocatorias por comisión', 'Cada punto representa una comisión. La línea indica el promedio.'],
  'commission-mix': ['Modalidad de las convocatorias', 'Distribución según la modalidad registrada en la agenda.'],
  'votes-trend': ['El oficialómetro', '#votes-measure-note', null, 'svg'],
  'votes-ranking': ['Ranking de bloques', '#votes-subtitle'],
  'sessions-calendar': [null, null, '#sessions-legend'],
  'sessions-cumulative': [null, null, '#sessions-years-legend'],
  'sessions-bars': [null, null, '#sessions-bars-legend'],
  'sessions-annual': [],
  'lobby-flow': ['#lobby-flow-heading', '.lobby-flow-total', null, 'svg'],
  'lobby-stages': ['#lobby-path', 'Proyectos de ley. El total de presentados es la base de cada etapa.'],
  'lobby-intervals': ['#lobby-timing', 'Medianas en días corridos. Cada tramo tiene su propia muestra.'],
  'lobby-ranking': ['Sanciones por legislador', '#lobby-author-toolbar [data-range]'],
  'lobby-scatter': ['#lobby-scatter > h3', '#lobby-scatter > .note', '#lobby-scatter .lobby-political-legend', 'svg'],
  'lobby-commission-table': ['Actividad por comisión', '#lobby-commission-toolbar [data-range]'],
  'lobby-commission-scatter': ['#lobby-commission-scatter > h3', '#lobby-commission-scatter > .note', '#lobby-commission-scatter .lobby-political-legend', 'svg']
};

const selector = [...Object.keys(charts).map(id => '#'+id), '.person-card', '.partner-bars', '.activity-list'].join(',');
const entries = new WeakMap();
const find = selector => document.querySelector(selector);
const read = selector => find(selector)?.textContent.trim() || '';
const selected = selector => find(selector)?.selectedOptions[0]?.textContent.trim() || '';
const checked = selector => [...document.querySelectorAll(`${selector} input:checked`)].map(input => input.labels[0].textContent.trim()).join(', ');
const join = values => values.filter(Boolean).join(' · ');
const roster = selector => find(selector).checked ? 'Solo legisladores actuales' : 'Todos los legisladores';
const defaultFooter = 'LegisCABA · Fuente: Legislatura de la Ciudad de Buenos Aires';

function context(target) {
  const id = target.id;
  if (target.closest('#view-panorama,#view-ficha')) {
    return id === 'profile-timeline' ? [] : [selected('#year'),selected('#category'),roster('#active-only')];
  }
  if (id === 'network' || target.matches('.partner-bars')) {
    return [selected('#edge-min'),selected('#edge-mode'),checked('#network-types')];
  }
  if (target.closest('#project-atlas')) {
    return [read('#atlas-aside-title'),find('#atlas-person').value && selected('#atlas-person'),
      roster('#atlas-roster'),find('#atlas-coauthors').checked ? 'Incluye coautorías' : 'Solo autorías',
      find('#atlas-labels').checked ? '' : 'Rótulos ocultos'];
  }
  if (id === 'commission-swarm' || id === 'commission-mix') {
    return [selected('#commission-year'),selected('#commission-name'),checked('#commission-type'),checked('#commission-scope')];
  }
  if (id.startsWith('votes-')) {
    return [selected('#votes-year'),checked('#votes-types'),roster('#votes-active'),
      find('#votes-grouped').checked ? 'Agrupado por espacio político' : 'Bloques originales',target.dataset.exportPerson];
  }
  if (id.startsWith('sessions-')) {
    return [selected('#session-type'),id !== 'sessions-calendar' && `Año destacado: ${selected('#session-highlight')}`];
  }
  if (id.startsWith('lobby-')) {
    const filters = [];
    if (id === 'lobby-flow') filters.push(read('#lobby-flow-origin [aria-pressed="true"]'),checked('#lobby-flow-types'));
    if (id === 'lobby-intervals') filters.push(selected('#lobby-commission'));
    if (id === 'lobby-ranking' || id === 'lobby-scatter') filters.push(checked('#lobby-type'),`Mínimo: ${selected('#lobby-minimum')}`);
    if (id.startsWith('lobby-commission-')) filters.push(checked('#lobby-commission-types'));
    return filters;
  }
  return [];
}

function metadata(target, choice) {
  if (target.matches('.person-card')) {
    const block = target.querySelector('.group-badge').textContent;
    const period = target.querySelector('.monthly-spark')?.getAttribute('aria-label').split(' por mes, ')[1];
    return {
      title: join([target.querySelector('h2').textContent.trim(),choice.selectedOptions[0].textContent]),
      subtitle: join([block, period, 'Proyectos presentados']),
      footer: defaultFooter
    };
  }

  if (target.matches('.activity-list') || target.matches('.partner-bars')) {
    return {
      title: target.matches('.activity-list') ? target.previousElementSibling.textContent.trim() : `Cofirmantes frecuentes · ${read('#network-detail h2')}`,
      subtitle: join(context(target)),
      footer: defaultFooter
    };
  }

  const [heading, note, legend] = charts[target.id];
  const caption = target.closest('figure')?.querySelector('figcaption');
  const resolve = value => value && /^[#.]/.test(value) ? read(value) : value;
  const title = join([
    resolve(heading) || caption?.querySelector('h3')?.textContent.trim(),
    target.closest('#view-ficha') && read('#profile-heading h2'),
    target.id === 'votes-trend' && read('#votes-measure label:has(input:checked) span')
  ]);
  const info = {
    title,
    subtitle: join([target.dataset.exportPeriod, resolve(note) || caption?.querySelector('p')?.textContent.trim(), ...context(target)]),
    footer: target.id.startsWith('sessions-') ? 'LegisCABA · Fuente: ScrapperTown (@rusosnith), con datos de la Legislatura de la Ciudad'
      : target.id.startsWith('votes-') ? defaultFooter+' · Idea original: Andy Tow' : defaultFooter,
    extras: legend ? [find(legend)] : []
  };
  if (target.id === 'commission-swarm' && read('#commission-selected strong')) {
    const name = read('#commission-selected strong');
    const summary = read('#commission-selected p');
    const id = find('#commission-name').value;
    info.caption = commissionPresident(id).catch(()=>'').then(president=>
      [name,summary,president && `Presidencia: ${president}`].filter(Boolean));
  }
  return info;
}

function makeActions(target, source, choice) {
  const controls = document.createElement('div');
  controls.className = 'chart-export';
  controls.dataset.shareTools = '';
  controls.innerHTML = '<button type="button" data-download>Descargar PNG</button><button type="button" data-copy>Copiar imagen</button><span class="chart-export-status" role="status"></span>';
  const status = controls.querySelector('[role="status"]');
  const buttons = controls.querySelectorAll('button');
  let running = false;

  function sync() {
    const graphic = source();
    const hidden = graphic?.closest('[hidden]');
    controls.hidden = !graphic?.childElementCount || (hidden !== target && target.contains(hidden)) ||
      Boolean(graphic.querySelector(':scope > .empty:only-child'));
  }

  controls.addEventListener('click',async event => {
    const button = event.target.closest('button');
    if (!button || running || controls.hidden) return;
    running = true;
    for (const item of buttons) item.setAttribute('aria-disabled','true');
    const copy = button.hasAttribute('data-copy');
    status.textContent = 'Generando imagen…';
    try {
      const info = metadata(target,choice);
      if (copy) {
        if (!navigator.clipboard?.write || !window.ClipboardItem) throw new Error('Portapapeles no disponible');
        const png = chartPng(source(),info);
        // Clipboard write must start within the button activation.
        await Promise.all([png,navigator.clipboard.write([new ClipboardItem({'image/png':png})])]);
        status.textContent = 'Imagen copiada.';
      } else {
        const png = await chartPng(source(),info);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(png);
        link.download = 'legiscaba-'+info.title.toLocaleLowerCase('es-AR').replace(/[^\p{L}\d]+/gu,'-').replace(/^-|-$/g,'')+'.png';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),10000);
        status.textContent = 'Imagen descargada.';
      }
    } catch {
      status.textContent = copy ? 'No se pudo copiar la imagen. Usá «Descargar PNG».' : 'No se pudo generar la imagen. Volvé a intentarlo.';
    } finally {
      running = false;
      for (const item of buttons) item.removeAttribute('aria-disabled');
    }
  });
  return {controls,sync};
}

function install(target) {
  if (entries.has(target)) return;
  if (target.matches('.person-card')) {
    const disclosure = document.createElement('details');
    disclosure.className = 'chart-export-choice';
    disclosure.dataset.shareTools = '';
    disclosure.innerHTML = '<summary>Exportar imagen</summary><label>Gráfico<select><option value=".card-metric:first-child">Autorías por mes</option><option value=".card-metric:nth-child(2)">Coautorías por mes</option><option value=".card-type-bars">Proyectos por tipo</option></select></label>';
    disclosure.querySelector('summary').setAttribute('aria-label',`Exportar imagen de ${target.querySelector('h2').textContent.trim()}`);
    const choice = disclosure.querySelector('select');
    const source = () => {
      const graphic = target.querySelector(choice.value);
      return graphic.querySelector('svg') || graphic;
    };
    const {controls,sync} = makeActions(target,source,choice);
    disclosure.append(controls);
    // Only show one set of controls at a time in the grid.
    disclosure.addEventListener('toggle', () => {
      if (!disclosure.open) return;
      for (const open of document.querySelectorAll('.chart-export-choice[open]')) {
        if (open !== disclosure) open.open = false;
      }
    });
    target.append(disclosure);
    entries.set(target,sync);
    return;
  }
  const sourceSelector = charts[target.id]?.[3];
  const source = () => sourceSelector ? target.querySelector(sourceSelector) : target;
  const {controls,sync} = makeActions(target,source);
  const anchor = target.id === 'atlas-map' ? target.parentElement :
    target.id === 'lobby-flow' ? target.querySelector('.lobby-flow-scroll') : target;
  anchor.after(controls);
  entries.set(target,sync);
  sync();
}

const app = find('#app');
app.querySelectorAll(selector).forEach(install);
new MutationObserver(records => {
  const updated = new Set();
  for (const record of records) {
    const parent = record.target instanceof Element ? record.target : null;
    if (parent?.closest('[data-share-tools]')) continue;
    const chart = parent?.closest(selector);
    if (chart) updated.add(chart);
    for (const node of record.addedNodes) {
      if (!(node instanceof HTMLElement || node instanceof SVGSVGElement)) continue;
      if (node.matches(selector)) updated.add(node);
      for (const target of node.querySelectorAll(selector)) updated.add(target);
    }
  }
  for (const target of updated) {
    if (!target.isConnected) continue;
    install(target);
    entries.get(target)();
  }
}).observe(app,{childList:true,subtree:true});
