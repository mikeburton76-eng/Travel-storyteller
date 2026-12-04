'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../subject-stories'),P=require('../explore-policy'),drive=require('../drive-logic'),planner=require('../journey-planner');
const {createExploreService}=require('../explore-service');
test('checked stories have distinct identifiers, positions, sources and family-suitable narration',()=>{
 assert.equal(new Set(S.stored.map(s=>s.id)).size,S.stored.length);
 for(const s of S.stored){assert.ok(P.allowed(s.name,s.reason));assert.ok(drive.valid(s.coord));assert.match(s.source.url,/^https:/);assert.ok(drive.narration(s).length>50);}
});
test('an Explore guide returns dated local royal history, without duplicating an existing place or exposing distant records',async()=>{
 const location={label:'Buxton',title:'Buxton',mode:'area',lat:53.259,lon:-1.915};
 const provider={resolve:async()=>location,collect:async()=>({location,radiusKm:3,candidates:[],warnings:[]}),images:async()=>new Map()};
 const service=createExploreService({provider,readKey:()=>null});
 const g=await service.explore({place:'Buxton'});const hall=g.items.find(s=>s.name==='Old Hall Hotel');
 assert.match(hall.reason,/1573 and 1584/);assert.ok(g.items.every(s=>P.distanceKm(location,s.coord)<=3));
 const merged=S.mergeStories([{...hall,reason:'Old hall.',id:'existing-card'}],[hall]);
 assert.equal(merged.length,1);assert.equal(merged[0].id,'existing-card');
});
test('route planner includes the same stories and applies the actual road corridor',async()=>{
 const coord=[[-1.915,53.259],[-1.897,53.259]];
 const fetchImpl=async url=>({ok:true,json:async()=>String(url).includes('routed-car')?{routes:[{distance:1300,duration:120,geometry:{coordinates:coord}}]}:{query:{pages:{}}}});
 const plan=await planner.plan({from:{lat:53.259,lon:-1.915,title:'Buxton'},to:{lat:53.259,lon:-1.897,title:'East'},radiusM:400},{fetchImpl});
 assert.ok(plan.items.some(s=>s.subject==='Royal visits'));assert.ok(plan.items.every(s=>s.route.metres<=400));
});
test('nearby source evidence can identify other locations and archaeological periods',()=>{
 const page={title:'Example Fort',pageid:7,coordinates:[{lat:44,lon:-2}],extract:'Example Fort is an Iron Age hillfort on a rocky ridge. Its banks surround the summit.'};
 assert.equal(S.fromPage(page).subject,'Iron Age archaeology');
 assert.equal(S.fromPage({...page,extract:'The fort was the site of a massacre.'}),null);
 assert.equal(S.fromPage({...page,coordinates:[]}),null);
});

test('the expanded catalogue supplies local plaque stories to Explore and route downloads',async t=>{
 const later=Date.now()+2000;
 t.mock.method(Date,'now',()=>later);
 const plaque=S.stored.find(x=>x.name==='Buxton Railway Station fan window plaque');
 const location={...plaque.coord,mode:'nearby',label:'Buxton'};
 const guide=S.forGuide([],{location,radiusKm:1});
 assert.ok(guide.some(x=>x.id===plaque.id));
 assert.ok(guide.some(x=>x.id==='openplaque-8484'));
 assert.ok(!guide.some(x=>x.id==='film-himeji'));
 const {lat,lon}=location;
 const coordinates=[[lon,lat],[lon+.002,lat]];
 const fetchImpl=async url=>({ok:true,json:async()=>String(url).includes('routed-car')?{routes:[{distance:140,duration:30,geometry:{coordinates}}]}:{query:{pages:{}}}});
 const plan=await planner.plan({from:{lat,lon,title:'Station'},to:{lat,lon:lon+.002,title:'Town'},radiusM:400},{fetchImpl});
 assert.ok(plan.items.some(x=>x.id===plaque.id));
 assert.match(drive.narration(plaque),/stations/i);
});

test('industrial reuse keeps the sourced later use and excludes a neighbouring quarry',()=>{
 const page={title:'Example Works',pageid:77,coordinates:[{lat:53,lon:-2}]};
 const story=S.fromPage({...page,extract:'Example Works is a former limestone quarry. Production ended in 1930. The site is now a nature reserve.'});
 assert.equal(story.subject,'Industrial heritage');assert.match(story.reason,/now a nature reserve/);
 assert.notEqual(S.fromPage({...page,extract:'Example House stands beside a former quarry. It is now a hotel.'})?.subject,'Industrial heritage');
});

test('ghost folklore requires an attributed account about the mapped place',()=>{
 const page={title:'Beacon Castle',pageid:84,coordinates:[{lat:-32,lon:151}]};
 const match=text=>S.fromPage({...page,extract:text})?.subject;
 assert.equal(match('Beacon Castle is a ruined castle above the coast. The castle is said to be haunted by a former keeper.'),'Ghost folklore');
 assert.notEqual(match('Beacon Castle is a ruined castle. A nearby inn is said to be haunted.'),'Ghost folklore');
 assert.notEqual(match('Beacon Castle is a ruined castle where a ghost film was made.'),'Ghost folklore');
});

test('mapped landscape legends retain their attribution and skip unrelated tales',()=>{
 const page={title:'Example Falls',pageid:970,coordinates:[{lat:-44,lon:169}]};
 const from=extract=>S.fromPage({...page,extract});
 const opening='Example Falls is a waterfall above the valley. ';
 const story=from(opening+'According to local legend, the waterfall conceals a lost bell.');
 assert.equal(story.subject,'Landscape folklore');assert.match(story.reason,/According to local legend/);
 assert.notEqual(from(opening+'According to local legend, a nearby inn conceals a lost bell.')?.subject,'Landscape folklore');
});

test('sparse area guides include wider heritage across countries while nearby playback stays local',()=>{
 for(const [label,lat,lon,expected] of [
  ['Drumbeg',58.2414,-5.199,'Ardvreck Castle'],
  ['Uzès',44.012,4.42,'Pont du Gard'],
  ['Matamata',-37.81,175.773,'Hobbiton Movie Set']
 ]){
  const location={label,lat,lon,mode:'area',scale:'village'};
  const wider=S.forGuide([],{location,radiusKm:6}).find(s=>s.name===expected);
  assert.ok(wider?.widerHeritage,label);
  assert.ok(wider.distanceKm>6&&wider.distanceKm<=20,label);
  assert.ok(!S.forGuide([],{location:{...location,mode:'nearby'},radiusKm:6}).some(s=>s.id===wider.id),label);
 }
});
