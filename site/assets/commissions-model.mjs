export function localNow(now=new Date()){
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const get=t=>parts.find(p=>p.type===t).value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}
// La agenda publica la comisión principal. Las notas permiten identificar
// convocatorias con un tramo conjunto, aunque no enumeran siempre a las participantes.
const jointNotice=/(?:\ben conjunto|\bconjuntamente|\bconjunta(?:\s+(?:e informativa|de (?:diputad[oa]s|asesores)))?)\s+con\s+(?:(?:la|las)\s+)?comisi[oó]n(?:es)?\b|\bconjunta(?:\s+de\s+(?:diputad[oa]s|asesores))?\s+de\s+(?:la|las)\s+comisi[oó]n(?:es)?\b/iu;
export function meetingScope(row){
  const notes=(row.notas||'').replace(/<[^>]*>/g,' ').normalize('NFC');
  if(jointNotice.test(notes))return 'joint';
  return row.detalle_incompleto?'unknown':'single';
}

function matchesMeeting(row,{type='all',scope='all'}){
  const scopeMatches=Array.isArray(scope)?scope.includes(row.alcance):scope==='all'||row.alcance===scope;
  return (type==='all'||row.tipo_id===type)&&scopeMatches;
}

export function eligible(rows,{commission='all',...filters}={}){
  return rows.map(r=>{
    const named=!r.comision_id&&(/^Comisión Especial\b/i.test(r.originador||'')||r.originador==='Labor Parlamentaria');
    return {...r,agrupacion:r.comision_id||(named?`originador:${r.originador}`:''),nombre_comision:r.comision||r.originador||''};
  }).filter(r=>r.presente&&r.agrupacion&&['1','2'].includes(r.tipo_id)&&(commission==='all'||r.agrupacion===commission))
    .map(r=>({...r,alcance:meetingScope(r)})).filter(r=>matchesMeeting(r,filters));
}
export function historical(rows,filters={},now=new Date()){
  const cutoff=localNow(now);
  return eligible(rows,filters).filter(r=>`${r.fecha}T${r.hora||'23:59'}`<cutoff&&(filters.year==='all'||!filters.year||r.fecha.startsWith(filters.year)))
    .sort((a,b)=>`${b.fecha}T${b.hora}`.localeCompare(`${a.fecha}T${a.hora}`)||a.id.localeCompare(b.id));
}
export function upcoming(rows,filters={},now=new Date()){
  const cutoff=localNow(now);
  return eligible(rows,filters).filter(r=>`${r.fecha}T${r.hora||'00:00'}`>=cutoff)
    .sort((a,b)=>`${a.fecha}T${a.hora}`.localeCompare(`${b.fecha}T${b.hora}`)||a.id.localeCompare(b.id));
}
export function ranking(rows,filters={}){
  const groups=new Map();
  for(const r of rows){
    const key=r.agrupacion||r.comision_id;
    if(!groups.has(key)){
      groups.set(key,{id:key,name:r.nombre_comision||r.comision,ids:new Set(),
        scopes:{'1':{single:0,joint:0,unknown:0},'2':{single:0,joint:0,unknown:0}}});
    }
    const group=groups.get(key);
    const scope=r.alcance||meetingScope(r);
    if(group.ids.has(r.id)||!matchesMeeting({...r,alcance:scope},filters))continue;
    group.ids.add(r.id);
    group.scopes[r.tipo_id][scope]++;
  }
  return [...groups.values()].map(({ids,scopes,...group})=>({
    ...group,scopes,total:ids.size,
    deputies:Object.values(scopes['1']).reduce((sum,count)=>sum+count,0),
    advisors:Object.values(scopes['2']).reduce((sum,count)=>sum+count,0),
  })).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'es'));
}

export function comparisonStats(groups,commission){
  const selected=groups.find(group=>group.id===commission);
  const total=groups.reduce((sum,group)=>sum+group.total,0);
  const peerCount=groups.length-Number(Boolean(selected));
  return {
    selected,
    mean:groups.length?total/groups.length:null,
    peerMean:peerCount?(total-(selected?.total??0))/peerCount:null,
    position:selected?1+groups.filter(group=>group.total>selected.total).length:null,
    tied:selected?groups.filter(group=>group.total===selected.total).length>1:false,
  };
}

export function swarmLayout(groups,axis,radius,d3){
  const step=axis(1)-axis(0);
  const drift=Math.min(radius*1.8,step*.44);
  const points=groups.map((group,index)=>({
    ...group,home:axis(group.total),
    x:axis(group.total)+Math.cos(index*2.4)*drift*.8,
    y:Math.sin(index*2.4)*radius,
  }));
  const simulation=d3.forceSimulation(points)
    .force('x',d3.forceX(point=>point.home).strength(.13))
    .force('y',d3.forceY(0).strength(.035))
    .force('collision',d3.forceCollide(radius+2).iterations(5))
    .stop();
  for(let tick=0;tick<220;tick++){
    simulation.tick();
    for(const point of points){
      const x=Math.max(point.home-drift,Math.min(point.home+drift,point.x));
      if(x!==point.x)point.vx=0;
      point.x=x;
    }
  }
  return points;
}
export function monthly(rows,year,from,to){
  const counts=new Map();
  const empty=()=>({single:0,joint:0,unknown:0});
  for(const row of rows){
    const key=row.fecha.slice(0,7);
    if(!counts.has(key))counts.set(key,empty());
    counts.get(key)[row.alcance||meetingScope(row)]++;
  }
  let keys=year!=='all'?Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,'0')}`):[...counts.keys()].sort();
  if(year==='all'&&from&&to){keys=[];let cursor=from;while(cursor<=to){keys.push(cursor);const [y,m]=cursor.split('-').map(Number);cursor=`${m===12?y+1:y}-${String(m===12?1:m+1).padStart(2,'0')}`;}}
  return keys.map(month=>{
    const scopes=counts.get(month)||empty();
    return {month,count:scopes.single+scopes.joint+scopes.unknown,scopes};
  });
}

export function commissionLeadership(rosters, names) {
  const people = new Map();
  const blocks = new Map();
  let covered = 0;
  for (const [id, roster] of Object.entries(rosters)) {
    const members = roster.integrantes ?? [];
    const presidents = new Map(members.filter(member => /^president[ea]$/i.test(member.cargo.trim()))
      .map(member => [member.id, member]));
    const president = presidents.size === 1 ? [...presidents.values()][0] : null;
    const name = names.get(id) || `Comisión ${id}`;
    const assignment = {id, name, url: roster.fuente};
    if (president?.id) {
      const block = president.bloque?.trim() || 'Bloque sin identificar';
      blocks.set(block, (blocks.get(block) ?? 0) + 1);
      covered++;
    }
    const viceChairs = members.filter(member => /^vicepresident[ea](?:\s|$)/i.test(member.cargo.trim()));
    for (const member of [president, ...viceChairs]) {
      if (!member?.id) continue;
      if (!people.has(member.id)) people.set(member.id, {id: member.id, name: member.nombre, block: '', chairs: [], viceChairs: []});
      const person = people.get(member.id);
      const role = member === president ? 'chairs' : 'viceChairs';
      if (role === 'chairs' || !person.block) person.block = member.bloque?.trim() || '';
      if (!person[role].some(item => item.id === id)) person[role].push({...assignment, title: member.cargo});
    }
  }
  const chairs = [...people.values()].filter(person => person.chairs.length)
    .sort((a, b) => b.chairs.length - a.chairs.length || a.name.localeCompare(b.name, 'es'));
  for (const person of chairs) {
    for (const assignments of [person.chairs, person.viceChairs]) {
      assignments.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }
  }
  return {
    chairs, covered, total: Object.keys(rosters).length,
    blocks: [...blocks].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'es')),
  };
}
