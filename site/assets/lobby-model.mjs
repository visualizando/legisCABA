import {eligible} from './commissions-model.mjs';

const dayMs = 86400000;
const days = (start, end) => (Date.parse(end) - Date.parse(start)) / dayMs;
const expedienteKey = (number, origin, year) => `${Number(number)}-${origin.toUpperCase()}-${year}`;

function sessionDay(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [day, month, year] = value.split(' ')[0].split('/');
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function lobbyProjects(monitor, commissions, votes) {
  const projects = monitor.proyectos.map(project => ({...project, agenda: null, agendas: new Map(), recinto: null}));
  const byId = new Map(projects.map(project => [project.id, project]));
  const byNumber = new Map(projects.map(project => {
    const [number, origin, year] = project.numero.split('-');
    return [expedienteKey(number, origin, year), project];
  }));
  const cutoff = monitor.actualizado.slice(0, 10);

  const meetings = eligible(commissions.reuniones).filter(meeting => meeting.fecha <= cutoff);
  for (const meeting of meetings) {
    for (const match of (meeting.notas || '').matchAll(/\b(\d+)\s*-\s*([a-z])\s*-\s*(20\d{2})\b/gi)) {
      const project = byNumber.get(expedienteKey(...match.slice(1)));
      if (!project || project.fecha > meeting.fecha) continue;
      const first = project.agendas.get(meeting.agrupacion);
      if (!first || meeting.fecha < first) project.agendas.set(meeting.agrupacion, meeting.fecha);
      if (!project.agenda || meeting.fecha < project.agenda) project.agenda = meeting.fecha;
    }
  }

  function recordChamber(project, date) {
    if (project && date >= project.fecha && date <= cutoff && (!project.recinto || date < project.recinto)) {
      project.recinto = date;
    }
  }
  for (const vote of votes.votaciones) {
    for (const id of vote.expedientes) recordChamber(byId.get(id), vote.fecha);
  }
  for (const project of projects) {
    for (const session of project.sesiones) {
      if (session.tipo === 'Sanción') recordChamber(project, sessionDay(session.fecha));
    }
  }
  return {projects, meetings};
}

export function lobbyRanking(projects, people, minimum) {
  const ranking = new Map();
  for (const project of projects) {
    const id = project.autor.id;
    if (!project.numero.includes('-D-') || !people.has(id)) continue;
    if (!ranking.has(id)) ranking.set(id, {id, name: people.get(id).nombre, total: 0, sanctioned: 0});
    const author = ranking.get(id);
    author.total++;
    author.sanctioned += Number(project.sancion);
  }
  return [...ranking.values()].filter(author => author.total >= minimum)
    .map(author => ({...author, rate: author.sanctioned / author.total}))
    .sort((a, b) => b.rate - a.rate || b.total - a.total || a.name.localeCompare(b.name, 'es'));
}

export function commissionProjects(projects, commission) {
  return projects.filter(project => project.agendas.has(commission)).map(project => {
    const agenda = project.agendas.get(commission);
    return {...project, agenda, recinto: project.recinto >= agenda ? project.recinto : null};
  });
}

export function median(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  return (ordered[Math.floor((ordered.length - 1) / 2)] + ordered[Math.floor(ordered.length / 2)]) / 2;
}

export function lobbyIntervals(projects) {
  return [
    ['De presentación a agenda de comisión', 'fecha', 'agenda'],
    ['De agenda de comisión a recinto', 'agenda', 'recinto'],
    ['De presentación a recinto', 'fecha', 'recinto'],
  ].map(([label, from, to]) => {
    const values = projects.filter(project => project[from] && project[to] && project[from] <= project[to])
      .map(project => days(project[from], project[to]));
    return {label, count: values.length, median: median(values)};
  });
}
export const flowStages = [
  {label: 'Origen', nodes: ['Legislativo', 'Ejecutivo', 'Comunas', 'Otros organismos', 'Otro origen']},
  {label: 'Comisión', nodes: ['En agenda', 'Hasta agenda', 'Solo presentación']},
  {label: 'Recinto', nodes: ['En recinto', 'Hasta recinto']},
  {label: 'Resultado al corte', nodes: ['Con sanción']},
];

function flowOrigin(project, grouping) {
  const code = project.numero.split('-')[1];
  const order = code === 'D' ? 0 : ['J', 'V'].includes(code) ? 1 : code === 'C' ? 2 : ['F', 'N', 'S'].includes(code) ? 3 : 4;
  if (!grouping || order !== 0) {
    return {id: `type:${order}`, label: flowStages[0].nodes[order], order};
  }
  const history = grouping.people.get(project.autor.id)?.bloques_historia ?? [];
  const block = history.reduce((latest, period) => {
    const {desde, hasta} = period;
    if (desde > project.fecha || (hasta && hasta < project.fecha)) return latest;
    return !latest || desde > latest.desde ? period : latest;
  }, null);
  if (!block?.bloque) return {id: 'block:unknown', label: 'Bloque sin identificar', order};
  const space = grouping.spaceForBlock(block.bloque);
  return {id: `space:${space.id}`, label: space.nombre, color: space.color, order};
}

export function lobbyPaths(projects, grouping) {
  const paths = new Map();
  for (const project of projects) {
    const origin = flowOrigin(project, grouping);
    const stages = [
      origin.id,
      project.agenda ? (project.recinto || project.sancion ? 0 : 1) : (!project.recinto && !project.sancion ? 2 : null),
      project.recinto ? (project.sancion ? 0 : 1) : null,
      project.sancion ? 0 : null,
    ];
    const key = JSON.stringify(stages);
    if (!paths.has(key)) paths.set(key, {key, origin, stages, count: 0});
    paths.get(key).count++;
  }
  return [...paths.values()].sort((a, b) => {
    const originOrder = a.origin.order - b.origin.order || a.origin.label.localeCompare(b.origin.label, 'es');
    if (originOrder) return originOrder;
    for (let index = 1; index < a.stages.length; index++) {
      if (a.stages[index] !== b.stages[index]) return (a.stages[index] ?? Infinity) - (b.stages[index] ?? Infinity);
    }
    return 0;
  });
}
