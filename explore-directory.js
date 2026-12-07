'use strict';
const {distanceKm,allowed}=require('./explore-policy');
const {catalogue}=require('./explore-walks');
const walks=catalogue
 .map(r=>({name:r.name,coord:r.coord,description:r.text,url:r.source.url,credit:r.source.title}));
// These park map pins identify points on named trails and are used only for Explore.
const nps=require('./walks-nps-directory.json');
for(const [name,lat,lon,code] of nps.routes){
 walks.push({name,coord:{lat,lon},description:'A named hiking trail in '+nps.parks[code]+'. The pin marks a point on the trail. Check the park map and current conditions when planning your walk.',
  credit:'US National Park Service',url:'https://www.nps.gov/'+code+'/planyourvisit/maps.htm'});
}
for(const [name,localName,lat,lon,post] of require('./walks-hong-kong.json')){
 walks.push({name,coord:{lat,lon},description:localName+' · The country parks department maps distance post '+post+' on this trail. Choose a section on the hiking map.',
  credit:'Hong Kong Agriculture, Fisheries and Conservation Department',url:'https://hiking.gov.hk/'});
}
for(const [name,lat,lon,park,id] of require('./walks-brisbane.json')){
 walks.push({name,coord:{lat,lon},description:'A named walking track in '+park+'. The pin marks a point on the track.',
  credit:'Brisbane City Council · CC BY 4.0',url:'https://data.brisbane.qld.gov.au/explore/dataset/tracks-and-trails/table/?refine=objectid%3A'+id});
}
const families=require('./family-venues.json').map(v=>({name:v.name,coord:{lat:v.lat,lon:v.lon},description:v.description||v.playNote||Object.keys(v.activities).join(' · '),url:Object.values(v.activities)[0]}));
function nearest(location,category){
 const venues=category==='walks'?walks:families;
 const ranked=venues.map(v=>({...v,km:distanceKm(location,v.coord)}))
  .filter(v=>v.km<=48.28032&&(category!=='walks'||allowed(v.name))).sort((a,b)=>a.km-b.km);
 const names=new Set();
 return ranked.filter(v=>{const key=v.name.trim().toLowerCase();if(names.has(key))return false;names.add(key);return true}).slice(0,category==='walks'?32:8);
}
module.exports={nearest,walks,families};

// Waymarked Trails accepts a Web Mercator search rectangle. Results identify
// routes crossing the area and do not establish a trailhead or route length.
const mappedCache=new Map();
const networkOrder={LOC:0,REG:1,NAT:2,INT:3};
function mappedCards(records,area){
 const candidates=records.filter(r=>r.type==='relation'&&Number.isSafeInteger(r.id)&&r.name&&r.name!==r.ref&&allowed(r.name))
  .sort((a,b)=>(networkOrder[a.group]??4)-(networkOrder[b.group]??4));
 // Show one stage per named trail first, while retaining the other stages under More walks.
 const first=[],other=[],families=new Set();
 for(const r of candidates){
  const family=r.ref&&/section|stage|étape|etappe|第.{1,5}段/i.test(r.name)?r.ref:r.name;
  (families.has(family)?other:first).push(r);
  families.add(family);
 }
 return [...first,...other].map(r=>({name:r.name,description:'A named walking route mapped '+area+'. Open the walking map to choose a section and starting point.',
  credit:'Waymarked Trails · © OpenStreetMap contributors (ODbL)',url:'https://hiking.waymarkedtrails.org/#route?id='+r.id}));
}
function localMapEdition(location){
 const edition=require('./walks-world-areas.json').areas.map(a=>({a,km:distanceKm(location,{lat:a[1],lon:a[2]})}))
  .filter(entry=>entry.km<=2).sort((a,b)=>a.km-b.km)[0]?.a;
 if(!edition)return [];
 return mappedCards(edition[3].map(([id,name,group,ref])=>({id,name,group,ref,type:'relation'})),'around '+edition[0]);
}
async function mappedRoutes(location,radiusKm){
 if(Math.abs(location.lat)>85)return [];
 const key=[location.lat.toFixed(2),location.lon.toFixed(2),radiusKm].join(',');
 const cached=mappedCache.get(key);
 if(cached&&cached.until>Date.now())return cached.rows;
 const radians=Math.PI/180, R=6378137;
 const x=location.lon*radians*R,y=R*Math.log(Math.tan(Math.PI/4+location.lat*radians/2));
 const span=radiusKm*1000/Math.cos(location.lat*radians);
 const bbox=[x-span,y-span,x+span,y+span].map(Math.round).join(',');
 const response=await fetch('https://hiking.waymarkedtrails.org/api/v1/list/by_area?bbox='+bbox+'&limit=100',{signal:AbortSignal.timeout(9000)});
 if(!response.ok)throw Error('Trail service unavailable');
 const {results}=await response.json();
 const rows=mappedCards(results,'in the '+radiusKm+' km search area');
 if(mappedCache.size>=256)mappedCache.delete(mappedCache.keys().next().value);
 mappedCache.set(key,{rows,until:Date.now()+86400000});return rows;
}
async function suggestions(location,category){
 const stored=nearest(location,category);
 if(category!=='walks')return stored;
 const close=stored.filter(v=>v.km<=12);
 if(close.length>=12)return stored;
 const edition=localMapEdition(location);
 let mapped=[];
 try{
  if(edition.length<8)mapped=await mappedRoutes(location,4);
  if(close.length+edition.length+mapped.length<4)mapped=mapped.concat(await mappedRoutes(location,12));
 }catch{/* Any successful nearby results and stored routes remain available. */}
 // Park guides sometimes publish a different title for the same mapped trail.
 const aliases=distanceKm(location,{lat:37.747,lon:-119.59})<30?{
  'lower yosemite fall trail':'lower yosemite fall loop',
  'upper yosemite fall trail':'yosemite falls trail',
  'mist trail':'mist trail to vernal and nevada falls'
 }:{};
 const combined=[...close,...mapped,...edition,...stored.filter(v=>v.km>12)];
 const names=new Set();
 return combined.filter(v=>{
  const key=v.name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const canonical=aliases[key]||key;
  if(!canonical||names.has(canonical))return false;
  names.add(canonical);return true;
 }).slice(0,32);
}
module.exports.suggestions=suggestions;
