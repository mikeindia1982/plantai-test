const FLOW_NODE_TYPE_LABELS={water:"Wasser",sludge:"Schlamm",chemical:"Chemikalien",general:"Allgemein"};
const FLOW_FILTERS=["all","water","sludge","chemical"];
const PORT_DIRECTIONS=["in","out"];
function generateId(){return globalThis.crypto?.randomUUID?.()||`flow-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;}
function defaultPorts(type){return [{id:`${type}-in`,label:"Eingang",type,direction:"in"},{id:`${type}-out`,label:"Ausgang",type,direction:"out"}];}
export function defaultFlowSchema(){return {
  nodes:[
    {id:"inlet",label:"Zulaufbauwerk",type:"water",x:8,y:24,z:8,ports:defaultPorts("water")},
    {id:"screen",label:"Rechen",type:"water",x:24,y:24,z:4,ports:defaultPorts("water")},
    {id:"grit",label:"Sandfang",type:"water",x:40,y:24,z:4,ports:defaultPorts("water")},
    {id:"primary",label:"Vorklärbecken",type:"water",x:58,y:26,z:2,ports:defaultPorts("water")},
    {id:"aeration",label:"Belebungsbecken",type:"water",x:24,y:44,z:10,ports:defaultPorts("water")},
    {id:"clarifier",label:"Nachklärung",type:"water",x:54,y:44,z:6,ports:defaultPorts("water")},
    {id:"outlet",label:"Ablaufbauwerk",type:"water",x:84,y:44,z:2,ports:defaultPorts("water")},
    {id:"sludge",label:"Schlammpumpwerk",type:"sludge",x:10,y:72,z:6,ports:defaultPorts("sludge")},
    {id:"storage",label:"Schlamspeicher",type:"sludge",x:30,y:72,z:2,ports:defaultPorts("sludge")},
    {id:"dewatering",label:"Schlammentwässerung",type:"sludge",x:54,y:72,z:12,ports:defaultPorts("sludge")},
    {id:"polymer",label:"Polymerstation",type:"chemical",x:74,y:62,z:8,ports:defaultPorts("chemical")},
    {id:"container",label:"Container / Lager",type:"sludge",x:82,y:82,z:4,ports:defaultPorts("sludge")}
  ],
  connections:[
    {id:"conn-inlet-screen",sourceNodeId:"inlet",sourcePortId:"inlet-out",targetNodeId:"screen",targetPortId:"screen-in",type:"water"},
    {id:"conn-screen-grit",sourceNodeId:"screen",sourcePortId:"screen-out",targetNodeId:"grit",targetPortId:"grit-in",type:"water"},
    {id:"conn-grit-primary",sourceNodeId:"grit",sourcePortId:"grit-out",targetNodeId:"primary",targetPortId:"primary-in",type:"water"},
    {id:"conn-primary-aeration",sourceNodeId:"primary",sourcePortId:"primary-out",targetNodeId:"aeration",targetPortId:"aeration-in",type:"water"},
    {id:"conn-aeration-clarifier",sourceNodeId:"aeration",sourcePortId:"aeration-out",targetNodeId:"clarifier",targetPortId:"clarifier-in",type:"water"},
    {id:"conn-clarifier-outlet",sourceNodeId:"clarifier",sourcePortId:"clarifier-out",targetNodeId:"outlet",targetPortId:"outlet-in",type:"water"},
    {id:"conn-primary-sludge",sourceNodeId:"primary",sourcePortId:"primary-out",targetNodeId:"sludge",targetPortId:"sludge-in",type:"sludge"},
    {id:"conn-sludge-storage",sourceNodeId:"sludge",sourcePortId:"sludge-out",targetNodeId:"storage",targetPortId:"storage-in",type:"sludge"},
    {id:"conn-storage-dewatering",sourceNodeId:"storage",sourcePortId:"storage-out",targetNodeId:"dewatering",targetPortId:"dewatering-in",type:"sludge"},
    {id:"conn-polymer-dewatering",sourceNodeId:"polymer",sourcePortId:"polymer-out",targetNodeId:"dewatering",targetPortId:"dewatering-in",type:"chemical"},
    {id:"conn-dewatering-container",sourceNodeId:"dewatering",sourcePortId:"dewatering-out",targetNodeId:"container",targetPortId:"container-in",type:"sludge"}
  ],
  filters:{selectedType:"all"},
  ui:{showLabels:true,motionPaused:false,editMode:false,selectedNodeId:null}
};}

export function normalizeFlowSchema(value={}){
  const source=value&&typeof value==="object"?value:{};
  const nodes=Array.isArray(source.nodes)?source.nodes.map(node=>({
    id:node.id||generateId(),
    label:node.label||"Unbenannte Komponente",
    type:FLOW_NODE_TYPE_LABELS[node.type]?node.type:"general",
    x:Number(node.x)||0,
    y:Number(node.y)||0,
    z:Number(node.z)||0,
    ports:Array.isArray(node.ports)?node.ports.map(port=>({
      id:port.id||generateId(),
      label:port.label||"Anschluss",
      type:FLOW_NODE_TYPE_LABELS[port.type]?port.type:node.type||"general",
      direction:PORT_DIRECTIONS.includes(port.direction)?port.direction:"out"
    })):defaultPorts(node.type||"general")
  })):[
  ];
  const nodeIds=new Set(nodes.map(n=>n.id));
  const connections=Array.isArray(source.connections)?source.connections.map(conn=>({
    id:conn.id||generateId(),
    sourceNodeId:conn.sourceNodeId,
    sourcePortId:conn.sourcePortId,
    targetNodeId:conn.targetNodeId,
    targetPortId:conn.targetPortId,
    type:FLOW_NODE_TYPE_LABELS[conn.type]?conn.type:"water"
  })).filter(conn=>nodeIds.has(conn.sourceNodeId)&&nodeIds.has(conn.targetNodeId)):[
  ];
  return {
    nodes,
    connections,
    filters:{selectedType:FLOW_FILTERS.includes(source.filters?.selectedType)?source.filters.selectedType:"all"},
    ui:{
      showLabels:source.ui?.showLabels!==false,
      motionPaused:Boolean(source.ui?.motionPaused),
      editMode:Boolean(source.ui?.editMode),
      selectedNodeId:source.ui?.selectedNodeId||null
    }
  };
}
