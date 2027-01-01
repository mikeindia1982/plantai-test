// R65: local workspace guard for telephone and mail-client handoffs.
// A missing mode is the legacy personal workspace. Unknown or unreadable
// workspace state, presentation workspaces and isolated storage tests deny.
export function outboundCommunicationAllowed(storage,{runtimeTest=false}={}){
  if(runtimeTest)return false;
  try{
    const local=storage??globalThis.localStorage;
    const mode=local.getItem("vta-workspace-mode-v01");
    const organization=local.getItem("vta-demo-organization-active-v01");
    return (mode===null||mode==="production")&&(organization===null||organization==="0");
  }catch{return false;}
}
