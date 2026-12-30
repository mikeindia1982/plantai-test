// R28: explicit discard protection for commercial field editors.
const editors=new Map();
let installed=false,approved=false;
const selector="button,a,summary,[data-open-plant],[data-plant-row],[data-vta-bottom]";
const safeSelector="#sidebarToggle,#sidebarOpen,#sidebarClose,.sidebar-more > summary,[data-vta-bottom='more'],.vta-more-close,#vtaNavigationBack,#vtaNavigationForward,#commercialNotificationBell,[data-close-commercial],[data-close-commercial-start],[data-open-commercial],a[target='_blank'],a[href^='tel:'],a[href^='mailto:']";
function visible(root){return root.isConnected&&!root.closest('[hidden],.hidden');}
function current(scope){
  for(const [root] of editors)if(!root.isConnected)editors.delete(root);
  return [...editors.values()].filter(e=>visible(e.root)&&(!scope||scope.contains(e.root))&&e.isDirty());
}
export function hasFieldEdits(scope){return current(scope).length>0;}
export function registerFieldEditor(root,{isDirty,onDiscard,watch=true}={}){
  if(!root)return {clean(){},mark(){}};
  if(editors.has(root))return editors.get(root).handle;
  let dirty=false,navState=null;
  const entry={root,isDirty:()=>dirty||Boolean(isDirty?.()),nav:()=>navState,discard:()=>{
    dirty=false;navState=null;
    delete root.dataset.fieldDirty;
    if(onDiscard)onDiscard();
    else if(root.tagName==='FORM')root.reset();
  }};
  const handle={mark(){dirty=true;root.dataset.fieldDirty='true';if(navState===null)navState=history.state;},clean(){dirty=false;navState=null;delete root.dataset.fieldDirty;}};
  entry.handle=handle;editors.set(root,entry);
  if(watch){root.addEventListener('input',handle.mark);root.addEventListener('change',handle.mark);}
  return handle;
}
function confirmEntries(entries){
  if(!entries.length)return true;
  if(!approved&&!window.confirm('Ungespeicherte Eingaben verwerfen?'))return false;
  approved=true;queueMicrotask(()=>{approved=false;});
  for(const e of entries)e.discard();
  return true;
}
export function discardFieldEdits(scope){return confirmEntries(current(scope));}
export function installFieldGuard({activePlantId=()=>'',query=()=>''}={}){
  if(installed)return;installed=true;
  const outside=target=>current().filter(e=>!e.root.contains(target)&&!(target.matches('summary')&&target.parentElement?.contains(e.root)));
  const protect=(event,target)=>{
    if(!target||target.closest(safeSelector)||target.closest('#requestModalBackdrop'))return;
    if(!confirmEntries(outside(target))){event.preventDefault();event.stopImmediatePropagation();}
  };
  window.addEventListener('click',event=>protect(event,event.target.closest?.(selector)),true);
  window.addEventListener('keydown',event=>{
    if(event.key!=='Enter'&&event.key!==' ')return;
    const target=event.target.closest?.('[data-open-plant],[data-plant-row],[role="button"]');
    if(target)protect(event,target);
  },true);
  window.addEventListener('change',event=>{
    if(!['activePlantSelect','importPlantInput'].includes(event.target.id))return;
    if(!confirmEntries(current())){event.target.value=event.target.id==='activePlantSelect'?activePlantId():'';event.stopImmediatePropagation();}
  },true);
  window.addEventListener('input',event=>{
    if(event.target.id!=='searchInput')return;
    if(!confirmEntries(current())){event.target.value=query();event.stopImmediatePropagation();}
  },true);
  window.addEventListener('beforeunload',event=>{
    if(hasFieldEdits()){event.preventDefault();event.returnValue='';}
  });
  window.addEventListener('popstate',event=>{
    const dirty=current();
    if(!dirty.length)return;
    const previous=dirty.find(e=>e.nav()?.appNav)?.nav();
    if(confirmEntries(dirty))return;
    event.stopImmediatePropagation();
    if(previous)history.pushState(previous,'');
  },true);
}
