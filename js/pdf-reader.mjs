const sheet=document.querySelector('#sheet'),scroller=document.querySelector('main');
const number=document.querySelector('#number'),count=document.querySelector('#count');
const prev=document.querySelector('#prev'),next=document.querySelector('#next'),message=document.querySelector('#message');
let pdf,TextLayer,pageNumber=1,revision=0,paint,textLayer;

function showError(error){
  console.error('Wine list PDF reader:',error);
  message.textContent='This page could not be displayed. Choose Open PDF to read the original.';
}
async function display(requested){
  const ticket=++revision;
  paint?.cancel();textLayer?.cancel();
  pageNumber=requested;number.value=requested;
  prev.disabled=requested===1;next.disabled=requested===pdf.numPages;
  try{
    const page=await pdf.getPage(requested);
    if(ticket!==revision)return;
    const width=sheet.clientWidth,scale=width/page.getViewport({scale:1}).width;
    const viewport=page.getViewport({scale}),density=Math.min(devicePixelRatio||1,2);
    const canvas=document.createElement('canvas'),text=document.createElement('div');
    canvas.setAttribute('aria-hidden','true');canvas.width=Math.ceil(width*density);
    canvas.height=Math.ceil(viewport.height*density);text.id='text';
    const job=paint=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[density,0,0,density,0,0]});
    await job.promise;
    if(ticket!==revision)return;
    sheet.style.setProperty('--scale-factor',scale);sheet.replaceChildren(canvas,text);
    message.textContent='';
    textLayer=new TextLayer({textContentSource:page.streamTextContent(),container:text,viewport});
    await textLayer.render();
  }catch(error){if(ticket===revision)showError(error);}
}
function go(value){
  if(!Number.isInteger(value)||value<1||value>pdf.numPages){number.value=pageNumber;return;}
  scroller.scrollTop=0;display(value);
}
try{
  const lib=await import('../vendor/pdfjs/pdf.min.mjs');
  TextLayer=lib.TextLayer;
  lib.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
  pdf=await lib.getDocument({url:document.querySelector('#original').href,cMapUrl:'vendor/pdfjs/cmaps/',
    cMapPacked:true,standardFontDataUrl:'vendor/pdfjs/standard_fonts/',isEvalSupported:false}).promise;
  number.disabled=false;number.max=pdf.numPages;count.textContent=`/ ${pdf.numPages}`;
  prev.onclick=()=>go(pageNumber-1);next.onclick=()=>go(pageNumber+1);
  number.form.onsubmit=event=>{event.preventDefault();go(number.valueAsNumber);number.blur();};
  let width=sheet.clientWidth;
  new ResizeObserver(()=>{
    if(sheet.clientWidth!==width){width=sheet.clientWidth;display(pageNumber);}
  }).observe(sheet);
  await display(1);
}catch(error){showError(error);}
