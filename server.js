"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const PAGES_DIR = path.join(__dirname, "pages");
const SECTIONS = {
  physics: "Physics",
  chemistry: "Chemistry",
  biology: "Biology",
};
const PAGE_FILE_PATTERN = /^page-(\d+)\.html$/i;
const IMAGE_FILE_PATTERN = /\.(jpe?g|png|gif|webp|bmp|svg)$/i;
const TEXT_FILE_PATTERN = /\.(txt|md|text)$/i;

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sectionDir(section) { return path.join(PAGES_DIR, section); }
function assetsDir(section) { return path.join(sectionDir(section), "assets"); }

function listPages(section) {
  let files = [];
  try { files = fs.readdirSync(sectionDir(section)); } catch (_) { return []; }
  return files.map(file => {
    const match = PAGE_FILE_PATTERN.exec(file);
    return match ? { number: Number(match[1]), file } : null;
  }).filter(Boolean).sort((a, b) => a.number - b.number);
}

function listAssets(section) {
  let files = [];
  try { files = fs.readdirSync(assetsDir(section)); } catch (_) { return []; }
  return files.filter(file => IMAGE_FILE_PATTERN.test(file)).sort((a, b) => a.localeCompare(b));
}

function listTextAssets(section) {
  let files = [];
  try { files = fs.readdirSync(assetsDir(section)); } catch (_) { return []; }
  return files.filter(file => TEXT_FILE_PATTERN.test(file)).sort((a, b) => a.localeCompare(b));
}

function readPageContent(section, file) {
  try { return fs.readFileSync(path.join(sectionDir(section), file), "utf8"); }
  catch (_) { return "<p>[Page could not be read]</p>"; }
}

function layout(title, body) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body{font-family:Arial,"Noto Sans Bengali",sans-serif;line-height:1.6;margin:0;padding:16px;background:#f7f7f9;color:#1a1a1a}main{max-width:1000px;margin:0 auto;background:#fff;padding:20px;border-radius:8px;box-shadow:0 1px 4px #0002}h1{margin-top:0}a{color:#0b5cd6}.toc a{display:inline-block;margin:2px 6px 2px 0}section.page{border-top:2px solid #ddd;margin-top:24px;padding-top:12px}svg,img{max-width:100%;height:auto}.pager{display:flex;justify-content:space-between;margin-top:20px}.muted{color:#666}.subject-ocr{margin-top:30px;padding:18px;border:1px solid #e3d5c6;border-radius:10px;background:#fffaf4}.subject-ocr h2{margin-top:0}.ocr-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.ocr-actions label,.ocr-actions button,.ocr-run{cursor:pointer;border:1px solid #7d3926;border-radius:6px;padding:8px 12px;background:#7d3926;color:#fff;font:inherit}.ocr-actions input{display:none}.ocr-status{min-height:22px;color:#6b5546}.ocr-grid{display:grid;gap:16px;margin-top:15px}.ocr-card,.text-card{padding:14px;border:1px solid #ddd;border-radius:8px;background:#fff}.ocr-card{display:grid;grid-template-columns:minmax(180px,38%) 1fr;gap:16px}.ocr-card img{display:block;max-width:100%;max-height:360px;margin:auto;border:1px solid #ddd}.ocr-card h3,.text-card h3{margin-top:0;overflow-wrap:anywhere}.text-card pre{white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.6 Arial,"Noto Sans Bengali",sans-serif;margin:0}.ocr-text{min-height:130px;width:100%;padding:10px;border:1px solid #ccc;border-radius:6px;resize:vertical;font:16px/1.6 Arial,"Noto Sans Bengali",sans-serif}.ocr-progress{height:7px;border-radius:7px;overflow:hidden;background:#eee;margin:8px 0}.ocr-progress span{display:block;width:0;height:100%;background:#b96742}.ocr-empty{padding:18px;border:1px dashed #bbb;color:#666;text-align:center}@media(max-width:700px){.ocr-card{grid-template-columns:1fr}}
</style></head><body><main>${body}</main></body></html>`;
}

function subjectOcr(section) {
  const name = SECTIONS[section];
  const assets = listAssets(section);
  const textAssets = listTextAssets(section);
  const existingImages = assets.map((file, index) => `<article class="ocr-card"><div><img src="/${section}/assets/${encodeURIComponent(file)}" alt="${escapeHtml(file)}"></div><div><h3>${escapeHtml(file)}</h3><div class="ocr-progress"><span id="asset-progress-${index}"></span></div><textarea class="ocr-text" id="asset-text-${index}" placeholder="Run OCR दबाइए..."></textarea><button class="ocr-run" data-asset="${escapeHtml(file)}" data-output="asset-text-${index}" data-progress="asset-progress-${index}">Run OCR</button></div></article>`).join("");
  const existingText = textAssets.map(file => {
    let text = "[Text file could not be read]";
    try { text = fs.readFileSync(path.join(assetsDir(section), file), "utf8"); } catch (_) {}
    return `<article class="text-card"><h3>${escapeHtml(file)}</h3><pre>${escapeHtml(text)}</pre></article>`;
  }).join("");
  return `<section class="subject-ocr"><h2>${escapeHtml(name)} OCR</h2><p>Photo par hi OCR chalega. Text file direct website par dikhegi; text file par OCR nahi chalega.</p><div class="ocr-actions"><label>Upload Folder<input class="ocr-folder" type="file" accept="image/*,.txt,.md,.text" webkitdirectory directory multiple></label><label>Upload Photos/Text<input class="ocr-files" type="file" accept="image/*,.txt,.md,.text" multiple></label><button class="ocr-clear" type="button">Clear</button></div><p class="ocr-status" role="status">${assets.length + textAssets.length ? `${assets.length} photo(s) और ${textAssets.length} text file(s) इस folder में मिलीं।` : "इस folder में अभी कोई file नहीं है।"}</p><div class="ocr-grid">${existingImages}${existingText}<div class="ocr-local-empty ocr-empty">Upload की गई files यहाँ दिखेंगी।</div></div></section><script src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"></script><script>
(() => { const root=document.currentScript.previousElementSibling; const folder=root.querySelector('.ocr-folder'); const files=root.querySelector('.ocr-files'); const clear=root.querySelector('.ocr-clear'); const status=root.querySelector('.ocr-status'); const grid=root.querySelector('.ocr-grid'); let workerPromise;
const isImage=file=>file.type.startsWith('image/')||/\.(jpe?g|png|gif|webp|bmp|svg)$/i.test(file.name); const isText=file=>file.type.startsWith('text/')||/\.(txt|md|text)$/i.test(file.name);
async function worker(){ if(!workerPromise) workerPromise=Tesseract.createWorker('ben+eng',1,{logger:m=>{if(m.status==='recognizing text')status.textContent='OCR: '+Math.round((m.progress||0)*100)+'%';}}); return workerPromise; }
function temporaryText(output,text){output.value=text;window.setTimeout(()=>{output.value='';},10*60*1000);}
function addImageCard(file){const card=document.createElement('article');card.className='ocr-card';const left=document.createElement('div'),right=document.createElement('div'),img=document.createElement('img'),h=document.createElement('h3'),bar=document.createElement('div'),fill=document.createElement('span'),out=document.createElement('textarea');img.src=URL.createObjectURL(file);img.alt=file.name;h.textContent=file.webkitRelativePath||file.name;bar.className='ocr-progress';bar.append(fill);out.className='ocr-text';out.placeholder='OCR text yahan show hoga...';left.append(img);right.append(h,bar,out);card.append(left,right);grid.insertBefore(card,grid.querySelector('.ocr-local-empty'));return {fill,out};}
async function run(file,ui){const w=await worker();const r=await w.recognize(file,{logger:m=>{if(m.status==='recognizing text')ui.fill.style.width=Math.round((m.progress||0)*100)+'%';}});ui.fill.style.width='100%';temporaryText(ui.out,r.data.text.trim()||'[Text not detected]');}
async function process(list){const selected=[...list].filter(file=>isImage(file)||isText(file));if(!selected.length){status.textContent='Image ya text file select करें।';return;}for(const file of selected){if(isText(file)){const card=document.createElement('article');card.className='text-card';const h=document.createElement('h3'),pre=document.createElement('pre');h.textContent=file.webkitRelativePath||file.name;pre.textContent=await file.text();card.append(h,pre);grid.insertBefore(card,grid.querySelector('.ocr-local-empty'));}else{const ui=addImageCard(file);try{await run(file,ui);}catch(e){ui.out.value='OCR error: '+e.message;}}}status.textContent=selected.length+' file(s) process हो गईं।';}
folder.addEventListener('change',e=>process(e.target.files));files.addEventListener('change',e=>process(e.target.files));clear.addEventListener('click',()=>{grid.querySelectorAll('img[src^="blob:"]').forEach(img=>img.closest('.ocr-card').remove());grid.querySelectorAll('.text-card').forEach(card=>card.remove());folder.value='';files.value='';status.textContent='Upload cleared.';});
root.querySelectorAll('.ocr-run').forEach(button=>button.addEventListener('click',async()=>{const file=button.dataset.asset;const output=document.getElementById(button.dataset.output);const fill=document.getElementById(button.dataset.progress);const response=await fetch('/${section}/assets/'+encodeURIComponent(file));const blob=await response.blob();try{const r=await (await worker()).recognize(blob,{logger:m=>{if(m.status==='recognizing text')fill.style.width=Math.round((m.progress||0)*100)+'%';}});fill.style.width='100%';temporaryText(output,r.data.text.trim()||'[Text not detected]');}catch(e){temporaryText(output,'OCR error: '+e.message);}})); })();</script>`;
}
function homePage() {
  const items = Object.keys(SECTIONS).map(key => `<li><a href="/${key}">${SECTIONS[key]}</a> <span class="muted">(${listPages(key).length} pages, ${listAssets(key).length} images)</span></li>`).join("\n");
  return layout("Home", `<h1>Study Website</h1><p>Physics, Chemistry और Biology में अपने pages तथा photos रखें।</p><ul>${items}</ul>`);
}

function sectionPage(section) {
  const pages = listPages(section); const name = SECTIONS[section];
  const toc = pages.map(p => `<a href="#page-${p.number}">Page ${p.number}</a>`).join("\n");
  const content = pages.map(p => `<section class="page" id="page-${p.number}"><h2>${name} - Page ${p.number}</h2>${readPageContent(section,p.file)}<p class="muted"><a href="/${section}/page-${p.number}">Open only this page</a></p></section>`).join("\n");
  return layout(name, `<h1>${name}</h1><p><a href="/">Back to Home</a></p><nav class="toc">${toc}</nav>${content || '<p class="muted">No HTML pages yet. Upload photos below or add page-1.html, page-2.html...</p>'}${subjectOcr(section)}`);
}

function singlePage(section, number) {
  const pages=listPages(section); const index=pages.findIndex(p=>p.number===number); if(index<0)return null; const name=SECTIONS[section]; const prev=pages[index-1], next=pages[index+1];
  return layout(`${name} - Page ${number}`, `<p><a href="/${section}">All ${name} pages</a></p><h1>${name} - Page ${number}</h1>${readPageContent(section,pages[index].file)}<div class="pager">${prev?`<a href="/${section}/page-${prev.number}">&larr; Page ${prev.number}</a>`:'<span></span>'}${next?`<a href="/${section}/page-${next.number}">Page ${next.number} &rarr;</a>`:'<span></span>'}</div>`);
}

function send(res,status,body,contentType="text/html; charset=utf-8"){res.writeHead(status,{"Content-Type":contentType,"X-Content-Type-Options":"nosniff"});res.end(body);}
function sendAsset(res,section,file){if((!IMAGE_FILE_PATTERN.test(file)&&!TEXT_FILE_PATTERN.test(file))||file.includes("/")||file.includes("\\"))return send(res,404,"Not found","text/plain");const full=path.join(assetsDir(section),file);if(!fs.existsSync(full))return send(res,404,"Not found","text/plain");const types={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",gif:"image/gif",webp:"image/webp",bmp:"image/bmp",svg:"image/svg+xml",txt:"text/plain; charset=utf-8",md:"text/plain; charset=utf-8",text:"text/plain; charset=utf-8"};const ext=path.extname(file).slice(1).toLowerCase();res.writeHead(200,{"Content-Type":types[ext]||"application/octet-stream"});fs.createReadStream(full).pipe(res);}

const server=http.createServer((req,res)=>{if(req.method!=="GET"&&req.method!=="HEAD")return send(res,405,"Not allowed");let pathname;try{pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);}catch(_){return send(res,400,"Bad request");}const parts=pathname.split("/").filter(Boolean);if(!parts.length)return send(res,200,homePage());if(parts.length===1&&parts[0]==="healthz")return send(res,200,"ok","text/plain");const section=parts[0];if(Object.prototype.hasOwnProperty.call(SECTIONS,section)){if(parts.length===1)return send(res,200,sectionPage(section));if(parts.length===2&&parts[1]==="assets")return send(res,404,"Not found");if(parts.length===3&&parts[1]==="assets")return sendAsset(res,section,parts[2]);if(parts.length===2){const m=/^page-(\d+)$/i.exec(parts[1]);if(m){const html=singlePage(section,Number(m[1]));if(html)return send(res,200,html);}}}return send(res,404,layout("Not found",'<h1>Page not found</h1><p><a href="/">Back to Home</a></p>'));});
server.listen(PORT,()=>console.log(`Website running on port ${PORT}`));
