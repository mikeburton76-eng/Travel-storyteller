'use strict';
const P=require('./explore-policy');
// Reviewed route supplements for gaps in encyclopedia coverage. Expand by publisher,
// keep sources and starting points explicit, and never invent connecting routes.
const reviewed=[{
 name:'Tideswell Dale — picnic site and riverside walks',
 coord:{lat:53.264397,lon:-1.770880},walkOnly:true,theme:'nature',guideListed:true,
 text:'Walk beside the stream from Tideswell Dale car park, with a published 1 km upper loop option. The National Park also describes a 3.2 km route to Miller’s Dale. A shorter alternative starts at the parking area before Litton Mill. The route includes a road section with local traffic and grazing livestock. Use the publisher’s map for route details and current advice.',
 source:{kind:'route-publisher',title:'Peak District National Park — Tideswell Dale',url:'https://www.peakdistrict.gov.uk/visiting/miles-without-stiles/tideswell-dale'},
 supportingSources:[{title:'Peak District National Park — Tideswell Dale sensory trail',url:'https://www.peakdistrict.gov.uk/visiting/places-to-visit/sensory-trails/tideswell-dale-sensory-trail'}],
 reviewedAt:'2026-10-29'
}];
const sources = [
 ['National Trust', require('./walks-national-trust.json')],
 ['Sport Ireland', require('./walks-ireland.json')],
 ['Walkhighlands', require('./walks-scotland.json')],
 ['New Zealand Department of Conservation', require('./walks-doc-nz.json')]
];
const published = require('./published-walks.json').map(route => ({
 ...route, reviewedAt:route.reviewedAt || '2026-11-18'
}));
for (const [name,lat,lon,publisher,url,text] of require('./walks-regional-publishers.json')) {
 published.push({name,coord:{lat,lon},text,source:{kind:'route-publisher',title:publisher,url},reviewedAt:'2026-12-07'});
}
for (const [name,lat,lon,km,id] of require('./walks-ecrins.json')) {
 published.push({name,coord:{lat,lon},text:'A '+km+' km walking itinerary published by the national park. See the park guide for the route profile and access.',
  source:{kind:'route-publisher',title:'Parc national des Écrins · Licence Ouverte 2.0',url:'https://destination.ecrins-parcnational.fr/trek/'+id},reviewedAt:'2026-12-07'});
}
for (const [publisher, rows] of sources) {
 for (const [name, lat, lon, text, url] of rows) {
  const supportingSources = publisher === 'New Zealand Department of Conservation'
   ? [{title:'Adapted from Department of Conservation open data (CC BY 4.0)',url:'https://www.doc.govt.nz/footer-links/copyright'}] : [];
  published.push({name, coord:{lat,lon}, text, source:{kind:'route-publisher',title:publisher,url}, supportingSources, reviewedAt:'2026-11-19'});
 }
}
// Forestry England Recreation Routes, Open Government Licence v3. Map points lie on the trail.
for (const [name,lat,lon,type,id] of require('./walks-forestry-england.json')) {
 published.push({name,coord:{lat,lon},text: name+' is a '+type.toLowerCase()+' recorded by Forestry England. The pin marks a point on the route. Check local signs for the entrance and current access.',
  source:{kind:'route-publisher',title:'Forestry England · Contains public sector information licensed under the Open Government Licence v3.0',url:'https://services2.arcgis.com/mHXjwgl3OARRqqD4/ArcGIS/rest/services/Forestry_England_Recreation_Routes/FeatureServer/0/'+id},
  supportingSources:[{title:'Forestry England walking trails',url:'https://www.forestryengland.uk/activities/walking-trails-and-routes'},{title:'Open Government Licence v3.0',url:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'}]});
}
function nearbyWalks(location,radiusKm) {
 const nearby=[...reviewed,...published].filter(route=>P.distanceKm(location,route.coord)<=radiusKm)
  .map(route=>({...route,coord:{...route.coord},theme:'nature',walkOnly:true,guideListed:true,supportingSources:[...(route.supportingSources||[])]}));
 return nearby;
}
function walkingParagraphs(text){return String(text||'').slice(0,18000).split(/\n\s*\n/).filter(p=>p.length>=40&&p.length<=800&&P.allowed(p)&&!P.sourceMarkup.test(p)&&!P.closed.test(p)&&/\b(walking route|circular walk|hiking|footpath|walking trail|walkers|strolls?|promenades?|riverside paths?|public paths?|walks? (?:along|through|from|to)|public access)\b/i.test(p)).slice(0,2).join('\n\n')}
const outdoorName=/\b(park|gardens?|arboretum|trail|footpath|promenade|boardwalk|beach|canyon|woodlands?|forest|nature reserve|hills?|crags?|craigs?|lochs?|lakes?|glens?|moors?|muir|ridges?|valleys?|walks?|ways?)\b/i;
const routeEvidence=/\b(circular (?:walk|route)|walking (?:route|trail)|hiking (?:route|trail)|waymarked|signposted (?:walk|trail|route)|footpaths?|riverside paths?|coastal paths?|heritage walks?|walking tours?|walking circuit)\b/i;
const gardenEvidence=/\b(botanic(?:al)? garden|arboretum|public garden|gardens? open to the public)\b/i;
function walkCandidate(c){
 if(c.historyOnly||c.eventArea||!P.allowed(c.name,c.text)||P.closed.test(c.text||''))return false;
 if(/\b(amusement|theme park|water park|dog park|cemetery|museum)\b/i.test(c.name))return false;
 return !!c.walkOnly||(outdoorName.test(c.name)||routeEvidence.test(c.text||''))&&(gardenEvidence.test(c.text||'')||P.walkingUse.test(c.text||'')&&!/walking distance|walked past|walk to (?:the )?station/i.test(c.text||''));
}
function walkKind(c){
 if(/\b(gardens?|arboretum)\b/i.test(c.name))return 'garden';
 if(/\b(beach|coast|ocean|riverside|riverbank|waterfront|promenade|boardwalk)\b/i.test(c.name+' '+c.text))return 'water';
 if(/\b(heritage walk|walking tour|town walk|city walk)\b/i.test(c.text||''))return 'town-and-heritage';
 if(/\b(woodlands?|forest)\b/i.test(c.name+' '+c.text))return 'woodland';
 return 'park-or-hills';
}
function scatterWalks(candidates,location,count=6){
 const pool=candidates.filter(c=>c.coord&&walkCandidate(c)).sort((a,b)=>Number(!!b.guideListed)-Number(!!a.guideListed)||P.distanceKm(location,a.coord)-P.distanceKm(location,b.coord)||a.name.localeCompare(b.name));
 const selected=[];
 while(pool.length&&selected.length<count){
  const kinds=new Set(selected.map(walkKind));
  const score=c=>(c.guideListed?60:routeEvidence.test(c.text||'')?30:0)+(kinds.has(walkKind(c))?0:40)+Math.min(20,selected.length?Math.min(...selected.map(x=>P.distanceKm(x.coord,c.coord))):0);
  // Give nearby publisher routes priority over generic outdoor listings.
  const localRoute=c=>c.source?.kind==='route-publisher'&&P.distanceKm(location,c.coord)<=6;
  pool.sort((a,b)=>Number(!!b.reviewedPriority)-Number(!!a.reviewedPriority)||Number(localRoute(b))-Number(localRoute(a))||score(b)-score(a));
  selected.push(pool.shift());
 }
 return selected;
}
function walkingRadius(location,limit,config){
 return location.mode==='area'&&location.scale==='city'?Math.max(limit,Math.min(30,Number(config.cityWalkRadiusKm)||30)):limit;
}
module.exports={catalogue:[...reviewed,...published],nearbyWalks,walkingParagraphs,walkCandidate,scatterWalks,walkingRadius,gardenEvidence};

