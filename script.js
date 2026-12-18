"use strict";
(() => {
const STORAGE_KEY = "digital-capsules-v1";
const MAX_PHOTOS = 4;
const MAX_BYTES = 1500000;
const initial = [
{id:"demo1",title:"A letter to my future self",letter:"I hope you still make time for the things that make you feel alive. Keep being curious. Keep choosing kindness.",date:"2028-01-01",photos:[],demo:true},
{id:"demo2",title:"The little things",letter:"Slow mornings. Long conversations. That feeling of coming home. Here is a reminder to notice the beautiful little things.",date:"2026-01-01",photos:[],demo:true},
{id:"demo3",title:"Dreams worth keeping",letter:"A small collection of big dreams. I cannot wait to see how far we have come.",date:"2030-06-01",photos:[],demo:true}
];
const $ = id => document.getElementById(id);
let items = initial.map(c => ({...c,photos:[]}));
let photos = [], filter = "all", opened = null, uploading = false;
let lockSignature = "";
const form = $("capsule-form"), titleInput = $("capsule-title"), letterInput = $("capsule-letter");
const dateInput = $("opening-date"), photoInput = $("photo-input"), grid = $("capsule-grid");
const formMessage = $("form-message"), libraryMessage = $("library-message");
const dateMs = date => new Date(date + "T00:00:00").getTime();
const locked = c => dateMs(c.date) > Date.now();
function localDate(d) {
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function updateMinimumDate() {
 const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate()+1);
 dateInput.min = localDate(tomorrow);
}
function message(target,text) { target.textContent = text; target.hidden = !text; }
function validCapsule(c) {
 return c && typeof c.id === "string" && typeof c.title === "string" &&
 typeof c.letter === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.date) &&
 Number.isFinite(dateMs(c.date)) && Array.isArray(c.photos) &&
 c.photos.length <= MAX_PHOTOS && c.photos.every(p =>
 typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/i.test(p));
}
function readStored(raw) {
 const parsed = JSON.parse(raw);
 if(!Array.isArray(parsed) || !parsed.every(validCapsule)) throw new Error("Invalid saved capsules");
 return parsed;
}
try {
 const raw = localStorage.getItem(STORAGE_KEY);
 if(raw !== null) items = readStored(raw);
} catch {
 message(formMessage,"Saved capsules could not be loaded, or browser storage is unavailable. New capsules can only be saved when browser storage is available.");
}
function persist(updated,target) {
 try { localStorage.setItem(STORAGE_KEY,JSON.stringify(updated)); items=updated; return true; }
 catch { message(target,"Could not save changes. Browser storage may be full or unavailable. Try fewer or smaller photos."); return false; }
}
function element(tag,className,text) {
 const node=document.createElement(tag);
 if(className) node.className=className;
 if(text !== undefined) node.textContent=text;
 return node;
}
function photoElement(src,alt) {
 const img=element("img");img.src=src;img.alt=alt;img.loading="lazy";return img;
}
function renderPreviews() {
 $("photo-previews").replaceChildren();
 photos.forEach((src,index)=>{
  const button=element("button");button.type="button";button.title="Remove photo";
  button.setAttribute("aria-label","Remove photo "+(index+1));
  button.append(photoElement(src,"Memory "+(index+1)));
  button.addEventListener("click",()=>{photos.splice(index,1);renderPreviews();});
  $("photo-previews").append(button);
 });
}
function readImage(file) {
 return new Promise((resolve,reject)=>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)) {
   reject(new Error("Please choose JPG, PNG or WEBP images."));return;
  }
  if(file.size>MAX_BYTES) {reject(new Error("Use images smaller than 1.5 MB each."));return;}
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error("Could not read that image."));
  reader.onload=()=>{
   const image=new Image();
   image.onload=()=>resolve(String(reader.result));
   image.onerror=()=>reject(new Error("That image could not be opened. Please choose another."));
   image.src=String(reader.result);
  };
  reader.readAsDataURL(file);
 });
}
async function upload(files) {
 if(uploading || !files || !files.length)return;
 message(formMessage,"");
 const list=Array.from(files);
 if(list.length+photos.length>MAX_PHOTOS) {message(formMessage,"Choose up to four photos.");return;}
 uploading=true; $("seal-button").disabled=true;
 try {
  const urls=await Promise.all(list.map(readImage));
  photos.push(...urls);renderPreviews();
 } catch(e) {message(formMessage,e instanceof Error?e.message:"Could not read that image.");}
 finally {uploading=false;$("seal-button").disabled=false;photoInput.value="";}
}
photoInput.addEventListener("change",()=>upload(photoInput.files));
const drop=$("drop-area");
drop.addEventListener("dragover",e=>{e.preventDefault();drop.classList.add("dragging");});
drop.addEventListener("dragleave",()=>drop.classList.remove("dragging"));
drop.addEventListener("drop",e=>{e.preventDefault();drop.classList.remove("dragging");upload(e.dataTransfer.files);});
letterInput.addEventListener("input",()=>{$("letter-count").textContent=letterInput.value.length+" / 10,000";});
form.addEventListener("submit",e=>{
 e.preventDefault(); if(uploading || !form.reportValidity()) return;
 const title=titleInput.value.trim(),letter=letterInput.value.trim(),date=dateInput.value;
 if(!title || !letter) {message(formMessage,"Please add a title and a letter.");return;}
 if(!Number.isFinite(dateMs(date)) || dateMs(date)<=Date.now()) {
  message(formMessage,"Please choose a future opening date.");return;
 }
 const id=globalThis.crypto?.randomUUID?.() || Date.now()+"-"+Math.random().toString(36).slice(2);
 const updated=[{id,title,letter,date,photos:[...photos]},...items];
 if(!persist(updated,formMessage))return;
 form.reset();photos=[];renderPreviews();$("letter-count").textContent="0 / 10,000";updateMinimumDate();
 renderCards();tick();
 message(formMessage,"Your capsule is sealed. A little piece of today, saved for tomorrow.");
});
function renderCards() {
 const previousFocus = document.activeElement?.dataset?.focusKey;
 $("memory-count").textContent=items.length+" "+(items.length===1?"memory":"memories");
 grid.replaceChildren();
 const visible=items.filter(c=>filter==="all" || (filter==="locked"?locked(c):!locked(c)));
 visible.forEach((c,index)=>{
  const isLocked=locked(c);
  const card=element("article","panel capsule-card"+(isLocked?"":" unlocked"));
  const top=element("div","card-top");
  top.append(element("span","status-badge",isLocked?"Locked":"Ready to open"),
   element("span","card-type",c.demo?"SAMPLE CAPSULE":"PERSONAL CAPSULE"));
  card.append(top,element("div","memory-index","MEMORY / "+String(index+1).padStart(2,"0")),
   element("h3","",c.title),
   element("p","card-description",isLocked?"A piece of your past, waiting for its perfect moment.":"The wait is over. Step back into a moment worth keeping."));
  const meta=element("div","card-meta");
  meta.append(element("span","",(isLocked?"Opens ":"Opened ")+new Date(dateMs(c.date)).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})),
   element("span","",c.photos.length+" photos"));
  card.append(meta);
  const open=element("button","open-button",isLocked?"Waiting for the right moment":opened===c.id?"Close memory":"Open your capsule");
  open.type="button";open.disabled=isLocked;open.dataset.focusKey="open-"+c.id;
  open.setAttribute("aria-expanded",String(opened===c.id&&!isLocked));
  open.addEventListener("click",()=>{
   if(locked(c))return;
   opened=opened===c.id?null:c.id;renderCards();
  });
  card.append(open);
  if(opened===c.id&&!isLocked) {
   const content=element("div","saved-letter");
   content.append(element("p","",c.letter));
   c.photos.forEach((src,i)=>content.append(photoElement(src,"Saved memory "+(i+1))));
   card.append(content);
  }
  const remove=element("button","delete-button","Delete capsule");
  remove.type="button";remove.dataset.focusKey="delete-"+c.id;
  remove.setAttribute("aria-label","Delete capsule: "+c.title);
  remove.addEventListener("click",()=>{
   if(!window.confirm("Delete “"+c.title+"”? This permanently removes the letter and photos from this browser."))return;
   if(!persist(items.filter(item=>item.id!==c.id),libraryMessage))return;
   if(opened===c.id)opened=null;
   renderCards();tick();message(libraryMessage,"Capsule deleted.");
   document.querySelector(".filters button[aria-pressed=true]")?.focus();
  });
  card.append(remove);grid.append(card);
 });
 if(!visible.length)grid.append(element("p","empty-state",filter==="all"?"No capsules yet. Save a little piece of today above.":"No "+filter+" capsules yet."));
 lockSignature=items.map(c=>c.id+":"+locked(c)).join("|");
 if(previousFocus)Array.from(grid.querySelectorAll("button")).find(b=>b.dataset.focusKey===previousFocus)?.focus();
}
document.querySelectorAll("[data-filter]").forEach(button=>{
 button.addEventListener("click",()=>{
  filter=button.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
  renderCards();
 });
});
function tick() {
 const next=items.filter(locked).sort((a,b)=>a.date.localeCompare(b.date))[0];
 const s=next?Math.max(0,Math.floor((dateMs(next.date)-Date.now())/1000)):0;
 const values=[Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60];
 ["days","hours","minutes","seconds"].forEach((id,i)=>{$(id).textContent=String(values[i]).padStart(2,"0");});
 $("next-title").textContent=next?next.title:"Your next chapter starts here.";
 const signature=items.map(c=>c.id+":"+locked(c)).join("|");
 if(signature!==lockSignature)renderCards();
 updateMinimumDate();
}
window.addEventListener("storage",event=>{
 if(event.key!==STORAGE_KEY && event.key!==null)return;
 try {
  items=event.newValue===null?initial.map(c=>({...c,photos:[]})):readStored(event.newValue);
  opened=null;renderCards();tick();
 } catch {message(libraryMessage,"Saved data changed but could not be read. Please reload and check browser storage.");}
});
updateMinimumDate();renderCards();tick();
const timer=window.setInterval(tick,1000);
window.addEventListener("pagehide",()=>window.clearInterval(timer),{once:true});
window.addEventListener("pageshow",event=>{if(event.persisted)window.location.reload();});
})();
