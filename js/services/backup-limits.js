// Shared experimental snapshot limits. These are not device quota guarantees.
export const LIMITS=Object.freeze({archiveBytes:32*1024*1024,binaryBytes:12*1024*1024,totalBinaryBytes:20*1024*1024,records:100000,nodes:500000,depth:48,arrayLength:100000});
export const jsonBytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
export function createBudget(){
 let bytes=0,binary=0,records=0,nodes=0;
 const check=(ok,code)=>{if(!ok)throw Error(code)};
 return {
  charge(n){bytes+=n;check(bytes<=LIMITS.archiveBytes,'ARCHIVE_SIZE')},
  binary(n){check(n<=LIMITS.binaryBytes,'BINARY_SIZE');binary+=n;check(binary<=LIMITS.totalBinaryBytes,'BINARY_SIZE');this.charge(4*Math.ceil(n/3))},
  record(){check(++records<=LIMITS.records,'RECORD_LIMIT')},
  node(depth){check(++nodes<=LIMITS.nodes&&depth<=LIMITS.depth,'VALUE_LIMIT')},
  array(n){check(n<=LIMITS.arrayLength,'ARRAY_LIMIT')}
 };
}
