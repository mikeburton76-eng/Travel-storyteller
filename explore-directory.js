'use strict';
const {distanceKm}=require('./explore-policy');
const {catalogue}=require('./explore-walks');
const walks=catalogue.filter(r=>r.coord.lat>=49.7&&r.coord.lat<=61.1&&r.coord.lon>=-11&&r.coord.lon<=2.1)
 .map(r=>({name:r.name,coord:r.coord,description:r.text,url:r.source.url,credit:r.source.title}));
const families=require('./family-venues.json').map(v=>({name:v.name,coord:{lat:v.lat,lon:v.lon},description:v.description||v.playNote||Object.keys(v.activities).join(' · '),url:Object.values(v.activities)[0]}));
function nearest(location,category){
 const venues=category==='walks'?walks:families;
 const ranked=venues.map(v=>({...v,km:distanceKm(location,v.coord)}))
  .filter(v=>category==='walks'||v.km<=48.28032).sort((a,b)=>a.km-b.km);
 const names=new Set();
 return ranked.filter(v=>{const key=v.name.trim().toLowerCase();if(names.has(key))return false;names.add(key);return true}).slice(0,8);
}
module.exports={nearest,walks,families};

// Waymarked Trails accepts a Web Mercator search rectangle. Results identify
// routes crossing the area and do not establish a trailhead or route length.
const mappedCache=new Map();
async function mappedRoutes(location){
 const key=[location.lat.toFixed(2),location.lon.toFixed(2)].join(',');
 const cached=mappedCache.get(key);
 if(cached&&cached.until>Date.now())return cached.rows;
 const radians=Math.PI/180, R=6378137;
 const x=location.lon*radians*R,y=R*Math.log(Math.tan(Math.PI/4+location.lat*radians/2));
 const span=4000/Math.cos(location.lat*radians);
 const bbox=[x-span,y-span,x+span,y+span].map(Math.round).join(',');
 const response=await fetch('https://hiking.waymarkedtrails.org/api/v1/list/by_area?bbox='+bbox+'&limit=100',{signal:AbortSignal.timeout(3500)});
 if(!response.ok)throw Error('Trail service unavailable');
 const {results}=await response.json();
 const order=['LOC','REG','NAT','INT'];
 const rows=results.filter(r=>r.type==='relation'&&Number.isSafeInteger(r.id)&&r.name&&require('./explore-policy').allowed(r.name))
  .sort((a,b)=>(order.includes(a.group)?order.indexOf(a.group):4)-(order.includes(b.group)?order.indexOf(b.group):4))
  .map(r=>({name:r.name,description:'A mapped walking route crosses the search area. Open the route map to choose a section and a starting point.',credit:'Waymarked Trails · © OpenStreetMap contributors (ODbL)',url:'https://hiking.waymarkedtrails.org/#route?id='+r.id}));
 if(mappedCache.size>=256)mappedCache.delete(mappedCache.keys().next().value);
 mappedCache.set(key,{rows,until:Date.now()+86400000});return rows;
}
async function suggestions(location,category){
 const stored=nearest(location,category);
 if(category!=='walks'||stored.filter(v=>v.km<=12).length>=4)return stored;
 let mapped=[];
 try{mapped=await mappedRoutes(location)}catch{/* Stored routes remain available offline. */}
 const combined=[...stored.filter(v=>v.km<=12),...mapped,...stored.filter(v=>v.km>12)];
 const names=new Set();
 return combined.filter(v=>{const key=v.name.trim().toLowerCase();if(names.has(key))return false;names.add(key);return true}).slice(0,8);
}
module.exports.suggestions=suggestions;
