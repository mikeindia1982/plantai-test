export function isAppointmentClosed(visit={}){
  return visit.status==="done"||visit.status==="cancelled"||visit.modeStatus==="completed";
}

function dateValue(value){
  if(typeof value!=="string"||!value.trim())return null;
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date:null;
}

export function appointmentInterval(visit={}){
  const start=dateValue(visit.start),end=dateValue(visit.end);
  return start&&end&&end>start?{start,end}:null;
}

export const appointmentDurations=Object.freeze(Array.from({length:48},(_,i)=>(i+1)*15));

function localDateTime(date){
  const pad=value=>String(value).padStart(2,"0");
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function appointmentFormTime(visit={}){
  const start=dateValue(visit.start),interval=appointmentInterval(visit);
  const [date="",time=""]=start?localDateTime(start).split("T"):[];
  return {date,time,duration:interval?(interval.end-interval.start)/60000:60};
}

export function appointmentSchedule(date,time,duration,existing=null){
  duration=Number(duration);
  const previous=existing&&appointmentFormTime(existing);
  if(previous&&date===previous.date&&time===previous.time&&duration===previous.duration&&appointmentInterval(existing)){
    return {start:existing.start,end:existing.end};
  }
  if(!appointmentDurations.includes(duration)&&!(previous&&duration===previous.duration&&Number.isInteger(duration)&&duration>0))return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return null;
  const start=`${date}T${time}`,from=dateValue(start);
  if(!from||localDateTime(from)!==start)return null;
  const to=new Date(from.getTime()+duration*60000),end=localDateTime(to);
  // Local storage cannot distinguish the repeated hour at the end of DST.
  if(dateValue(end)?.getTime()!==to.getTime())return null;
  return {start,end};
}

export function appointmentConflicts(plants,plantId,visit){
  const interval=appointmentInterval(visit);
  if(!interval||isAppointmentClosed(visit))return [];
  return plants.flatMap(plant=>(plant.visits||[]).flatMap(other=>{
    if((plant.id===plantId&&other.id===visit.id)||isAppointmentClosed(other))return [];
    const occupied=appointmentInterval(other);
    return occupied&&occupied.start<interval.end&&occupied.end>interval.start?[{plantId:plant.id,plantName:plant.master?.name||"Anlage",title:other.title||"Termin",start:other.start,end:other.end}]:[];
  })).sort((a,b)=>a.start.localeCompare(b.start));
}

// Provider-neutral export data. Private notes need explicit opt-in.
export function calendarEvent(plant,visit,{includeDetails=false}={}){
  const interval=appointmentInterval(visit);
  if(!interval||!visit.id)return null;
  const address=plant.address||{};
  return {
    id:String(visit.id),
    title:String(visit.title||`Besuch ${plant.master?.name||"Kläranlage"}`),
    start:interval.start.toISOString(),
    end:interval.end.toISOString(),
    location:[address.street,address.postalCode,address.city,address.country].filter(Boolean).join(", "),
    description:includeDetails?[visit.purpose,visit.contact?`Ansprechpartner: ${visit.contact}`:"",visit.notes].filter(Boolean).join("\n\n"):"",
    cancelled:visit.status==="cancelled"
  };
}

function escapeIcs(value){
  return String(value??"").replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
}
function utcStamp(value){
  return new Date(value).toISOString().replace(/[-:]|\.\d{3}/g,"");
}
function foldLine(line){
  const encoder=new TextEncoder();
  const segments=[];
  let segment="",bytes=0;
  for(const char of line){
    const size=encoder.encode(char).length;
    if(bytes+size>75){segments.push(segment);segment=" ";bytes=1;}
    segment+=char;bytes+=size;
  }
  segments.push(segment);
  return segments.join("\r\n");
}

export function calendarIcs(event,{now=new Date()}={}){
  if(!event)return null;
  const lines=[
    "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//PlantAI//DE","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT",
    `UID:${escapeIcs(event.id)}@abwasser-rechner`,`DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(event.start)}`,`DTEND:${utcStamp(event.end)}`,
    `SUMMARY:${escapeIcs(event.title)}`,`LOCATION:${escapeIcs(event.location)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
    ...(event.cancelled?["STATUS:CANCELLED"]:[]),"END:VEVENT","END:VCALENDAR"
  ];
  return lines.map(foldLine).join("\r\n")+"\r\n";
}

export function outlookComposeUrl(event){
  if(!event||event.cancelled)return "";
  const params=new URLSearchParams({path:"/calendar/action/compose",rru:"addevent",subject:event.title,
    startdt:event.start,enddt:event.end,location:event.location,body:event.description});
  return `https://outlook.office.com/calendar/0/deeplink/compose?${params}`;
}
