const paper='#fffdf4';
let captureLibrary;

async function captureHtml(element){
  if(!captureLibrary){
    captureLibrary=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL('./vendor/html2canvas.min.js',import.meta.url);
      script.onload=()=>resolve(window.html2canvas);
      script.onerror=()=>{captureLibrary=null;script.remove();reject(new Error('Captura no disponible'));};
      document.head.append(script);
    });
  }
  const capture=await captureLibrary;
  return capture(element,{backgroundColor:paper,scale:Math.min(2,1440/element.clientWidth),logging:false,
    onclone:(_,clone)=>{
      const scrollArea=clone.closest('.timeline-scroll');
      if(scrollArea)scrollArea.style.overflow='visible';
    },
    ignoreElements:node=>node.matches('[data-share-tools], [data-export-ignore]') || (node.matches('.view,.person-card,.table-scroll') && !node.contains(element) && !element.contains(node))});
}

async function captureSvg(svg){
  const copy=svg.cloneNode(true);
  const nodes=[svg,...svg.querySelectorAll('*')],copies=[copy,...copy.querySelectorAll('*')];
  const properties='color fill stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin opacity stroke-opacity fill-opacity font-family font-size font-weight text-anchor dominant-baseline paint-order display visibility letter-spacing'.split(' ');
  nodes.forEach((node,i)=>{
    const style=getComputedStyle(node);
    for(const key of properties){
      const value=style.getPropertyValue(key).replace(/url\(["']?[^#)]*#([^)"']+)["']?\)/g,'url(#$1)');
      copies[i].style.setProperty(key,value);
    }
  });
  copy.querySelectorAll('[data-export-ignore]').forEach(node=>node.remove());
  copy.querySelectorAll('.vote-line-group,.vote-endpoint').forEach(node=>node.style.opacity='1');
  const box=svg.viewBox.baseVal;
  copy.setAttribute('width',box.width);
  copy.setAttribute('height',box.height);
  copy.style.backgroundColor=getComputedStyle(svg).backgroundColor;
  copy.style.overflow='hidden';
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const image=new Image();image.src=url;await image.decode();return image;
  }finally{URL.revokeObjectURL(url);}
}

function lines(ctx,value,width){
  const result=[];
  let line='';
  for(const word of value.trim().split(/\s+/)){
    const next=line?line+' '+word:word;
    if(ctx.measureText(next).width<=width){line=next;continue;}
    if(line)result.push(line);
    line='';
    for(const ch of word){
      if(ctx.measureText(line+ch).width>width){result.push(line);line='';}
      line+=ch;
    }
  }
  if(line)result.push(line);
  return result;
}

export async function chartPng(element,{title,subtitle,footer='LegisCABA',extras=[],caption=[],url=location.origin+location.pathname+location.hash}){
  const date=new Intl.DateTimeFormat('es-AR',{dateStyle:'long',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
  const svg=element instanceof SVGSVGElement?element:element.querySelector(':scope > svg');
  const graphic=svg?await captureSvg(svg):await captureHtml(element);
  const canvas=document.createElement('canvas');
  canvas.width=1440;
  const ctx=canvas.getContext('2d'),pad=56,width=canvas.width-pad*2;
  const footerText=footer+' · Generado el '+date;
  const legends=[];
  for(const extra of extras.filter(Boolean)){
    if(extra.clientWidth&&extra.clientHeight)legends.push(await captureHtml(extra));
  }
  const heights=legends.map(image=>Math.min(140,image.height*width/image.width));
  const measure=(value,font,leading)=>{
    ctx.font=font;
    return lines(ctx,value,width).length*leading;
  };
  const titleFont='bold 46px Arial',subtitleFont='27px Arial',footerFont='22px Arial';
  const captionBlocks=(await caption).filter(Boolean).map((value,index)=>{
    const font=index===0?'bold 30px Arial':'26px Arial';
    return {value,font,height:measure(value,font,34)};
  });
  const captionHeight=captionBlocks.length?16+captionBlocks.reduce((sum,item)=>sum+item.height,0):0;
  const legendHeight=heights.reduce((sum,height)=>sum+height+10,0);
  const headerHeight=measure(title,titleFont,54)+measure(subtitle,subtitleFont,34)+36;
  const footerHeight=measure(footerText,footerFont,28)+measure(url,footerFont,28)+20;
  const frameHeight=pad*2+headerHeight+footerHeight+captionHeight+legendHeight;
  canvas.height=Math.ceil(Math.max(520,Math.min(8192,frameHeight+width*graphic.height/graphic.width+40)));

  ctx.fillStyle=paper;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#203a33';
  let y=pad;
  function block(value,font,leading){
    ctx.font=font;ctx.textBaseline='top';
    for(const line of lines(ctx,value,width)){ctx.fillText(line,pad,y);y+=leading;}
  }
  block(title,titleFont,54);
  y+=8;block(subtitle,subtitleFont,34);y+=28;
  const bottom=canvas.height-pad-footerHeight;
  const available=bottom-y-captionHeight-legendHeight;
  const scale=Math.min(width/graphic.width,available/graphic.height);
  ctx.drawImage(graphic,pad+(width-graphic.width*scale)/2,y+(available-graphic.height*scale)/2,graphic.width*scale,graphic.height*scale);
  y+=available;
  if(captionBlocks.length){
    y+=16;
    captionBlocks.forEach(({value,font})=>block(value,font,34));
  }
  legends.forEach((image,i)=>{const h=heights[i],w=h*image.width/image.height;ctx.drawImage(image,pad+(width-w)/2,y,w,h);y+=h+10;});
  y=bottom+20;
  block(footerText,footerFont,28);
  block(url,footerFont,28);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo generar el PNG')),'image/png'));
}
