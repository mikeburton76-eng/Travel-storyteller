'use strict';

// Local geosearch also covers sites whose local and English names are unrelated.
// Named-place searches use languages recorded for the place, then its country.
const countryTerms={
 Q155:'(quilombo OR engenho OR sambaqui OR "historic railway")',
 Q414:'(estancia OR reducción OR pucará OR ferrocarril)',
 Q114:'(Swahili OR kaya OR "rock art" OR "railway museum")',
 Q45:'(levada OR castro OR aqueduto OR moinho)',
 Q30:'(earthworks OR petroglyphs OR "historic district" OR "rail trail")',
 Q334:'(shophouse OR kampong OR reservoir OR boardwalk)',
 Q17:'(kofun OR jōmon OR shukuba OR "pilgrimage route")',
 Q142:'(oppidum OR bastide OR lavoir OR aqueduct)',
 Q96:'(cenote OR chinampa OR Maya OR Mexica)',
 Q419:'(Inca OR huaca OR andenes OR "Qhapaq Ñan")',
 Q668:'(stepwell OR baoli OR stupa OR "hill fort")',
 Q258:'(kraal OR "rock art" OR "penguin colony" OR "heritage railway")',
 Q664:'(pā OR marae OR "gold workings" OR "rail trail")',
 Q16:'(portage OR "trading post" OR "grain elevator" OR "historic site")',
 Q408:'(songline OR goldfield OR "rock art" OR "heritage railway")'
};
function claims(entity,property){
 return (entity?.claims?.[property]||[]).filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value).filter(Boolean);
}
async function regionalDiscovery(location,radius,fetchImpl){
 if(!/^Q\d+$/.test(location.wikidata||''))return {titles:[],terms:[]};
 const signal=AbortSignal.timeout(8000);
 async function query(host,params){
  const url=new URL('https://'+host+'/w/api.php');
  url.search=new URLSearchParams({...params,format:'json'}).toString();
  const response=await fetchImpl(url,{signal,headers:{'User-Agent':'TravelStoryteller/1.0 (https://github.com/mikeburton76-eng/Travel-storyteller)'}});
  if(!response.ok)throw Error('Regional source unavailable');
  return response.json();
 }
 async function entities(ids){
  if(!ids.length)return {};
  const d=await query('www.wikidata.org',{action:'wbgetentities',ids:ids.join('|'),props:'claims'});
  return d.entities||{};
 }
 const place=(await entities([location.wikidata]))[location.wikidata];
 const countries=claims(place,'P17').map(v=>v.id).filter(Boolean).slice(0,2);
 const terms=countries.map(id=>countryTerms[id]).filter(Boolean);
 const local=claims(place,'P37');
 try{
  // Skip two metadata calls when the country language is unambiguous here.
  // Explicit place languages always take priority.
  const countryEditions={Q17:'ja',Q142:'fr'};
  const preset=!local.length&&countries.length===1?countryEditions[countries[0]]:null;
  const nations=local.length||preset?{}:await entities(countries);
  const languages=local.length?local:Object.values(nations).flatMap(e=>claims(e,'P37'));
  const ids=[...new Set(languages.map(v=>v.id).filter(Boolean))].slice(0,12);
  const langEntities=await entities(ids);
  const codes=preset?[preset]:[...new Set(Object.values(langEntities).flatMap(e=>claims(e,'P424').concat(claims(e,'P218'))))].filter(c=>typeof c==='string'&&c!=='en'&&/^[a-z]{2,3}(?:-[a-z]+)?$/.test(c)).slice(0,2);
  const results=await Promise.allSettled(codes.map(code=>query(code+'.wikipedia.org',{action:'query',generator:'geosearch',ggscoord:location.lat+'|'+location.lon,ggsradius:Math.min(10000,radius*1000),ggslimit:35,prop:'langlinks',lllang:'en',lllimit:'max'})));
  const titles=results.filter(r=>r.status==='fulfilled').flatMap(r=>Object.values(r.value.query?.pages||{}).flatMap(p=>(p.langlinks||[]).map(l=>l['*'])));
  return {terms,titles:[...new Set(titles.filter(Boolean))].slice(0,40)};
 }catch{return {terms,titles:[]};}
}
module.exports={regionalDiscovery};
