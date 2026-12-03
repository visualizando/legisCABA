import {chartPng} from './chart-image.mjs?v=20261203-beeswarm';
import {commissionPresident} from './commissions.mjs?v=20261203-beeswarm';

const charts={
  'type-chart':['Proyectos por tipo','Proyectos únicos según el tipo de iniciativa.'],
  'monthly-chart':['Proyectos por mes','Proyectos presentados por tipo. El último mes es parcial.','#type-legend'],
  ranking:['Autorías','Diez legisladores con más proyectos como autores.'],
  'profile-metrics':['Participación en proyectos','Autorías y coautorías. Los proyectos con sanción y con registro en sesión pueden coincidir.','.profile-role-legend'],
  'profile-types':['Participación por tipo de proyecto','Autorías y coautorías según el tipo de iniciativa.','.chart-references'],
  'profile-partners':['Cofirmantes frecuentes','Legisladores con más proyectos compartidos.'],
  network:['Red de proyectos compartidos','Cada círculo representa un legislador. Las líneas indican proyectos compartidos.','#network-legend'],
  'atlas-map':['Atlas de proyectos','Cada punto representa un proyecto de ley. La cercanía indica afinidad temática.'],
  'commission-activity-bars':['#commission-activity-title','Convocatorias de diputados y asesores. Primer y último año parciales.','#commission-activity-key'],
  'commission-activity-years':['#commission-annual-title','Convocatorias anuales de diputados y asesores. Primer y último año parciales.','#commission-activity-key'],
  'commission-swarm':['Convocatorias por comisión','Cada punto representa una comisión. La línea indica el promedio.'],
  'commission-mix':['Modalidad de las convocatorias','Distribución de las reuniones según la modalidad registrada en la agenda.'],
  'votes-ranking':['Ranking de bloques','#votes-subtitle'],
  'sessions-calendar':[null,null,'#sessions-legend'],
  'sessions-cumulative':[null,null,'#sessions-years-legend'],
  'sessions-bars':[null,null,'#sessions-bars-legend'],
  'sessions-annual':[null,null]
};
const selector=[...Object.keys(charts).map(id=>'#'+id),'.card-metric','.card-type-bars','.partner-bars','.activity-list'].join(',');
const read=s=>document.querySelector(s)?.textContent.trim()||'';
function metadata(target){
  const card=target.closest('.person-card');
  if(card){
    const metric=target.querySelector(':scope > span')?.textContent||'Proyectos por tipo';
    const subtitle=target.querySelector('svg')?.getAttribute('aria-label')||'Autorías y coautorías según el tipo de proyecto.';
    return {title:card.querySelector('h2').textContent+' · '+metric,subtitle};
  }
  if(target.matches('.activity-list'))return {title:target.previousElementSibling.textContent,subtitle:read('#atlas-aside-title')};
  if(target.matches('.partner-bars'))return {title:'Cofirmantes frecuentes · '+read('#network-detail h2'),subtitle:'Proyectos compartidos, incluidos los vínculos bajo el mínimo del gráfico.'};
  const [heading,note,legend]=charts[target.id];
  const caption=target.closest('figure')?.querySelector('figcaption');
  const resolve=value=>value?.startsWith('#')?read(value):value;
  let title=resolve(heading)||caption.querySelector('h3').textContent;
  let subtitle=resolve(note)||caption?.querySelector('p')?.textContent||'';
  if(target.closest('#view-ficha'))title+=' · '+read('#profile-heading h2');
  let selects=[];
  if(target.closest('#view-panorama,#view-ficha'))selects=['#year','#category'];
  if(target.id.startsWith('sessions-'))selects=['#session-type'];
  if(target.id==='sessions-cumulative')selects.push('#session-highlight');
  if(target.id==='network')selects=['#edge-min','#edge-mode'];
  for(const select of selects)subtitle+=' · '+document.querySelector(select).selectedOptions[0].textContent;
  if(target.id==='commission-swarm'){
    const name=read('#commission-selected strong');
    if(name){
      const summary=read('#commission-selected p');
      const id=document.querySelector('#commission-name').value;
      const caption=commissionPresident(id).catch(()=> '').then(president=>
        [name,summary,president?`Presidencia: ${president}`:''].filter(Boolean));
      return {title,subtitle,caption};
    }
  }
  return {title,subtitle,extras:legend?[document.querySelector(legend)]:[]};
}

function setup(target){
  const card=target.closest('.person-card');
  const controls=document.createElement('div');controls.dataset.shareTools='';
  const button=document.createElement('button');button.type='button';button.textContent='compartir';
  const status=document.createElement('span');status.setAttribute('role','status');
  controls.append(button,status);
  if(card)target.append(controls);
  else if(target.id==='network')document.querySelector('.network-graph-tools').append(controls);
  else if(target.id==='atlas-map')target.parentElement.after(controls);
  else target.after(controls);
  button.onclick=async()=>{
    button.disabled=true;status.textContent='Generando imagen…';
    try{
      const info=metadata(target);
      let source=target;
      if(target.id==='profile-metrics')source=target.querySelector('.chart');
      if(card)source=target.querySelector('svg')||target;
      const blob=await chartPng(source,info);
      const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='legiscaba-'+info.title.toLowerCase().replace(/[^\p{L}\d]+/gu,'-')+'.png';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),10000);
      status.textContent='Imagen descargada.';
    }catch{status.textContent='No se pudo generar la imagen. Volvé a intentarlo.';}
    finally{button.disabled=false;}
  };
}
const installed=new WeakSet();
function install(target){if(!installed.has(target)){installed.add(target);setup(target);}}
document.querySelectorAll(selector).forEach(install);
new MutationObserver(records=>{
  for(const record of records)for(const node of record.addedNodes){
    if(!(node instanceof HTMLElement))continue;
    if(node.matches(selector))install(node);
    node.querySelectorAll(selector).forEach(install);
  }
}).observe(document.querySelector('#app'),{childList:true,subtree:true});
