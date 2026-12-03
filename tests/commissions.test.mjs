import test from 'node:test';
import d3 from '../site/assets/vendor/d3.v7.min.js';
import assert from 'node:assert/strict';
import {eligible,historical,upcoming,ranking,comparisonStats,swarmLayout,meetingScope,monthly,localNow} from '../site/assets/commissions-model.mjs';
const now=new Date('2026-11-06T15:00:00Z');
const row=(id,fecha,hora='11:00',extra={})=>({id,fecha,hora,presente:true,comision_id:'50',comision:'Social',tipo_id:'1',...extra});
test('Buenos Aires date and current-minute boundary do not double count',()=>{
  assert.equal(localNow(new Date('2026-11-07T01:00:00Z')),'2026-11-06T22:00');
  const rows=[row('1','2026-11-06'),row('2','2026-11-06','12:00'),row('3','2026-11-07')];
  assert.deepEqual(historical(rows,{},now).map(r=>r.id),['1']);
  assert.deepEqual(upcoming(rows,{},now).map(r=>r.id),['2','3']);
});
test('exclude protocol, absent rows and unidentified commissions',()=>{
  const rows=[row('1','2025-01-01'),row('2','2025-01-02','10:00',{tipo_id:'2'}),row('3','2025-01-03','10:00',{tipo_id:'3'}),row('4','2025-01-04','10:00',{presente:false}),row('5','2025-01-05','10:00',{comision_id:''})];
  assert.equal(eligible(rows).length,2);
  assert.equal(historical(rows,{year:'2026'},now).length,0);
  assert.equal(eligible(rows,{type:'2'}).length,1);
  assert.equal(eligible(rows,{commission:'99'}).length,0);
  assert.equal(ranking([...rows.slice(0,2),rows[0]])[0].total,2);
});
test('monthly series includes zero months within coverage',()=>{
  const rows=[
    row('1','2026-01-03'),
    row('2','2026-01-04','10:00',{notas:'En conjunto con la Comisión de Justicia'}),
    row('3','2026-01-05','10:00',{detalle_incompleto:true}),
    row('4','2026-02-02','10:00',{comision_id:'99'}),
  ];
  assert.deepEqual(monthly(eligible(rows,{commission:'50'}),'all','2026-01','2026-03'),[
    {month:'2026-01',count:3,scopes:{single:1,joint:1,unknown:1}},
    {month:'2026-02',count:0,scopes:{single:0,joint:0,unknown:0}},
    {month:'2026-03',count:0,scopes:{single:0,joint:0,unknown:0}},
  ]);
  assert.equal(monthly([],'2026').length,12);
});
test('agenda ignores statistical year but honors commission and type',()=>{
  const rows=[row('1','2026-11-10'),row('2','2026-11-10','10:00',{comision_id:'99'}),row('3','2026-11-10','09:00',{tipo_id:'2'})];
  assert.deepEqual(upcoming(rows,{year:'2024',commission:'50',type:'1'},now).map(r=>r.id),['1']);
});
test('special commissions and Labor are grouped by published name without inventing official IDs',()=>{
  const rows=[row('1','2026-01-01','10:00',{comision_id:'',comision:'',originador:'Comisión Especial de Cambio Climático'}),row('2','2026-01-01','10:00',{comision_id:'',comision:'',originador:'Labor Parlamentaria'}),row('3','2026-01-01','10:00',{comision_id:'',originador:'Dirección General de Protocolo y Ceremonial'})];
  const result=eligible(rows);
  assert.equal(result.length,2);
  assert.equal(result[0].comision_id,'');
  assert.equal(ranking(result).length,2);
  assert.equal(eligible(rows,{commission:'originador:Labor Parlamentaria'}).length,1);
});

test('joint calls are identified from agenda wording, including a joint segment',()=>{
  assert.equal(meetingScope({notas:'<p>Reunión conjunta de Asesores con las <b>Comisiones</b> de Justicia y Seguridad.</p>'}),'joint');
  assert.equal(meetingScope({notas:'Temario.<br>A continuación reunión conjunta con Comisión de Presupuesto.'}),'joint');
  assert.equal(meetingScope({notas:'REUNION CONJUNTA DE DIPUTADOS DE LA COMISION DE LEGISLACION DEL TRABAJO.'}),'joint');
  assert.equal(meetingScope({notas:'Proyecto de intervención conjunta entre dos programas.'}),'single');
  assert.equal(meetingScope({notas:'',detalle_incompleto:true}),'unknown');
});

test('the comparison keeps the period population at zero when type or scope filters remove its calls',()=>{
  const rows=[
    row('1','2026-03-01','10:00',{notas:'En conjunto con la Comisión de Justicia'}),
    row('2','2026-03-02','10:00',{tipo_id:'2'}),
    row('3','2026-03-03','10:00',{comision_id:'99',comision:'Justicia',tipo_id:'2',detalle_incompleto:true}),
    row('4','2025-03-03','10:00',{comision_id:'98',comision:'Cultura'}),
    row('5','2026-12-01','10:00',{comision_id:'97',comision:'Salud'}),
  ];
  const population=historical(rows,{year:'2026'},now);
  const groups=ranking([...population,population.at(-1)],{type:'1',scope:'joint'});
  assert.deepEqual(groups.map(({id,total})=>[id,total]),[['50',1],['99',0]]);
  assert.deepEqual(groups[0].scopes['1'],{single:0,joint:1,unknown:0});
  assert.deepEqual(comparisonStats(groups,'99'),{selected:groups[1],mean:0.5,peerMean:1,position:2,tied:false});
  assert.deepEqual(historical(rows,{year:'2026',type:'1',scope:'joint'},now).map(r=>r.id),['1']);
  assert.deepEqual(historical(rows,{year:'2026',scope:['joint','unknown']},now).map(r=>r.id).sort(),['1','3']);
  assert.equal(comparisonStats(ranking(population,{type:'2'}),'50').tied,true);
  assert.equal(comparisonStats(groups,'98').position,null);
});

test('force swarm keeps points near their count and separates tied and neighboring counts',()=>{
  const groups=[...Array(14).fill(1),0,2,3,4,4,4,5,5,8].map((total,id)=>({id,total}));
  for(const step of [4,18,40]){
    const x=count=>22+count*step;
    const radius=step<40?7:9;
    const points=swarmLayout(groups,x,radius,d3);
    assert.deepEqual(points,swarmLayout(groups,x,radius,d3));
    points.forEach((point,index)=>{
      assert.ok(Math.abs(point.x-x(point.total))<step/2);
      for(const other of points.slice(0,index)){
        assert.ok(Math.hypot(point.x-other.x,point.y-other.y)>=radius*2);
      }
    });
  }
});
