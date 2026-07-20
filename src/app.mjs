import { BinBuilder, COMPONENTS, FPS, formatRemaining, jpegSamplingFactors, normalizeBinName, validateDuration } from "./core.mjs";

const $ = (selector) => document.querySelector(selector);
const views = ["select", "edit", "progress", "done"];
const fileInput = $("#file-input");
const dropzone = $("#dropzone");
const video = $("#source-video");
const image = $("#source-image");
const viewer = $("#viewer");
const cropCircle = $("#crop-circle");
const preview = $("#preview-canvas");
const previewContext = preview.getContext("2d");
const cropSize = $("#crop-size");
const outputName = $("#output-name");
const errorBox = $("#error-box");
let selectedFile = null;
let sourceUrl = null;
let isImage = false;
let resultBlob = null;
let cancelled = false;
let crop = { x: .5, y: .5, radius: .5 };

function showView(name) {
  views.forEach((view) => $(`#${view}-view`).hidden = view !== name);
  const index = views.indexOf(name) + 1;
  document.querySelectorAll(".step").forEach((step, i) => {
    step.classList.toggle("is-active", i + 1 === index);
    step.classList.toggle("is-done", i + 1 < index);
  });
  errorBox.hidden = true;
}

function fail(error) {
  errorBox.textContent = error?.message || String(error);
  errorBox.hidden = false;
}

function mediaSize() {
  return isImage ? [image.naturalWidth, image.naturalHeight] : [video.videoWidth, video.videoHeight];
}

function sourceElement() { return isImage ? image : video; }

function drawPreview() {
  const [width, height] = mediaSize();
  if (!width || !height) return;
  const radius = crop.radius * Math.min(width, height);
  previewContext.fillStyle = "#06191e";
  previewContext.fillRect(0, 0, preview.width, preview.height);
  previewContext.save();
  previewContext.beginPath();
  previewContext.arc(180, 180, 176, 0, Math.PI * 2);
  previewContext.clip();
  previewContext.drawImage(sourceElement(), crop.x * width - radius, crop.y * height - radius, radius * 2, radius * 2, 0, 0, 360, 360);
  previewContext.restore();
}

function displayRect() {
  const [width, height] = mediaSize();
  const box = viewer.getBoundingClientRect();
  const scale = Math.min(box.width / width, box.height / height);
  return { left:(box.width-width*scale)/2, top:(box.height-height*scale)/2, width:width*scale, height:height*scale };
}

function clampCrop() {
  const [width, height] = mediaSize();
  const rx = crop.radius * Math.min(width, height) / width;
  const ry = crop.radius * Math.min(width, height) / height;
  crop.x = Math.max(rx, Math.min(1-rx, crop.x));
  crop.y = Math.max(ry, Math.min(1-ry, crop.y));
}

function updateCrop() {
  clampCrop();
  const rect = displayRect();
  const diameter = crop.radius * 2 * Math.min(rect.width, rect.height);
  cropCircle.style.width = `${diameter}px`;
  cropCircle.style.left = `${rect.left + crop.x*rect.width-diameter/2}px`;
  cropCircle.style.top = `${rect.top + crop.y*rect.height-diameter/2}px`;
  cropCircle.style.transform = "none";
  drawPreview();
}

function facts() {
  const [w,h] = mediaSize();
  const duration = isImage ? 10 : video.duration;
  $("#file-facts").innerHTML = `<span>${w} × ${h}</span><span>${duration.toFixed(1)} s</span><span>${(selectedFile.size/1e6).toFixed(1)} MB</span><span>24 FPS</span>`;
}

async function choose(file) {
  try {
    if (!file || (!file.type.startsWith("image/") && !file.type.startsWith("video/"))) throw new Error("Selecciona una imagen o un video compatible.");
    selectedFile = file; isImage = file.type.startsWith("image/");
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(file);
    image.hidden = !isImage; video.hidden = isImage;
    const loaded = new Promise((resolve,reject) => {
      const media = sourceElement();
      media.addEventListener(isImage ? "load" : "loadedmetadata", resolve, { once:true });
      media.addEventListener("error", () => reject(new Error("El navegador no pudo abrir este formato.")), { once:true });
    });
    if (isImage) image.src = sourceUrl; else video.src = sourceUrl;
    await loaded;
    if (!isImage) validateDuration(video.duration);
    outputName.value = normalizeBinName(file.name).replace(/\.BIN$/, "");
    crop = {x:.5,y:.5,radius:.5}; cropSize.value = "100"; $("#size-value").value = "100%";
    showView("edit"); facts(); requestAnimationFrame(updateCrop);
  } catch (error) { fail(error); }
}

fileInput.addEventListener("change", () => choose(fileInput.files[0]));
["dragenter","dragover"].forEach(type => dropzone.addEventListener(type, e => { e.preventDefault(); dropzone.classList.add("is-over"); }));
["dragleave","drop"].forEach(type => dropzone.addEventListener(type, e => { e.preventDefault(); dropzone.classList.remove("is-over"); }));
dropzone.addEventListener("drop", e => choose(e.dataTransfer.files[0]));
$("#change-file").addEventListener("click", () => { showView("select"); fileInput.click(); });
cropSize.addEventListener("input", () => { crop.radius = Number(cropSize.value)/200; $("#size-value").value = `${cropSize.value}%`; updateCrop(); });
outputName.addEventListener("input", () => outputName.value = normalizeBinName(outputName.value).replace(/\.BIN$/, ""));
window.addEventListener("resize", () => selectedFile && updateCrop());
video.addEventListener("timeupdate", drawPreview);

cropCircle.addEventListener("pointerdown", e => { cropCircle.setPointerCapture(e.pointerId); cropCircle.dataset.drag = "1"; });
cropCircle.addEventListener("pointermove", e => {
  if (!cropCircle.hasPointerCapture(e.pointerId)) return;
  const box=viewer.getBoundingClientRect(), rect=displayRect();
  crop.x=(e.clientX-box.left-rect.left)/rect.width; crop.y=(e.clientY-box.top-rect.top)/rect.height; updateCrop();
});
cropCircle.addEventListener("keydown", e => {
  const d=e.shiftKey?.04:.01; if(e.key==="ArrowLeft")crop.x-=d;else if(e.key==="ArrowRight")crop.x+=d;else if(e.key==="ArrowUp")crop.y-=d;else if(e.key==="ArrowDown")crop.y+=d;else return;e.preventDefault();updateCrop();
});

function canvas(width,height) { const value=document.createElement("canvas"); value.width=width; value.height=height; return value; }
const square=canvas(512,512), polar=canvas(64,1024), componentCanvases=COMPONENTS.map(([w,h])=>canvas(w,h));
const squareContext=square.getContext("2d",{willReadFrequently:true}), polarContext=polar.getContext("2d");

function renderPolarFrame() {
  const [width,height]=mediaSize(), radius=crop.radius*Math.min(width,height);
  squareContext.drawImage(sourceElement(),crop.x*width-radius,crop.y*height-radius,radius*2,radius*2,0,0,512,512);
  const src=squareContext.getImageData(0,0,512,512).data, target=polarContext.createImageData(64,1024), out=target.data;
  for(let y=0;y<1024;y++){const angle=y/1024*Math.PI*2,co=Math.cos(angle),si=Math.sin(angle);for(let x=0;x<64;x++){const distance=x/63*255.5,sx=Math.max(0,Math.min(511,Math.round(255.5+distance*co))),sy=Math.max(0,Math.min(511,Math.round(255.5+distance*si))),a=(sy*512+sx)*4,b=(y*64+x)*4;out[b]=src[a];out[b+1]=src[a+1];out[b+2]=src[a+2];out[b+3]=255;}}
  polarContext.putImageData(target,0,0);
}

function blobBytes(target) { return new Promise((resolve,reject) => target.toBlob(async blob => blob?resolve(new Uint8Array(await blob.arrayBuffer())):reject(new Error("No fue posible crear un JPEG.")),"image/jpeg",.86)); }
async function encodeComponents() {
  renderPolarFrame(); const output=[];
  for(let i=0;i<COMPONENTS.length;i++){const target=componentCanvases[i],ctx=target.getContext("2d");ctx.drawImage(polar,0,0,target.width,target.height);const bytes=await blobBytes(target);const sampling=jpegSamplingFactors(bytes);if(sampling.length===3&&sampling.join(",")!=="34,17,17")throw new Error("Este navegador no genera JPEG 4:2:0. Usa la versión actual de Chrome o Edge.");output.push(bytes);}
  return output;
}

function seek(time) { return new Promise((resolve,reject)=>{const done=()=>resolve();video.addEventListener("seeked",done,{once:true});video.addEventListener("error",()=>reject(new Error("No fue posible leer un cuadro del video.")),{once:true});video.currentTime=Math.min(time,Math.max(0,video.duration-.001));}); }
function updateProgress(frame,total,start) { const pct=Math.min(100,Math.round(frame/total*100)),elapsed=(performance.now()-start)/1000,remaining=frame?elapsed/frame*(total-frame):0;$("#progress-percent").textContent=`${pct}%`;$("#progress-frames").textContent=`${frame} de ${total} cuadros`;$("#progress-bar").style.width=`${pct}%`;$("#progress-ring").parentElement.style.background=`conic-gradient(var(--aqua) ${pct*3.6}deg,#d9e7e4 0deg)`;$("#progress-time").textContent=frame<3?"Calculando tiempo restante":formatRemaining(remaining); }

async function convert() {
  try {
    cancelled=false; resultBlob=null; showView("progress");
    const duration=isImage?10:validateDuration(video.duration), total=Math.max(1,Math.floor(duration*FPS)), builder=new BinBuilder(), start=performance.now();
    if(isImage){const components=await encodeComponents();for(let frame=0;frame<total;frame++){if(cancelled)throw new DOMException("Cancelado","AbortError");builder.addFrame(components);if(frame%12===0){updateProgress(frame+1,total,start);await new Promise(requestAnimationFrame);}}}
    else {video.pause();for(let frame=0;frame<total;frame++){if(cancelled)throw new DOMException("Cancelado","AbortError");await seek(frame/FPS);builder.addFrame(await encodeComponents());updateProgress(frame+1,total,start);if(frame%3===0)await new Promise(requestAnimationFrame);}}
    resultBlob=builder.finish(); const filename=`${outputName.value || "CIRCULO"}.BIN`; $("#result-data").innerHTML=`<div><dt>Archivo</dt><dd>${filename}</dd></div><div><dt>Tamaño</dt><dd>${(resultBlob.size/1e6).toFixed(1)} MB</dd></div><div><dt>Cuadros</dt><dd>${total}</dd></div><div><dt>Componentes</dt><dd>${total*3}</dd></div><div><dt>Velocidad</dt><dd>24 FPS</dd></div><div><dt>Formato</dt><dd>JPEG 4:2:0</dd></div>`;
    const url=URL.createObjectURL(resultBlob),download=$("#download-button");download.href=url;download.download=filename;showView("done");
  } catch(error) { if(error.name==="AbortError"){showView("edit");} else {showView("edit");fail(error);} }
}

$("#convert-button").addEventListener("click",convert);
$("#cancel-button").addEventListener("click",()=>cancelled=true);
$("#restart-button").addEventListener("click",()=>{resultBlob=null;fileInput.value="";showView("select");});
$("#save-button").addEventListener("click",async()=>{
  try {if(!resultBlob)return;const filename=`${outputName.value || "CIRCULO"}.BIN`;if(!window.showDirectoryPicker){$("#download-button").click();return;}const directory=await showDirectoryPicker({mode:"readwrite"});let card=false,exists=false;try{await directory.getFileHandle("CONFIG.INI");card=true;}catch{}try{await directory.getFileHandle(filename);exists=true;}catch{}if(exists&&!confirm(`${filename} ya existe. ¿Quieres reemplazarlo?`))return;const handle=await directory.getFileHandle(filename,{create:true}),writer=await handle.createWritable();await writer.write(resultBlob);await writer.close();$("#sd-status").textContent=card?"Tarjeta 3D Circle detectada · Archivo guardado":"Archivo guardado en la carpeta elegida";}catch(error){if(error.name!=="AbortError")fail(error);}
});
window.addEventListener("beforeunload",event=>{if(!$("#progress-view").hidden){event.preventDefault();event.returnValue="";}});

