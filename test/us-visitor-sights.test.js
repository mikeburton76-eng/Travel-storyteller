'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSourceProvider}=require('../explore-sources');
const {createExploreService}=require('../explore-service');
const {visitorSights}=require('../us-visitor-sights');
const config=require('../explore-config.json');

test('Death Valley offers park-wide visitor stories when live sources fail',async()=>{
 const location={title:'Death Valley National Park',label:'Death Valley National Park',lat:36.24,lon:-116.82,mode:'area',scale:'city'};
 const provider=createSourceProvider({fetchImpl:async()=>{throw Error('offline')}});
 provider.resolve=async()=>({...location,source:{title:location.title},overview:''});
 const guide=await createExploreService({provider,readKey:()=>null}).explore({place:location.title});
 const sights=guide.items.filter(i=>i.parkGuide);
 assert.equal(sights.length,12);
 assert.ok(sights.some(i=>i.name==='Ubehebe Crater'&&i.distanceKm>50));
 assert.ok(sights.some(i=>i.name==='Harmony Borax Works'&&i.reason.includes('railway')));
 assert.ok(guide.coverage.notes.some(n=>n.includes('across the park')));
 for(const name of ['Furnace Creek','Death Valley National Park']){
  const nearby=visitorSights({...location,title:name,mode:name==='Furnace Creek'?'area':'nearby'},3);
  assert.ok(nearby.every(i=>i.distanceKm<=3&&!i.parkGuide));
 }
});

test('area history ignores the reference section and the archive citation from Death Valley',async()=>{
 const citation='Historic American Engineering Record (HAER) No. Cowan, Jill and Lampcov, Mette (November 20, 2023). In Death Valley, a Rare Lake Comes Alive. The New York Times.';
 const provider=createSourceProvider({fetchImpl:async u=>{
  const params=new URL(u).searchParams;
  if(params.get('prop')==='extracts')return {ok:true,json:async()=>({query:{pages:{1:{extract:'References\n\n'+citation}}}})};
  throw Error('offline');
 }});
 const pool=await provider.collect({title:'Death Valley National Park',label:'Death Valley National Park',lat:36.24,lon:-116.82,mode:'area',scale:'city',source:{}},config);
 assert.ok(pool.candidates.every(i=>!i.text.includes('HAER')&&!i.name.includes('inventions and connections')));
});
