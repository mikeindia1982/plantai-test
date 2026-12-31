export const GERMAN_STATES=[
  ["01","Schleswig-Holstein","SH"],["02","Hamburg","HH"],["03","Niedersachsen","NI"],["04","Bremen","HB"],
  ["05","Nordrhein-Westfalen","NW","NRW"],["06","Hessen","HE"],["07","Rheinland-Pfalz","RP"],["08","Baden-Württemberg","BW","BaWü","BaWue"],
  ["09","Bayern","BY"],["10","Saarland","SL"],["11","Berlin","BE"],["12","Brandenburg","BB"],
  ["13","Mecklenburg-Vorpommern","MV","M-V"],["14","Sachsen","SN"],["15","Sachsen-Anhalt","ST"],["16","Thüringen","TH"]
];

const normalized=value=>String(value??"").trim().toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").replace(/[^a-z0-9]/g,"");
const stateNames=new Map(GERMAN_STATES.flatMap(([code,name,short,...aliases])=>[code,String(Number(code)),name,short,"DE-"+short,...aliases].map(value=>[normalized(value),code])));
const germanCountries=new Set(["","deutschland","germany","de","deu"]);
export const REGION_FILTER_KEY="plantai-bundesland-filter-v1";

export function germanStateCode(value){
  return stateNames.get(normalized(value))||"unknown";
}

export function plantRegion(plant){
  const address=plant?.address||{};
  return germanCountries.has(normalized(address.country))?germanStateCode(address.state):"unknown";
}

export function validRegionFilter(value){
  return value==="all"||value==="unknown"||GERMAN_STATES.some(([code])=>code===value)?value:"all";
}

export function regionMatches(plant,filter){
  return filter==="all"||plantRegion(plant)===filter;
}

export function regionPlants(plants,filter){
  return plants.filter(plant=>regionMatches(plant,filter));
}

export function regionOptions(plants){
  const counts=new Map();
  for(const plant of plants){const code=plantRegion(plant);counts.set(code,(counts.get(code)||0)+1);}
  return [["all","Alle Bundesländer",plants.length],...GERMAN_STATES.map(([code,name])=>[code,name,counts.get(code)||0]),["unknown","Nicht zugeordnet / Ausland",counts.get("unknown")||0]];
}

// For an import preview only: simplified boundary data is not a cadastral source.
function ringContains(ring,x,y){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [xi,yi]=ring[i],[xj,yj]=ring[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
}

export function suggestedStateFromCoordinates(boundaries,latitude,longitude){
  if(latitude===null||longitude===null||String(latitude).trim()===""||String(longitude).trim()==="")return null;
  const lat=Number(latitude),lng=Number(longitude);
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return null;
  const matches=new Set();
  for(const feature of boundaries?.features||[]){
    const g=feature.geometry;
    const polygons=g?.type==="Polygon"?[g.coordinates]:g?.type==="MultiPolygon"?g.coordinates:[];
    if(polygons.some(([outer,...holes])=>outer&&ringContains(outer,lng,lat)&&!holes.some(h=>ringContains(h,lng,lat)))){
      const code=germanStateCode(feature.properties?.ags);
      if(code!=="unknown")matches.add(code);
    }
  }
  return matches.size===1?[...matches][0]:null;
}
