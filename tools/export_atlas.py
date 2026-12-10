"""Export the reviewed atlas snapshot as a lazy, scoped site component (stdlib)."""
import json
import re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
source=ROOT/'experiments/semantic-pilot/atlas.html'
template=(ROOT/'tools/templates/semantic_atlas.html').read_text(encoding='utf-8')
snapshot=source.read_text(encoding='utf-8')
data=json.loads(re.search(r'<script type="application/json" id="atlas-data">(.*?)</script>',snapshot,re.S).group(1))
data['snapshot']={'until':max(p['fecha'] for p in data['rows']),'projects':len(data['rows']),
                  'projection':'MiniLM / UMAP, 15 vecinos, semilla 17'}
for row in data['rows']:
    row.pop('text',None)
data['people']=[{'id':p['id'],'nombre':p['nombre']} for p in data['people']]
data['neighbors']=[{mode:[{'index':n['index']} for n in values[:5]] for mode,values in row.items()} for row in data['neighbors']]
(ROOT/'site/data/atlas.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')

markup=template.split('<main class="wrap" id="explorar">',1)[1].split('</main>',1)[0]
markup=markup.replace('<h1>','<h2>').replace('</h1>','</h2>')
markup=markup.replace('class="toolbar"','class="toolbar section-tools"')
markup=markup.replace('Fuente: sumarios de 2.206 proyectos de ley en site/data/monitor.json, corte 14/10/2026. Incluye autorías externas al padrón de legisladores. Prototipo local; no publicado.',
    'Fuente: expedientes oficiales de la Legislatura. Atlas experimental de 2.206 proyectos de ley hasta el 14/10/2026. Incluye autorías externas al padrón. Los proyectos posteriores al corte se consultan en el listado; no se incorporan automáticamente a este mapa.')
markup=markup.replace('<div class="eyebrow">Una geografía de las ideas</div>',
    '<div class="eyebrow">Una geografía de las ideas · proyectos de ley</div>')
markup=markup.replace('Recorré los temas que acercan a los proyectos de ley.',
    'Recorré los temas que acercan a los proyectos de ley. <span class="atlas-cut">Corte del atlas: 14/10/2026.</span>')
markup=markup.replace('<p>Recorré los temas que acercan a los proyectos de ley. <span class="atlas-cut">Corte del atlas: 14/10/2026.</span><br>Elegí un territorio y descubrí quiénes lo habitan, aunque no firmen juntos.</p>',
    '<p>Recorré los temas que acercan a los proyectos de ley y descubrí quiénes los trabajan, aunque no firmen juntos.</p><p class="atlas-cut">Atlas experimental · 2.206 proyectos de ley · corte 14/10/2026.</p>')
markup=re.sub(r'<p class="atlas-cut">.*?</p>','',markup)
markup=re.sub(r'\bid="([^"]+)"',lambda m:'id="atlas-'+m[1]+'"',markup)
markup=re.sub(r'\bfor="([^"]+)"',lambda m:'for="atlas-'+m[1]+'"',markup)

for ident,glyph,icon in [('clear-person','×','close'),('plus','+','plus'),('minus','−','minus')]:
    pattern=rf'(<button [^>]*\bid="atlas-{ident}"[^>]*?)>{re.escape(glyph)}</button>'
    markup=re.sub(pattern,lambda match:f'{match[1]} data-icon="{icon}"></button>',markup)
markup=markup.replace('id="atlas-reset">Ver todo ↺','id="atlas-reset" data-icon-before="reset">Ver todo')
markup=markup.replace('Arrastrá para recorrer · + / − para acercar','Arrastrá para recorrer el mapa')

module_path=ROOT/'site/assets/atlas.mjs'
module=module_path.read_text(encoding='utf-8')
markup_line='    root.innerHTML='+json.dumps(markup,ensure_ascii=False)+';'
module,count=re.subn(r'^    root\.innerHTML=".*";$',lambda _:markup_line,module,count=1,flags=re.M)
assert count==1, 'No se encontró el HTML del atlas en el módulo'
module_path.write_text(module,encoding='utf-8')

css=re.search(r'<style>(.*?)</style>',template,re.S).group(1)
# Use the site's shared controls while retaining the standalone atlas layout.
css=css.replace('.toolbar select{max-width:230px;font-size:13px}', '.toolbar select{max-width:230px}')
css=css.replace('.toolbar select{font-size:16px;max-width:100%}', '.toolbar select{max-width:100%}')
css=css.replace('.map-tools button{padding:7px 9px;min-height:38px;font-size:12px}', '')
css=css.replace('.search-section input{width:100%;font-size:16px;margin-top:6px}', '.search-section input{width:100%;margin-top:6px}')
css=re.sub(r'\.check(?: input)?\{[^{}]*\}', '', css)

skip={':root','*','body','button','input','select','button:active',':focus-visible','a','.wrap','.brand','.brand strong','.brand strong span','.eyebrow','h1','h2','h3','p','label','.skip','.skip:focus'}
def scoped(text):
    result=[];pos=0
    while pos<len(text):
        start=text.find('{',pos)
        if start<0:break
        selector=text[pos:start].strip();depth=1;end=start+1
        while depth:
            if text[end]=='{':depth+=1
            if text[end]=='}':depth-=1
            end+=1
        body=text[start+1:end-1]
        if selector.startswith('@media'):result.append(selector+'{'+scoped(body)+'}')
        else:
            selectors=[s.strip() for s in selector.split(',') if s.strip() not in skip]
            if selectors:
                selectors=[re.sub(r'#([\w-]+)',r'#atlas-\1',s) for s in selectors]
                result.append(','.join('#project-atlas '+s for s in selectors)+'{'+body+'}')
        pos=end
    return '\n'.join(result)
overrides='''
.project-views{margin:0 0 20px}
#project-atlas{--sea:#dce8e6;font-variant-numeric:tabular-nums}
#project-atlas .intro{max-width:none;margin:0;padding:4px 0 20px}
#project-atlas .intro h2{font-size:36px;letter-spacing:-.035em;line-height:1.15}
#project-atlas .atlas-cut{display:block;font-size:12px;margin-top:4px}
#project-atlas .intro p.atlas-cut{font-size:12px;margin-top:4px}
#project-atlas .eyebrow{font-size:10px;letter-spacing:1.3px;text-transform:uppercase;color:var(--muted);margin:0 0 6px;line-height:1.4}
#project-atlas .section-tools.toolbar{margin:0 0 16px;padding:0;gap:12px;align-items:end}
#project-atlas .section-tools.toolbar .check{align-self:end}
#project-atlas .map-tools button,#project-atlas .back{min-height:var(--button-height);font-size:var(--button-size);font-weight:400;border-color:var(--line);background:var(--paper);box-shadow:none}
#project-atlas .sidebar{background:var(--surface)}
#project-atlas .region-buttons button{background:transparent;border-color:var(--line);border-radius:6px}
#project-atlas .aside-head h2{font-size:28px}
#project-atlas .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:760px){#project-atlas .intro h2{font-size:30px}}
#project-atlas .intro{padding:0 0 12px;display:block}#project-atlas .intro p{margin-top:6px;max-width:none}
#project-atlas .layout{gap:8px}#project-atlas #atlas-map{height:clamp(320px,60vh,760px);min-height:320px;aspect-ratio:auto}
#project-atlas .key{padding:4px 0;gap:12px;font-size:10px}
#project-atlas .sidebar{display:block;border-radius:4px}
#project-atlas .aside-head{padding:9px 12px 0;border:0}#project-atlas .aside-head .eyebrow{display:none}#project-atlas .aside-head h2{font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:600;line-height:1.3}
#project-atlas .aside-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,1fr);gap:6px 24px;padding:6px 12px 10px}
#project-atlas .aside-body p{font-size:12px;margin:0;line-height:1.5}#project-atlas .zone-summary{align-self:start}
#project-atlas .activity{margin:0;padding:0;border:0;grid-column:2;grid-row:1/span 8}
#project-atlas .activity h3{font-size:12px;margin-bottom:4px}#project-atlas .activity h3 .small{font-size:10px;font-weight:400}
#project-atlas .activity-list{display:grid;grid-template-columns:1fr;gap:2px;margin:0}
#project-atlas .activity-list button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 8px;min-height:24px;padding:2px 0;border:0;border-radius:0;background:transparent;overflow:visible}
#project-atlas .activity-list button::before{display:none}#project-atlas .activity-name{font-size:11px;line-height:1.3}#project-atlas .activity-list strong{font-size:12px;font-weight:500}
#project-atlas .atlas-rank-track{grid-column:1/-1;display:block;height:3px;background:var(--line)}#project-atlas .atlas-rank-track i{display:block;height:3px;background:#617a6c}
#project-atlas .activity-list button[aria-pressed=true] .activity-name{color:var(--accent);font-weight:600}
#project-atlas .examples{font-size:11px;margin-top:5px}#project-atlas .examples summary{cursor:pointer;min-height:28px;padding:4px 0}
#project-atlas .section-tools.toolbar .search-section{flex:0 1 210px;grid-column:auto;grid-row:auto;border:0;padding:0}
#project-atlas .search-section input{margin:0;width:100%}#project-atlas .search-section label{margin-bottom:5px}
#project-atlas .results:not(:empty){position:absolute;z-index:4;max-width:360px;background:var(--surface);padding:6px;border:1px solid var(--line)}
#project-atlas .region-buttons{grid-template-columns:repeat(5,minmax(0,1fr));margin:0;gap:5px;grid-column:1/-1}#project-atlas .region-buttons button{font-family:Arial,sans-serif;font-size:11px;padding:5px 7px;min-height:32px}#project-atlas .region-buttons small{display:none}
#project-atlas .aside-body:has(.region-buttons)>p{display:none}
@media(max-width:600px){#project-atlas .aside-body{grid-template-columns:1fr}#project-atlas .activity{grid-column:1;grid-row:auto}#project-atlas .region-buttons{grid-template-columns:repeat(2,minmax(0,1fr))}#project-atlas .section-tools.toolbar .search-section{flex-basis:100%}}

#project-atlas .section-tools.toolbar .person{min-width:210px}
#project-atlas .aside-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
#project-atlas .sidebar .search-section{padding:0;border:0;flex:0 1 210px;max-width:55%;position:relative}
#project-atlas .sidebar .search-section label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#project-atlas .activity-list button{min-height:20px;padding:1px 0}
#project-atlas .activity-list .activity-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

#project-atlas .person-control>label{margin-bottom:5px}
#project-atlas .person-picker{display:flex;align-items:stretch;gap:5px;max-width:340px}
#project-atlas .person-picker select{flex:1;min-width:0;max-width:none;width:100%}
#project-atlas .person-picker button{min-inline-size:var(--field-height);background:transparent}


'''
(ROOT/'site/assets/atlas.css').write_text((scoped(css)+'\n'+overrides).rstrip()+'\n',encoding='utf-8')
print('Atlas exportado: módulo y CSS acotados, snapshot estático independiente.')
