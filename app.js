(()=>{"use strict";
const STORE="birthday-calendar-ru-v2",OLD_STORE="birthday-calendar-ru-v1",PREFS="birthday-calendar-prefs-v2",PROFILE="birthday-calendar-profile-v2",GUEST="birthday-calendar-guest-v1";
const relationKeys=["family","friend","colleague","partner","other"],icons={family:"👨‍👩‍👧‍👦",friend:"🤝",colleague:"💼",partner:"♥",other:"👤"},legacy={"Семья":"family","Друг":"friend","Коллега":"colleague","Партнёр":"partner","Другое":"other","Familie":"family","Prieten":"friend","Coleg":"colleague","Partener":"partner","Altă relație":"other"};
const eventTypes=["birthday","anniversary","nameDay","important"],giftStatuses=["idea","chosen","ordered","wrapped","given"];
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
$$(".dialog-close[data-dismiss]").forEach(button=>button.addEventListener("click",()=>button.closest("dialog").close("cancel")));
$$(".app-dialog").forEach(dialog=>dialog.addEventListener("close",()=>{if(!dialog.open)dialog.querySelector(".dialog-scroll").scrollTop=0}));
// iOS may resize only the visual viewport when the keyboard appears.
if(window.visualViewport){
  const viewport=window.visualViewport,root=document.documentElement;
  const fitDialog=()=>{
    const insetKeyboard=viewport.scale===1&&root.clientHeight-viewport.height>120;
    root.toggleAttribute("data-keyboard-viewport",insetKeyboard);
    if(insetKeyboard){
      root.style.setProperty("--dialog-viewport-height",`${viewport.height}px`);
      root.style.setProperty("--dialog-viewport-top",`${viewport.offsetTop}px`);
    }else{
      root.style.removeProperty("--dialog-viewport-height");
      root.style.removeProperty("--dialog-viewport-top");
    }
  };
  viewport.addEventListener("resize",fitDialog);
  viewport.addEventListener("scroll",fitDialog);
}

const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const safePhoto=v=>typeof v==="string" && v.length<=1500000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)?v:"";
const textValue=(v,max=2000)=>typeof v==="string"?v.slice(0,max):"";
function normalizeItem(raw){
 const x=raw&&typeof raw==="object"?raw:{},name=textValue(x.name,300),date=textValue(x.date,10);
 const d=new Date(date+"T00:00:00Z");
 if(!name||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)return null;
 const r=legacy[x.relation]||x.relation;
 return {...x,id:/^[A-Za-z0-9_-]{1,128}$/.test(x.id||"")?String(x.id):crypto.randomUUID(),name,date,relation:relationKeys.includes(r)?r:"other",eventType:eventTypes.includes(x.eventType)?x.eventType:"birthday",giftStatus:giftStatuses.includes(x.giftStatus)?x.giftStatus:"idea",photo:safePhoto(x.photo),budget:Number.isFinite(Number(x.budget))?Math.max(0,Math.min(1000000,Number(x.budget))):0,
  phone:textValue(x.phone),interests:textValue(x.interests),personality:textValue(x.personality),style:textValue(x.style),wishlist:textValue(x.wishlist),gift:textValue(x.gift),note:textValue(x.note),
  giftHistory:Array.isArray(x.giftHistory)?x.giftHistory.filter(y=>y&&Number.isInteger(Number(y.year))).map(y=>({...y,year:Number(y.year),gift:textValue(y.gift)})):[]};
}
const normalizeItems=v=>Array.isArray(v)?v.map(normalizeItem).filter(Boolean):[];
const normalizePrefs=v=>({lang:v?.lang==="ru"?"ru":"ro",theme:["light","dark","auto"].includes(v?.theme)?v.theme:"auto"});
const normalizeProfile=v=>v&&typeof v==="object"?{name:textValue(v.name,40),currency:["MDL","RON","EUR","USD"].includes(v.currency)?v.currency:"MDL",mode:v.mode==="public"?"public":"private"}:null;
const queryParams=new URLSearchParams(location.search),shareParam=queryParams.get("share"),wishlistParam=queryParams.get("wishlist"),isPublicView=!!shareParam;
let items=[],prefs=normalizePrefs({}),profile=null,relation="family",filter="all",messagePerson=null,messageTone="warm",pendingPhoto="";
let currentUser=null,authMode="login",cloudTimer=null,scope="pending",authVersion=0,loadingAccount=true;
const scoped=key=>key+":scope:"+scope;
function loadScope(next){
 scope=next;items=normalizeItems(read(scoped(STORE),[]));prefs=normalizePrefs(read(scoped(PREFS),{}));profile=normalizeProfile(read(scoped(PROFILE),null));
 filter="all";messagePerson=null;pendingPhoto="";const settings=MomentReminders.settings(read(scoped("birthday-reminder-export-v1"),{}).time,read(scoped("birthday-reminder-export-v1"),{}).offsets||[30,7,1,0]);$("#momentAlertTime").value=settings.time;$("[data-reminder-offset]").forEach(el=>el.checked=settings.offsets.includes(Number(el.dataset.reminderOffset)));document.querySelectorAll("dialog[open]").forEach(d=>{if(d.id!=="authDialog")d.close();});
}
const tr=()=>I18N[prefs.lang],saveItems=()=>{if(isPublicView||loadingAccount)return;localStorage.setItem(scoped(STORE),JSON.stringify(items));queueCloudSave()},savePrefs=()=>{if(!isPublicView) localStorage.setItem(scoped(PREFS),JSON.stringify(prefs))};
function publicPayload(){return profile?.mode==="public"?{privacyVersion:2,public:true,name:profile?.name||"",currency:profile?.currency||"MDL",items:items.map(x=>({id:x.id,name:x.name,date:"2000-"+x.date.slice(5),eventType:x.eventType,relation:"other"}))}:{privacyVersion:2,public:false,name:"",currency:"MDL",items:[]};}
function writeCurrentCloud(uid){return Promise.all([AppCloud.saveUserData(uid,{profile,prefs,items}),AppCloud.setPublicShare(uid,publicPayload())]);}
function queueCloudSave(){if(!currentUser||isPublicView||loadingAccount)return;clearTimeout(cloudTimer);const uid=currentUser.uid,version=authVersion;cloudTimer=setTimeout(()=>{if(currentUser?.uid!==uid||version!==authVersion)return;writeCurrentCloud(uid).catch(()=>toast(prefs.lang==="ru"?"Не удалось сохранить в облаке":"Salvarea în cloud a eșuat"));},700);}
function offerLegacyImport(){
 const legacyItems=read(STORE,read(OLD_STORE,[]));if(!Array.isArray(legacyItems)||!legacyItems.length||localStorage.getItem(scoped(STORE)))return;
 const message=prefs.lang==="ru"?"На этом устройстве есть старые локальные данные, которые могут принадлежать другому пользователю. Импортировать их в текущий профиль? Исходная копия сохранится.":"Pe acest dispozitiv există date locale vechi, posibil ale altui utilizator. Le imporți explicit în profilul curent? Copia originală rămâne păstrată.";
 if(!confirm(message))return;items=normalizeItems(legacyItems);profile=normalizeProfile(read(PROFILE,null));if(profile)profile.mode="private";prefs=normalizePrefs(read(PREFS,{}));
 localStorage.setItem(scoped(STORE),JSON.stringify(items));localStorage.setItem(scoped(PROFILE),JSON.stringify(profile));savePrefs();
}
function parts(v){const[y,m,d]=String(v).split("-").map(Number);return{y,m,d}}
function birthdayInfo(v){const{y}=parts(v),next=MomentReminders.occ(v);return{days:MomentReminders.days(v),age:next?next.getFullYear()-y:0,next}}
function dateText(v,year=true){const{y,m,d}=parts(v);if(isPublicView)year=false;return new Intl.DateTimeFormat(prefs.lang==="ru"?"ru-RU":"ro-RO",{day:"numeric",month:"long",...(year?{year:"numeric"}:{})}).format(new Date(y,m-1,d))}
const zodiacSigns=[
  {key:"capricorn",symbol:"♑",from:1222,to:1231},{key:"capricorn",symbol:"♑",from:101,to:119},
  {key:"aquarius",symbol:"♒",from:120,to:218},{key:"pisces",symbol:"♓",from:219,to:320},
  {key:"aries",symbol:"♈",from:321,to:419},{key:"taurus",symbol:"♉",from:420,to:520},
  {key:"gemini",symbol:"♊",from:521,to:620},{key:"cancer",symbol:"♋",from:621,to:722},
  {key:"leo",symbol:"♌",from:723,to:822},{key:"virgo",symbol:"♍",from:823,to:922},
  {key:"libra",symbol:"♎",from:923,to:1022},{key:"scorpio",symbol:"♏",from:1023,to:1121},
  {key:"sagittarius",symbol:"♐",from:1122,to:1221}
];
function zodiacInfo(date){const{m,d}=parts(date),value=m*100+d;return zodiacSigns.find(sign=>value>=sign.from&&value<=sign.to)||null}
function zodiacText(date){const sign=zodiacInfo(date);return sign?`${sign.symbol} ${tr().zodiacSigns?.[sign.key]||sign.key}`:""}
function updateZodiacField(){const field=$("#personZodiac");const birthday=$("#personEventType").value==="birthday";if(field){field.value=birthday?zodiacText($("#personDate").value):"";field.closest("label").hidden=!birthday}const caption=$("#personDateLabel");caption.dataset.i18n=birthday?"birthDate":"eventDate";caption.textContent=tr()[caption.dataset.i18n]}
function dayText(days){const t=tr();if(days===0)return t.todayLabel;if(days===1)return t.tomorrow;let n=t.day2;if(prefs.lang==="ru"){const a=days%10,b=days%100;n=a===1&&b!==11?t.day1:a>=2&&a<=4&&!(b>=12&&b<=14)?t.day2:t.day5}return`${t.inPrefix} ${days} ${n}`}
function formatMoney(n){return new Intl.NumberFormat(prefs.lang==="ru"?"ru-RU":"ro-RO",{style:"currency",currency:profile?.currency||"MDL",maximumFractionDigits:0}).format(Number(n)||0)}
function avatar(x,cls="mini-avatar"){return`<div class="${cls}">${x.photo?`<img src="${esc(x.photo)}" alt="">`:esc((x.name||"?").slice(0,1).toUpperCase())}</div>`}
function toast(text){const el=$("#toast");el.textContent=text;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2200)}
function applyTheme(){const value=prefs.theme==="auto"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):prefs.theme;document.documentElement.dataset.theme=value;$("meta[name=theme-color]").content=value==="light"?"#f0eee9":"#101827"}
function translate(){const t=tr();document.documentElement.lang=prefs.lang;$$("[data-i18n-aria]").forEach(el=>el.setAttribute("aria-label",t[el.dataset.i18nAria]));document.title=prefs.lang==="ru"?"Календарь дней рождения":"Calendarul aniversărilor";$$('[data-i18n]').forEach(el=>{if(t[el.dataset.i18n]!=null)el.textContent=t[el.dataset.i18n]});$$('[data-i18n-placeholder]').forEach(el=>el.placeholder=t[el.dataset.i18nPlaceholder]||"");$$('[data-i18n-title]').forEach(el=>el.title=t[el.dataset.i18nTitle]||"");$("#languageSlider").classList.toggle("ru",prefs.lang==="ru");$$('[data-lang]').forEach(b=>b.classList.toggle("active",b.dataset.lang===prefs.lang));renderRelations();renderFilters();updateProfileUI();renderAll()}
function renderRelations(){$("#relationGrid").innerHTML=relationKeys.map(k=>`<button type="button" data-relation="${k}" class="${relation===k?"selected":""}"><span>${icons[k]}</span>${tr().relations[k]}</button>`).join("");$$('[data-relation]').forEach(b=>b.onclick=()=>{relation=b.dataset.relation;renderRelations()})}
function renderFilters(){const t=tr(),filters=[["all",t.all],["month",t.thisMonth],["soon",t.next30],...relationKeys.map(k=>[k,`${icons[k]} ${t.relations[k]}`])];$("#filterRow").innerHTML=filters.map(([k,label])=>`<button class="${filter===k?"active":""}" data-filter="${k}">${label}</button>`).join("");$$('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;renderFilters();renderList()})}
function filteredItems(){const q=$("#searchInput").value.trim().toLocaleLowerCase(),month=new Date().getMonth()+1;return [...items].filter(x=>!q||[x.name,x.note,x.interests,x.gift].some(v=>String(v||"").toLocaleLowerCase().includes(q))).filter(x=>filter==="all"||filter==="month"&&parts(x.date).m===month||filter==="soon"&&birthdayInfo(x.date).days<=30||relationKeys.includes(filter)&&x.relation===filter).sort((a,b)=>birthdayInfo(a.date).days-birthdayInfo(b.date).days)}
function emptyBlock(title,text,button=false){return`<div class="empty-state liquid"><div class="empty-icon">🎁</div><h3>${title}</h3><p>${text}</p>${button?`<button data-empty-add>＋ ${tr().add}</button>`:""}</div>`}
function renderStats(){const now=new Date(),month=now.getMonth()+1,soon=items.filter(x=>birthdayInfo(x.date).days<=30).length,budget=items.reduce((s,x)=>s+(Number(x.budget)||0),0);$("#totalCount").textContent=items.length;$("#monthCount").textContent=items.filter(x=>parts(x.date).m===month).length;$("#soonCount").textContent=soon;$("#budgetCount").textContent=budget?new Intl.NumberFormat(prefs.lang==="ru"?"ru-RU":"ro-RO",{notation:"compact",maximumFractionDigits:1}).format(budget):"0";$("#addAllCalendar").disabled=!items.length;$("#listCount").textContent=items.length;if("setAppBadge" in navigator){items.filter(x=>birthdayInfo(x.date).days<=7).length?navigator.setAppBadge(soon).catch(()=>{}):navigator.clearAppBadge().catch(()=>{})}}
function eventLabel(x){return tr().eventTypes?.[x.eventType]||tr().eventTypes?.birthday||"Aniversare"}
const gallery = $("#birthdayList"), detailsDialog = $("#eventDetailDialog");
let coverItems = [], coverIndex = 0, coverSelectedId = null, openDetailId = null;
let swipe = null, blockGalleryClickUntil = 0;
const coverReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function coverDistance(index) {
  let offset = index - coverIndex;
  const count = coverItems.length;
  if (count > 2) {
    if (offset > count / 2) offset -= count;
    if (offset < -count / 2) offset += count;
  }
  return offset;
}

function paintCoverflow() {
  const section = gallery.querySelector(".coverflow");
  if (!section || !coverItems.length) return;
  coverSelectedId = coverItems[coverIndex].id;
  gallery.querySelectorAll(".cover-card").forEach((card, index) => {
    const actual = coverDistance(index), offset = Math.max(-2, Math.min(2, actual));
    const previous = card.dataset.offset;
    const wrapped = previous !== undefined && Math.abs(Number(previous) - actual) > 1;
    card.dataset.offset = String(actual);
    if (wrapped) card.classList.add("cover-wrap");
    const selected = actual === 0;
    if (Math.abs(actual) > 1) {
      card.setAttribute("aria-hidden", "true");
      card.tabIndex = -1;
    } else {
      card.removeAttribute("aria-hidden");
      card.tabIndex = 0;
    }
    card.dataset.face = selected ? "center" : actual === -1 ? "left" : actual === 1 ? "right" : "parked";
    card.style.setProperty("--slide-x", offset * 49 + "%");
    card.style.setProperty("--slide-angle", (offset < 0 ? -28 : offset > 0 ? 28 : 0) + "deg");
    card.style.setProperty("--slide-z", (selected ? 0 : Math.abs(actual) === 1 ? -52 : -120) + "px");
    card.style.setProperty("--slide-scale", selected ? 1 : Math.abs(actual) === 1 ? .88 : .72);
    if (selected) card.setAttribute("aria-current", "true"); else card.removeAttribute("aria-current");
    if (wrapped) {
      // Reposition the circular edge behind the deck, rather than flying across it.
      clearTimeout(card.coverWrapTimer);
      card.coverWrapTimer = setTimeout(() => card.classList.remove("cover-wrap"), 630);
    }
  });
  gallery.querySelector("[data-cover-step='-1']").disabled = coverItems.length === 2 && coverIndex === 0;
  gallery.querySelector("[data-cover-step='1']").disabled = coverItems.length === 2 && coverIndex === 1;
  gallery.querySelector(".cover-position").textContent = `${coverIndex + 1} / ${coverItems.length}`;
  gallery.querySelector(".cover-update").textContent = coverItems[coverIndex].name;
}

function moveCover(delta) {
  const count = coverItems.length;
  if (count < 2) return false;
  const next = count > 2 ? (coverIndex + delta + count) % count : Math.max(0, Math.min(count - 1, coverIndex + delta));
  if (next === coverIndex) return false;
  const focusedCard = document.activeElement?.classList.contains("cover-card");
  coverIndex = next;
  paintCoverflow();
  if (focusedCard) gallery.querySelector('.cover-card[data-face="center"]')?.focus({ preventScroll: true });
  return true;
}

function openCoverDetails(item) {
  const t = tr(), info = birthdayInfo(item.date), birthday = item.eventType === "birthday";
  const rel = t.relations[item.relation] || item.relation;
  const row = (label, value) => `<div class="detail-fact"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  $("#eventDetailTitle").textContent = item.name;
  $("#eventDetailType").textContent = eventLabel(item);
  const target = $("#eventDetailBody");
  target.innerHTML = `<div class="detail-cover" data-event-kind="${item.eventType}">${avatar(item,"avatar")}<div><strong>${esc(dayText(info.days))}</strong><span>${esc(dateText(item.date))}</span></div></div>
    <dl class="event-facts">
      ${rel ? row(t.relationQuestion, rel) : ""}
      ${birthday && !isPublicView ? row(t.coverAge, `${info.age} ${t.years}`) : ""}
      ${birthday && zodiacText(item.date) ? row(t.zodiac, zodiacText(item.date)) : ""}
      ${item.interests ? row(t.interests, item.interests) : ""}
      ${!isPublicView && item.note ? row(t.note, item.note) : ""}
    </dl>
    ${isPublicView ? "" : `<div class="event-detail-actions">
      <button type="button" data-msg="${esc(item.id)}">✦ ${esc(t.message)}</button>
      <button type="button" data-cal="${esc(item.id)}">▣ ${esc(t.calendarAction)}</button>
      <button type="button" data-edit="${esc(item.id)}">✎ ${esc(t.edit)}</button>
      <button type="button" class="danger-outline" data-del="${esc(item.id)}">⌫ ${esc(t.delete)}</button>
    </div>`}`;
  target.querySelectorAll("[data-edit], [data-msg]").forEach(button=>button.addEventListener("click",()=>detailsDialog.close()));
  bindItemActions(target);
  openDetailId = item.id;
  if (!detailsDialog.open) detailsDialog.showModal();
  target.scrollTop = 0;
}

function renderList() {
  endCoverDrag();
  const t = tr();
  coverItems = filteredItems();
  if (detailsDialog.open && !items.some(item=>item.id===openDetailId)) detailsDialog.close();
  if (!coverItems.length) {
    gallery.innerHTML = items.length ? emptyBlock(t.coverNoResults, "", false) : emptyBlock(t.emptyTitle,t.emptyText,!isPublicView);
    gallery.querySelector("[data-empty-add]")?.addEventListener("click",()=>openPerson());
    return;
  }
  coverIndex = Math.max(0, coverItems.findIndex(item=>item.id===coverSelectedId));
  gallery.innerHTML = `<div class="coverflow" data-single="${coverItems.length===1}">
    <div class="cover-viewport">
      ${coverItems.map((item,index)=>`<button type="button" class="cover-card" data-cover-index="${index}" data-event-kind="${item.eventType}"
        aria-label="${esc(t.coverOpen.replace("{name}",item.name))}" aria-controls="eventDetailDialog" aria-haspopup="dialog">
        <span class="cover-art" aria-hidden="true">${item.photo ? `<img alt="" loading="lazy" decoding="async" draggable="false" src="${esc(item.photo)}">` : `<span class="cover-monogram">${esc(Array.from(item.name || "?")[0])}</span>`}</span>
        <span class="cover-caption"><strong>${esc(item.name)}</strong><small>${esc(eventLabel(item))}</small></span>
      </button>`).join("")}
    </div>
    <div class="cover-bar">
      <button type="button" data-cover-step="-1" aria-label="${esc(t.coverPrev)}"><span aria-hidden="true">‹</span></button>
      <span class="cover-position" aria-hidden="true"></span><span class="cover-update visually-hidden" role="status"></span>
      <button type="button" data-cover-step="1" aria-label="${esc(t.coverNext)}"><span aria-hidden="true">›</span></button>
    </div>
    <p class="cover-hint">${esc(coverItems.length===1?t.coverTap:t.coverHelp)}</p>
  </div>`;
  paintCoverflow();
}

$("#eventDetailBack").addEventListener("click",()=>detailsDialog.close());
detailsDialog.addEventListener("close",()=>{if(!detailsDialog.open)openDetailId=null});
gallery.addEventListener("click", event => {
  const arrow = event.target.closest("[data-cover-step]");
  if (arrow) { moveCover(Number(arrow.dataset.coverStep)); return; }
  const card = event.target.closest(".cover-card");
  if (!card || (event.detail !== 0 && performance.now() < blockGalleryClickUntil)) return;
  const index = Number(card.dataset.coverIndex);
  if (!coverItems[index]) return;
  coverIndex = index;
  paintCoverflow();
  openCoverDetails(coverItems[index]);
});
gallery.addEventListener("keydown", event=>{
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  if (!event.target.closest(".coverflow")) return;
  event.preventDefault();
  moveCover(event.key === "ArrowLeft" ? -1 : 1);
});
function endCoverDrag() {
  const current = swipe;
  swipe = null;
  if (!current) return;
  current.viewport.classList.remove("cover-dragging");
  current.viewport.style.removeProperty("--drag-x");
}

gallery.addEventListener("pointerdown", event=>{
  const viewport = event.target.closest(".cover-viewport");
  if (!viewport || coverItems.length < 2 || !event.isPrimary || event.pointerType === "mouse") return;
  endCoverDrag();
  swipe = { id:event.pointerId, x:event.clientX, y:event.clientY, viewport, axis:null };
}, { passive:true });

window.addEventListener("pointermove", event=>{
  const current = swipe;
  if (!current || current.id !== event.pointerId) return;
  const dx = event.clientX - current.x, dy = event.clientY - current.y;
  if (!current.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
    if (Math.abs(dy) >= Math.abs(dx)) { endCoverDrag(); return; }
    if (Math.abs(dx) > Math.abs(dy) * 1.3) current.axis = "x";
  }
  if (current.axis !== "x" || coverReducedMotion.matches) return;
  const edge = coverItems.length === 2 && (coverIndex === 0 ? dx > 0 : dx < 0);
  const travel = Math.tanh(dx / 150) * (edge ? 35 : 106);
  current.viewport.classList.add("cover-dragging");
  current.viewport.style.setProperty("--drag-x", travel.toFixed(1) + "px");
}, { passive:true });

window.addEventListener("pointercancel", event=>{if(swipe?.id===event.pointerId)endCoverDrag()}, { passive:true });
window.addEventListener("pointerup", event=>{
  if (!swipe || swipe.id !== event.pointerId) return;
  const dx=event.clientX-swipe.x, dy=event.clientY-swipe.y;
  const wasDragging = swipe.axis === "x";
  endCoverDrag();
  if (wasDragging || (Math.abs(dx) >= 34 && Math.abs(dx) > Math.abs(dy))) {
    blockGalleryClickUntil=performance.now()+450;
  }
  if (Math.abs(dx)<38 || Math.abs(dx)<Math.abs(dy)*1.35) return;
  moveCover(dx>0?-1:1);
}, { passive:true });

function renderYear(){const t=tr();$("#yearGrid").innerHTML=t.months.map((name,index)=>{const list=items.filter(x=>parts(x.date).m===index+1).sort((a,b)=>parts(a.date).d-parts(b.date).d);return`<div class="anniversary-stage month-stage" data-scene="month-${index}"><article class="month-card liquid anniversary-card-3d"><header><h3>${name}</h3><span>${list.length}</span></header>${list.length?list.map(x=>`<div class="month-person" data-event-kind="${x.eventType}"><b>${String(parts(x.date).d).padStart(2,"0")}</b><span>${esc(x.name)}</span></div>`).join(""):`<p class="month-empty">${t.emptyYear}</p>`}</article></div>`}).join("")}
function suggestedGift(x){if(x.gift)return x.gift;const s=String(x.interests||"").toLowerCase(),ru=prefs.lang==="ru";if(/cafe|coffee|коф/.test(s))return ru?"Подарочный набор кофе или термокружка":"Set de cafea sau cană termo";if(/carte|book|книг/.test(s))return ru?"Книга или сертификат книжного магазина":"Carte sau voucher la librărie";if(/travel|călător|путеше/.test(s))return ru?"Дорожный органайзер или впечатление":"Organizator de călătorie sau experiență";if(/sport|fitness|спорт/.test(s))return ru?"Спортивный аксессуар или абонемент":"Accesoriu sportiv sau abonament";if(/beauty|frumuse|космет/.test(s))return ru?"Набор ухода или сертификат SPA":"Set de îngrijire sau voucher SPA";return ru?"Персональный подарок по интересам":"Cadou personalizat după interese"}
function renderGifts(){const t=tr(),list=items.filter(x=>x.gift||x.interests||Number(x.budget));$("#giftBudgetTotal").textContent=formatMoney(items.reduce((s,x)=>s+(Number(x.budget)||0),0));$("#giftList").innerHTML=list.length?list.sort((a,b)=>birthdayInfo(a.date).days-birthdayInfo(b.date).days).map(x=>`<article class="gift-row liquid"><span class="gift-icon">🎁</span><div class="gift-copy"><h3>${esc(x.name)}</h3><p>${esc(suggestedGift(x))}</p>${x.interests?`<p>♡ ${esc(x.interests)}</p>`:""}<div class="gift-tools"><select data-gift-status="${esc(x.id)}" aria-label="${t.giftProgress||"Progres"}">${giftStatuses.map(s=>`<option value="${s}" ${x.giftStatus===s?"selected":""}>${t.giftStatuses?.[s]||s}</option>`).join("")}</select><button class="ai-gift-button" type="button" data-ai-gift="${esc(x.id)}">✦ ${t.aiGiftButton||"Sfaturi AI"}</button><button class="history-button" type="button" data-gift-history="${esc(x.id)}">↺ ${t.giftHistory||"Istoric"}</button></div></div><strong>${x.budget?formatMoney(x.budget):""}</strong></article>`).join(""):emptyBlock(t.emptyGifts,"",false);$$('[data-gift-status]').forEach(s=>s.onchange=()=>updateItem(s.dataset.giftStatus,{giftStatus:s.value}))}
function renderAll(){renderStats();renderList();renderYear();renderGifts();renderMoment()}
function bindItemActions(root){root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openPerson(items.find(x=>x.id===b.dataset.edit)));root.querySelectorAll('[data-msg]').forEach(b=>b.onclick=()=>openMessage(items.find(x=>x.id===b.dataset.msg)));root.querySelectorAll('[data-cal]').forEach(b=>b.onclick=()=>downloadCalendar(items.filter(x=>x.id===b.dataset.cal)));root.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(confirm(tr().deleteAsk)){items=items.filter(x=>x.id!==b.dataset.del);saveItems();renderAll();toast(tr().deleted)}})}
function openPerson(x=null){if(isPublicView||loadingAccount)return;const t=tr(),form=$("#birthdayForm");form.reset();relation=x?.relation||"family";pendingPhoto=x?.photo||"";$("#personId").value=x?.id||"";$("#personName").value=x?.name||"";$("#personDate").value=x?.date||"";$("#personPhone").value=x?.phone||"";$("#personInterests").value=x?.interests||"";$("#personGift").value=x?.gift||"";$("#personBudget").value=x?.budget||"";$("#personNote").value=x?.note||"";$("#personEventType").value=x?.eventType||"birthday";$("#personPersonality").value=x?.personality||"";$("#personStyle").value=x?.style||"";$("#personWishlist").value=x?.wishlist||"";$("#birthdayDialogTitle").textContent=x?t.editTitle:t.addTitle;updateZodiacField();renderRelations();renderPhoto();const dialog=$("#birthdayDialog");if(!dialog.open)dialog.showModal();form.scrollTop=0}
function renderPhoto(){$("#photoPreview").innerHTML=safePhoto(pendingPhoto)?`<img src="${esc(safePhoto(pendingPhoto))}" alt="">`:"＋"}
function processPhoto(file){return new Promise((resolve,reject)=>{if(!file||file.size>10*1024*1024||!/^image\/(?:jpeg|png|webp)$/.test(file.type))return reject(Error("Invalid image"));const reader=new FileReader();reader.onerror=reject;reader.onload=()=>{const img=new Image();img.onerror=reject;img.onload=()=>{const max=480,scale=Math.min(1,max/Math.max(img.width,img.height)),canvas=document.createElement("canvas");canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL("image/jpeg",.78))};img.src=reader.result};reader.readAsDataURL(file)})}
function openMessage(x){if(!x)return;messagePerson=x;messageTone="warm";$("#messageFor").textContent=x.name;$("#messageFor").dataset.personId=x.id;renderTones();$("#messageDialog").showModal()}
function renderTones(){const t=tr();$("#toneRow").innerHTML=Object.entries(t.tones).map(([k,v])=>`<button class="${messageTone===k?"active":""}" data-tone="${k}">${v}</button>`).join("");$("#greetingText").value=t.greetings[messageTone].replaceAll("{name}",messagePerson?.name||"");$$('[data-tone]').forEach(b=>b.onclick=()=>{messageTone=b.dataset.tone;renderTones()})}
function shareUrl(type){const text=encodeURIComponent($("#greetingText").value),phone=String(messagePerson?.phone||"").replace(/\D/g,"");if(type==="whatsapp"){if(!phone){toast(tr().noPhone);return}open(`https://wa.me/${phone}?text=${text}`,"_blank","noopener")}else open(`https://t.me/share/url?url=&text=${text}`,"_blank","noopener")}
function updateProfileUI(){const t=tr(),name=profile?.name||t.profileFallback;$("#profileName").textContent=name;$("#profileAvatar").textContent=name.slice(0,1).toUpperCase();$("#settingsProfileName").textContent=name;$("#ownerName").value=profile?.name||"";$("#ownerCurrency").value=profile?.currency||"MDL";$("#profileMode").value=profile?.mode||"private";updateModeHint();updateShareBox();updateAuthStatus()}
function updateModeHint(){$("#profileModeHint").textContent=$("#profileMode").value==="public"?tr().publicHint:tr().privateHint}
function updateShareBox(){const box=$("#shareBox");if(profile?.mode==="public"&&currentUser){$("#shareLinkInput").value=`${location.origin}${location.pathname}?share=${currentUser.uid}`;box.hidden=false}else box.hidden=true}
function updateAuthStatus(){const line=$("#authStatusLine"),signOut=$("#signOutButton");if(currentUser){line.textContent=`${tr().loggedInAs} ${currentUser.email}`;signOut.hidden=false}else{line.textContent=tr().notLoggedIn;signOut.hidden=true}}
function openProfile(){$("#settingsDialog").open&&$("#settingsDialog").close();updateProfileUI();$("#profileDialog").showModal()}
const momentPrefKey="birthday-reminder-export-v1";
function alertSettings(){return MomentReminders.settings($("#momentAlertTime").value,$$("[data-reminder-offset]:checked").map(el=>Number(el.dataset.reminderOffset)))}
function downloadMomentFile(name,body,type){const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);toast(tr().momentExportReady)}
function downloadCalendar(list){if(!list.length||isPublicView)return;const setting=alertSettings();if(!setting.offsets.length)return toast(tr().momentNoOffsets);downloadMomentFile(list.length===1?"birthday-event.ics":"birthdays.ics",MomentReminders.calendar(list,setting,prefs.lang),"text/calendar;charset=utf-8")}
function renderMoment(){
 const now=new Date(), t=tr(), locale=prefs.lang==="ru"?"ru-RU":"ro-RO";
 const records=items.filter(x=>MomentReminders.parseDate(x.date)).sort((a,b)=>birthdayInfo(a.date).days-birthdayInfo(b.date).days);
 const next=records[0], info=next&&birthdayInfo(next.date);
 $("#momentToday").textContent=new Intl.DateTimeFormat(locale,{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(now);
 $("#momentDays").textContent=info?String(info.days).padStart(2,"0"):"—";
 $("#momentDayLabel").textContent=info?.days===0?t.momentToday:t.momentDays;
 $("#momentName").textContent=next?.name||t.momentEmpty;
 $("#momentEventDate").textContent=next?eventLabel(next)+" · "+new Intl.DateTimeFormat(locale,{day:"numeric",month:"long"}).format(info.next):"";
 $("#momentCount").textContent=String(records.length).padStart(2,"0");$("#momentOpen").disabled=!next;
 $("#momentOpen").onclick=()=>next&&openCoverDetails(next);
 const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 $("#momentWeek").innerHTML=Array.from({length:7},(_,i)=>{const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i),has=records.some(x=>birthdayInfo(x.date).days===i);return '<div class="moment-weekday'+(i===0?' current':'')+'"><small>'+esc(new Intl.DateTimeFormat(locale,{weekday:"short"}).format(d))+'</small><b>'+d.getDate()+'</b><i class="'+(has?'marked':'')+'"></i></div>'}).join("");
 const agenda=$("#momentAgenda");agenda.replaceChildren();
 if(!records.length){const p=document.createElement("p");p.className="moment-agenda-empty";p.textContent=t.momentEmptyAgenda;agenda.append(p)}
 else for(const event of records.slice(0,3)){
  const i=birthdayInfo(event.date),row=document.createElement("button"); row.type="button";row.className="moment-agenda-row";
  const icon=document.createElement("span");icon.className="moment-initial";icon.textContent=event.name.slice(0,1).toUpperCase();
  const copy=document.createElement("span");copy.className="moment-row-copy";const b=document.createElement("b"),small=document.createElement("small");b.textContent=event.name;small.textContent=new Intl.DateTimeFormat(locale,{day:"numeric",month:"short"}).format(i.next)+" · "+eventLabel(event);copy.append(b,small);
  const badge=document.createElement("span");badge.className="moment-day-badge";badge.textContent=dayText(i.days);row.append(icon,copy,badge);row.onclick=()=>openCoverDetails(event);agenda.append(row)
 }
 const setting=alertSettings();$("#momentExportCount").textContent=t.momentCount.replace("{n}",records.length).replace("{a}",setting.offsets.length);
 $("#momentExportReminders").disabled=!records.length||!setting.offsets.length||isPublicView;$("#momentCalendarExport").disabled=!records.length||!setting.offsets.length||isPublicView;
}
const savedMomentPrefs=read(scoped(momentPrefKey),{});
const savedMomentSettings=MomentReminders.settings(savedMomentPrefs.time,savedMomentPrefs.offsets||[30,7,1,0]);
$("#momentAlertTime").value=savedMomentSettings.time;
$$("[data-reminder-offset]").forEach(el=>el.checked=savedMomentSettings.offsets.includes(Number(el.dataset.reminderOffset)));
function saveMomentSettings(){localStorage.setItem(scoped(momentPrefKey),JSON.stringify(alertSettings()));renderMoment()}
$("#momentAlertTime").addEventListener("change",saveMomentSettings);
$$("[data-reminder-offset]").forEach(el=>el.addEventListener("change",saveMomentSettings));
$("#momentYear").onclick=()=>$('.view-tabs [data-view="year"]').click();
$("#momentReminders").onclick=()=>$('.view-tabs [data-view="reminders"]').click();
$("#momentCalendarExport").onclick=()=>downloadCalendar(items);
$("#momentForegroundButton").onclick=()=>$("#enableNotifications").click();
$("#momentExportReminders").onclick=async()=>{if(isPublicView)return;const setting=alertSettings();if(!setting.offsets.length)return toast(tr().momentNoOffsets);const body=JSON.stringify(MomentReminders.reminderExport(items,setting),null,2),file=new File([body],"birthday-reminders.json",{type:"application/json"});if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:"Birthday Calendar"});toast(tr().momentExportReady);return}catch(error){if(error.name==="AbortError")return}}downloadMomentFile("birthday-reminders.json",body,"application/json")};
if(isPublicView){$('button[data-view="reminders"]').hidden=true;$("#remindersView").hidden=true;$(".moment-sync").hidden=true}
let lastMomentDay=new Date().toDateString();const checkMomentDate=()=>{const day=new Date().toDateString();if(day!==lastMomentDay){lastMomentDay=day;renderAll()}};setInterval(checkMomentDate,60000);window.addEventListener("focus",checkMomentDate);document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkMomentDate()});
function exportBackup(){const blob=new Blob([JSON.stringify({version:2,exportedAt:new Date().toISOString(),profile,prefs,items},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`birthday-calendar-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(tr().exported)}
async function importBackup(file){try{if(file.size>12*1024*1024)throw 0;const data=JSON.parse(await file.text());if(!data||!Array.isArray(data.items))throw 0;if(file.size>12*1024*1024||loadingAccount)throw 0;const normalized=normalizeItems(data.items);if(normalized.length!==data.items.length)throw 0;if(!confirm("Importul înlocuiește lista curentă. Continuăm?"))return;exportBackup();items=normalized;profile=normalizeProfile(data.profile)||profile;if(profile)profile.mode="private";prefs=normalizePrefs(data.prefs);saveItems();savePrefs();localStorage.setItem(scoped(PROFILE),JSON.stringify(profile));applyTheme();translate();toast(tr().imported)}catch{toast(tr().invalidBackup)}}
$$('[data-lang]').forEach(b=>b.onclick=()=>{prefs.lang=b.dataset.lang;savePrefs();translate();updateZodiacField()});const navigation=$(".view-tabs"),navigationButtons=$$(".view-tabs [data-view]");
navigationButtons.forEach(button=>button.addEventListener("click",()=>{
  const target=button.dataset.view;
  if(navigation.dataset.current===target)return;
  navigation.dataset.current=target;
  navigationButtons.forEach(tab=>{
    const active=tab===button;
    tab.classList.toggle("active",active);
    if(active)tab.setAttribute("aria-current","true");else tab.removeAttribute("aria-current");
  });
  $$(".view-panel").forEach(panel=>panel.classList.toggle("active",panel.id===target+"View"));
}));
$("#openAdd").onclick=()=>openPerson();$("#openProfile").onclick=openProfile;$("#openSettings").onclick=()=>{$("#themeSelect").value=prefs.theme;updateProfileUI();$("#settingsDialog").showModal()};$("#editProfile").onclick=openProfile;$("#toggleFilters").onclick=e=>{const filters=$("#filterRow");filters.hidden=!filters.hidden;e.currentTarget.setAttribute("aria-expanded",String(!filters.hidden))};$("#searchInput").oninput=renderList;$("#addAllCalendar").onclick=()=>downloadCalendar(items);
$("#personPhoto").onchange=async e=>{if(!e.target.files[0])return;try{pendingPhoto=await processPhoto(e.target.files[0]);renderPhoto()}catch{toast(tr().photoError)}};
$("#personDate").oninput=updateZodiacField;
$("#personEventType").addEventListener("change",updateZodiacField);
$("#cancelBirthday").onclick=()=>$("#birthdayDialog").close();
$("#birthdayForm").onsubmit=e=>{e.preventDefault();if(isPublicView||loadingAccount)return;const id=$("#personId").value,previous=items.find(x=>x.id===id),record=normalizeItem({...previous,id:id||crypto.randomUUID(),name:$("#personName").value.trim(),date:$("#personDate").value,eventType:$("#personEventType").value,relation,phone:$("#personPhone").value.trim(),interests:$("#personInterests").value.trim(),personality:$("#personPersonality").value.trim(),style:$("#personStyle").value.trim(),wishlist:$("#personWishlist").value.trim(),gift:$("#personGift").value.trim(),budget:Number($("#personBudget").value)||0,note:$("#personNote").value.trim(),photo:pendingPhoto});if(!record||!record.name||!record.date)return;id?items=items.map(x=>x.id===id?record:x):items.push(record);saveItems();$("#birthdayDialog").close();renderAll();toast(tr().saved)};
$("#copyGreeting").onclick=async()=>{await navigator.clipboard.writeText($("#greetingText").value);toast(tr().copied)};$("#shareWhatsapp").onclick=()=>shareUrl("whatsapp");$("#shareTelegram").onclick=()=>shareUrl("telegram");$("#nativeShare").onclick=()=>navigator.share?.({text:$("#greetingText").value}).catch(()=>{});
$("#profileMode").onchange=updateModeHint;$("#profileForm").onsubmit=async e=>{e.preventDefault();if(isPublicView||loadingAccount)return;const mode=$("#profileMode").value;if(mode==="public"&&!currentUser){toast(tr().needAccountForPublic);openAuth("login");return}profile={name:$("#ownerName").value.trim(),currency:$("#ownerCurrency").value,mode};localStorage.setItem(scoped(PROFILE),JSON.stringify(profile));if(currentUser){clearTimeout(cloudTimer);try{await writeCurrentCloud(currentUser.uid)}catch{toast(prefs.lang==="ru"?"Не удалось изменить доступ":"Accesul public nu a putut fi actualizat");return;}}$("#profileDialog").close();translate();toast(tr().saved)};
$("#signOutButton").onclick=async()=>{clearTimeout(cloudTimer);if(currentUser&&!loadingAccount){try{await writeCurrentCloud(currentUser.uid)}catch{if(!confirm("Sincronizarea nu a reușit. Copia locală rămâne separată; ieși din cont?"))return;}}localStorage.setItem(GUEST,"1");await AppAuth.signOutUser();toast(tr().signedOut)};
$("#copyShareLink").onclick=async()=>{await navigator.clipboard.writeText($("#shareLinkInput").value);toast(tr().linkCopied)};
function openAuth(mode="login"){authMode=mode;renderAuthTabs();$("#authError").hidden=true;if(!$("#authDialog").open)$("#authDialog").showModal()}
function renderAuthTabs(){$$('[data-authtab]').forEach(b=>b.classList.toggle("active",b.dataset.authtab===authMode));$("#authConfirmRow").hidden=authMode!=="signup";$("#authSubmit").textContent=authMode==="signup"?tr().signupAction:tr().loginAction;$("#authPassword").autocomplete=authMode==="signup"?"new-password":"current-password"}
function authErrorMessage(code){return tr().authErrors[code]||tr().authErrors.default}
$$('[data-authtab]').forEach(b=>b.onclick=()=>{authMode=b.dataset.authtab;renderAuthTabs()});
$("#authForm").onsubmit=async e=>{e.preventDefault();const email=$("#authEmail").value.trim(),pass=$("#authPassword").value,confirm=$("#authPasswordConfirm").value;$("#authError").hidden=true;if(authMode==="signup"&&pass!==confirm){$("#authError").textContent=tr().passwordMismatch;$("#authError").hidden=false;return}try{if(authMode==="signup")await AppAuth.signUp(email,pass);else await AppAuth.signIn(email,pass)}catch(err){$("#authError").textContent=authErrorMessage(err.code);$("#authError").hidden=false}};
$("#forgotPassword").onclick=async()=>{const email=$("#authEmail").value.trim();if(!email){$("#authError").textContent=tr().enterEmailFirst;$("#authError").hidden=false;return}try{await AppAuth.resetPassword(email);toast(tr().resetSent)}catch(err){$("#authError").textContent=authErrorMessage(err.code);$("#authError").hidden=false}};
function leaveAuthAsGuest(){localStorage.setItem(GUEST,"1");if($("#authDialog").open)$("#authDialog").close();if(!profile)setTimeout(()=>$("#profileDialog").showModal(),200)}
$("#continueGuest").onclick=leaveAuthAsGuest;$("#authClose").onclick=leaveAuthAsGuest;$("#authDialog").addEventListener("cancel",()=>localStorage.setItem(GUEST,"1"));
$("#openAuth")?.addEventListener("click",()=>openAuth("login"));
$("#themeSelect").onchange=e=>{prefs.theme=e.target.value;savePrefs();applyTheme()};$("#exportData").onclick=exportBackup;$("#importData").onchange=e=>!isPublicView&&e.target.files[0]&&importBackup(e.target.files[0]);matchMedia("(prefers-color-scheme: light)").addEventListener?.("change",()=>prefs.theme==="auto"&&applyTheme());
async function syncFromCloud(uid,version){
 try{const cloud=await AppCloud.loadUserData(uid);if(currentUser?.uid!==uid||version!==authVersion)return;
 if(cloud){items=normalizeItems(cloud.items);profile=normalizeProfile(cloud.profile);prefs=normalizePrefs(cloud.prefs);localStorage.setItem(scoped(STORE),JSON.stringify(items));savePrefs();localStorage.setItem(scoped(PROFILE),JSON.stringify(profile));}
 else{offerLegacyImport();}
 loadingAccount=false;
 if(cloud)await AppCloud.setPublicShare(uid,publicPayload());else if(items.length||profile)await writeCurrentCloud(uid);
 }catch{if(currentUser?.uid!==uid||version!==authVersion)return;loadingAccount=false;toast(prefs.lang==="ru"?"Нет связи с облаком":"Cloud indisponibil; copia locală rămâne păstrată");}
 if(currentUser?.uid!==uid||version!==authVersion)return;
 applyTheme();translate();window.dispatchEvent(new CustomEvent("birthday-data-changed"));if(!profile)setTimeout(()=>{if(authVersion===version&&!profile)$("#profileDialog").showModal()},300);else if(queryParams.get("action")==="add")setTimeout(()=>{if(authVersion===version)openPerson()},150);
}
function handleAuthChange(user){
 if(isPublicView)return;clearTimeout(cloudTimer);authVersion++;const version=authVersion;currentUser=user;loadingAccount=true;
 loadScope(user?"user:"+user.uid:"guest");updateProfileUI();applyTheme();translate();
 if(user){if($("#authDialog").open)$("#authDialog").close();localStorage.removeItem(GUEST);syncFromCloud(user.uid,version);}
 else{loadingAccount=false;if(!wishlistParam){offerLegacyImport();applyTheme();translate();const guest=localStorage.getItem(GUEST);if(!guest&&!profile)openAuth("login");else if(!profile)setTimeout(()=>{if(authVersion===version&&!profile)$("#profileDialog").showModal()},350);}window.dispatchEvent(new CustomEvent("birthday-data-changed"));}
}
async function initPublicView(){items=[];profile=null;document.body.classList.add("public-view");$("#openProfile").disabled=true;applyTheme();const data=await AppCloud.loadPublicShare(shareParam).catch(()=>null);const banner=$("#publicBanner");if(!data){banner.hidden=false;translate();banner.textContent=tr().publicUnavailable;return}items=Array.isArray(data.items)?normalizeItems(data.items):[];profile={name:data.name,currency:data.currency,mode:"public"};translate();window.dispatchEvent(new CustomEvent("birthday-data-changed"));banner.hidden=false;banner.textContent=`${tr().publicBannerViewing} ${data.name}`}
function updateItem(id,patch){if(isPublicView||loadingAccount)return;items=items.map(x=>x.id===id?normalizeItem({...x,...patch}):x);saveItems();renderAll();window.dispatchEvent(new CustomEvent("birthday-data-changed"))}
function addItems(records){if(isPublicView||loadingAccount)return;const known=new Set(items.map(x=>`${x.name.toLowerCase()}|${x.date}`));normalizeItems(records).forEach(x=>{if(x.name&&x.date&&!known.has(`${x.name.toLowerCase()}|${x.date}`)){items.push(x);known.add(`${x.name.toLowerCase()}|${x.date}`)}});saveItems();renderAll();window.dispatchEvent(new CustomEvent("birthday-data-changed"))}
window.BirthdayApp={getState:()=>({items:structuredClone(items),profile:profile?structuredClone(profile):null,lang:prefs.lang,user:currentUser?{uid:currentUser.uid,email:currentUser.email}:null}),getItem:id=>items.find(x=>x.id===id),updateItem,addItems,preparePhoto:processPhoto,setPendingPhoto:value=>{pendingPhoto=safePhoto(value);renderPhoto()},notify:toast,openAuth:()=>openAuth("login"),openPerson};
if(isPublicView){if(/^[A-Za-z0-9_-]{1,128}$/.test(shareParam))initPublicView();else{document.body.classList.add("public-view");translate();$("#publicBanner").hidden=false;$("#publicBanner").textContent=tr().publicUnavailable;}}else{applyTheme();translate();AppAuth.onChange(handleAuthChange);if(profile&&new URLSearchParams(location.search).get("action")==="add")setTimeout(()=>openPerson(),150)}
})();
