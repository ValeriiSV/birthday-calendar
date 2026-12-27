/* Private data export, calendar generation, and date math. No network or credentials. */
(function(global){
"use strict";
const pad=n=>String(n).padStart(2,"0");
const datePattern=/^(\d{4})-(\d{2})-(\d{2})$/;
function parseDate(value){const m=datePattern.exec(String(value));if(!m)return null;const y=+m[1],month=+m[2],d=+m[3],test=new Date(y,month-1,d,12);return y>=1900&&test.getFullYear()===y&&test.getMonth()===month-1&&test.getDate()===d?{y,m:month,d}:null}
function occ(value,now=new Date()){const p=parseDate(value);if(!p)return null;let y=now.getFullYear();const make=year=>new Date(year,p.m-1,Math.min(p.d,new Date(year,p.m,0).getDate()),12);let n=make(y);if(new Date(n.getFullYear(),n.getMonth(),n.getDate())<new Date(y,now.getMonth(),now.getDate()))n=make(++y);return n}
function days(value,now=new Date()){const n=occ(value,now);if(!n)return Infinity;return Math.round((Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000)}
function settings(time="09:00",offsets=[30,7,1,0]){return {time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)?time:"09:00",offsets:[...new Set(offsets.map(Number).filter(x=>[30,7,1,0].includes(x)))].sort((a,b)=>b-a)}}
function clean(list){return list.filter(x=>parseDate(x.date)&&String(x.name||"").trim()).map(x=>({id:String(x.id),name:String(x.name).trim(),date:x.date,eventType:["birthday","anniversary","nameDay","important"].includes(x.eventType)?x.eventType:"birthday"}))}
function optionalDate(date){return date.getFullYear()+pad(date.getMonth()+1)+pad(date.getDate())}
const esc=v=>String(v).replace(/\\/g,"\\\\").replace(/\r?\n|\r/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
function fold(line){const enc=new TextEncoder();let out="",current="";for(const c of line){if(enc.encode(current+c).length>75){out+=current+"\r\n";current=" "+c}else current+=c}return out+current}
function calendar(list,setting= settings(),lang="ro",now=new Date()){setting=settings(setting.time,setting.offsets);const labels=lang==="ru"?{birthday:"День рождения",anniversary:"Годовщина",nameDay:"Именины",important:"Важная дата"}:{birthday:"Zi de naștere",anniversary:"Aniversare",nameDay:"Onomastică",important:"Moment important"};const stamp=now.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");const events=clean(list).flatMap(x=>{const next=occ(x.date,now), p=parseDate(x.date),time=setting.time.replace(":","")+"00",start=optionalDate(next)+"T"+time;const title=labels[x.eventType]+" — "+x.name;let rule=p.m===2&&p.d===29?"RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1":"RRULE:FREQ=YEARLY";return ["BEGIN:VEVENT","UID:birthday-"+encodeURIComponent(x.id)+"@birthday-calendar","DTSTAMP:"+stamp,"DTSTART:"+start,"DURATION:PT15M",rule,"SUMMARY:"+esc(title),...setting.offsets.flatMap(d=>["BEGIN:VALARM","TRIGGER:"+(d===0?"PT0M":"-P"+d+"D"),"ACTION:DISPLAY","DESCRIPTION:"+esc(title),"END:VALARM"]),"END:VEVENT"]});return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Moment Studio//Birthday Calendar//RO-RU","CALSCALE:GREGORIAN","METHOD:PUBLISH",...events,"END:VCALENDAR",""].map(fold).join("\r\n")}
function reminderExport(list,setting= settings(),now=new Date()){return {schema:"birthday-reminders-v1",exportedAt:now.toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,settings:settings(setting.time,setting.offsets),items:clean(list)}}
const api={parseDate,occ,days,clean,settings,calendar,reminderExport};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else global.MomentReminders=api;
})(globalThis);
