// PlantAI People, Academy & Assets – Konzept 1.0, pp. 11–12.
// IDs, original task wording and owners are retained. Type / approval flags are demo proposals.
const task=(id,title,owner,type='training',approval=true)=>Object.freeze({id,title,owner,type,approval});
const phase=(id,title,period,due,tasks)=>Object.freeze({id,title,period,due,tasks:Object.freeze(tasks)});
export const TEMPLATE_VERSION='vta-field-sales-1.0-demo';
export const PHASES=Object.freeze([
  phase('preboarding','Preboarding','Vor dem Start',-1,[
    task(4,'Übergabe von Laptop, Smartphone und Arbeitsmitteln','IT','handover'),
    task(5,'Einrichtung aller erforderlichen Softwarezugänge','IT','handover'),
    task(6,'Übergabe und Einweisung in das Dienstfahrzeug','Fuhrpark','handover')
  ]),
  phase('arrival','Ankommen','Woche 1',7,[
    task(1,'Begrüßung und Vorstellung des Unternehmens VTA','Führungskraft'),
    task(2,'Kennenlernen der Unternehmensstruktur und Ansprechpartner','Führungskraft'),
    task(3,'Einführung in Unternehmensphilosophie und Vertriebsstrategie','Vertriebsleitung'),
    task(7,'Einweisung in Reisekosten- und Spesenabrechnung','Verwaltung'),
    task(8,'Unterweisung in Arbeitssicherheit und Datenschutz','Zuständige Fachstelle','instruction'),
    task(9,'Einführung in das CRM-System und die Kundendokumentation','Vertrieb'),
    task(10,'Vorstellung des Vertriebsgebietes und der Gebietsstruktur','Vertriebsleitung'),
    task(11,'Übergabe bestehender Kunden und Ansprechpartner','Vertriebsleitung','handover')
  ]),
  phase('knowledge','Fachwissen','Woche 2–4',28,[
    task(12,'Einführung in die VTA-Produktgruppen','Produktschulung'),
    task(13,'Schulung zu Fällmitteln und Phosphorelimination','Fachabteilung'),
    task(14,'Schulung zu Flockungshilfsmitteln und Schlammentwässerung','Fachabteilung'),
    task(15,'Schulung zur Geruchs- und Schwefelwasserstoffproblematik','Fachabteilung'),
    task(16,'Grundlagen kommunaler und industrieller Abwasserreinigung','Fachabteilung'),
    task(17,'Einführung in wichtige Kläranlagenkennzahlen','Fachabteilung'),
    task(18,'Berechnung von Produktverbrauch und Dosiermengen','Fachabteilung','practice'),
    task(19,'Einführung in Wirtschaftlichkeits- und Kostenvergleiche','Vertrieb','practice'),
    task(20,'Einführung in Probenahme, Laboranalysen und Versuchsdurchführung','Labor'),
    task(21,'Kennenlernen der internen Laborabläufe','Labor'),
    task(22,'Einweisung in Dosieranlagen und Dosiertechnik','Technik'),
    task(23,'Einführung in Angebots- und Bestellprozesse','Innendienst'),
    task(24,'Kennenlernen von Logistik, Lieferprozessen und Reklamationsbearbeitung','Innendienst')
  ]),
  phase('practice','Praxis','Woche 5–8',56,[
    task(25,'Begleitete Kundenbesuche mit erfahrenen Außendienstmitarbeitern','Mentor','practice'),
    task(26,'Durchführung erster eigener Kundengespräche','Mitarbeiter','practice'),
    task(27,'Durchführung einer technischen Bestandsaufnahme auf einer Kläranlage','Mitarbeiter','practice'),
    task(28,'Eigenständige Erstellung eines Besuchsberichts','Mitarbeiter','practice'),
    task(29,'Durchführung einer ersten Produktpräsentation','Mitarbeiter','practice'),
    task(30,'Erstellung einer ersten Kundenanalyse mit Optimierungsvorschlag','Mitarbeiter','practice')
  ]),
  phase('independent','Eigenständig','Woche 9–12',84,[
    task(31,'Erarbeitung einer individuellen Gebiets- und Kundenstrategie','Mitarbeiter','practice'),
    task(32,'Abschlussgespräch und Bewertung des Einarbeitungsstandes','Vertriebsleitung','review')
  ])
]);
export const TASKS=Object.freeze(PHASES.flatMap(p=>p.tasks));
export const STATUS_LABELS=Object.freeze({open:'Offen',submitted:'Freigabe ausstehend',confirmed:'Bestätigt',returned:'Rückfrage',blocked:'Blockiert'});
export function progress(states={},tasks=TASKS){
  const confirmed=tasks.filter(t=>states[t.id]==='confirmed').length;
  return {confirmed,total:tasks.length,percent:tasks.length?Math.round(100*confirmed/tasks.length):0,pending:tasks.filter(t=>states[t.id]==='submitted').length,open:tasks.filter(t=>!states[t.id]||['open','returned','blocked'].includes(states[t.id])).length};
}
export function transition(states,id,action,role){
  const task=TASKS.find(t=>t.id===id);if(!task)return states;
  const previous=states[id]||'open';
  let next;
  if(role==='employee'&&['open','returned'].includes(previous)&&action==='submit')next='submitted';
  if(role==='employee'&&['open','returned'].includes(previous)&&action==='block')next='blocked';
  if(role==='employee'&&previous==='blocked'&&action==='reopen')next='open';
  if(role==='reviewer'&&previous==='submitted'&&action==='confirm')next='confirmed';
  if(role==='reviewer'&&previous==='submitted'&&action==='return')next='returned';
  return next?{...states,[id]:next}:states;
}
export function dueDate(start,offset){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start))return '';
  const date=new Date(start+'T12:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==start)return '';
  date.setUTCDate(date.getUTCDate()+offset);
  return date.toISOString().slice(0,10);
}
