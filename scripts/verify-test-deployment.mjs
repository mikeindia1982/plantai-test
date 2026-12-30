// R29: only the explicitly designated pilot host may use the test-only route.
export const PILOT_URL='https://mikeindia1982.github.io/plantai-test/';
function httpsUrl(value,label){
  let url;
  try{url=new URL(value);}catch{throw Error(label+' must be a valid HTTPS URL');}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)
    throw Error(label+' must be a plain HTTPS URL');
  return url;
}
const pathKey=url=>url.pathname.replace(/\/$/,'')||'/';
export function verifyTestDeployment({actualUrl,testOrigin='',productionOrigin='',isolationConfirmed=false,testOnlyConfirmed=false}={}){
  const actual=httpsUrl(actualUrl,'Configured Pages URL');
  const prod=productionOrigin?httpsUrl(productionOrigin,'Production origin'):null;
  if(testOnlyConfirmed===true){
    const expected=new URL(PILOT_URL);
    if(actual.origin!==expected.origin||pathKey(actual)!==pathKey(expected))
      throw Error('Test-only release is restricted to the designated PlantAI pilot URL');
    if(prod&&actual.origin===prod.origin)
      throw Error('A production origin is still configured on this host. Verify retirement and remove the obsolete production origin setting before using test-only mode.');
    if(testOrigin&&httpsUrl(testOrigin,'Test origin').origin!==actual.origin)
      throw Error('Configured test origin conflicts with the designated pilot URL');
    return 'test-only';
  }
  if(isolationConfirmed!==true)throw Error('Separate-origin isolation has not been explicitly confirmed');
  const test=httpsUrl(testOrigin,'Test origin');
  if(!prod||actual.origin!==test.origin||test.origin===prod.origin)
    throw Error('Separate HTTPS test origin not confirmed');
  return 'separate-origin';
}
