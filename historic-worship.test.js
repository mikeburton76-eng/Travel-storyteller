'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const stories=require('./subject-stories');
const policy=require('./explore-policy');
const routes=require('./journey-route');
const coord={lat:51.5987,lon:-4.9368};
const page=(title,extract)=>stories.fromPage({title,pageid:12345678,extract,coordinates:[coord]});

test('historic religious sites can qualify without being described as visitor attractions',()=>{
 for(const site of ['chapel','hermitage','oratory','priory','friary','monastery','holy well']){
  const item=page('Example '+site,'Example is a small '+site+' in Wales. It was built in the thirteenth century.');
  assert.equal(item?.subject,'Historic places of worship',site);
  assert.equal(item.theme,'history');
  assert.match(item.reason,/thirteenth/);
 }
});
test('skip incidental references, modern chapels and unsuitable places',()=>{
 for(const [name,intro] of [
  ['Chapel Farm','Chapel Farm is a hamlet with a medieval chapel.'],
  ['Abbey Road','Abbey Road is a road near a medieval abbey.'],
  ['New Chapel','New Chapel is a chapel built in 1999.'],
  ['New Chapel','New Chapel is a chapel in Wales. A medieval castle stands nearby.'],
  ['Old Priory','Old Priory is a medieval priory. It was demolished.']
 ])assert.equal(page(name,intro),null,name);
});
test('a local St Govan story survives without a lookup and replaces a matching short description',()=>{
 const name="St Govan's Chapel";
 const incoming=page(name,name+' is a chapel on the Welsh coast. The chapel dates from the thirteenth century.');
 assert.ok(incoming);
 for(const items of [[],[incoming]]){
  const found=stories.forGuide(items,{location:{...coord,mode:'nearby'},radiusKm:0.1}).filter(x=>x.name===name);
  assert.equal(found.length,1);
  assert.match(found[0].reason,/Legend.*pirates/);
 }
});
test('historic collection is mapped, sourced and available to Journey and Explore',()=>{
 const all=stories.mergeStories([],stories.stored);
 const batch=stories.stored.filter(x=>x.id?.startsWith('heritage-') && (x.subject==='Historic places of worship'||x.subject==='Neolithic archaeology'));
 assert.ok(batch.length>=19);
 for(const item of batch){
  assert.ok(policy.allowed(item.name,item.reason));
  assert.ok(all.some(x=>x.id===item.id&&x.reason===item.reason));
  for(const s of [item.source,...item.supportingSources])assert.equal(new URL(s.url).protocol,'https:');
  const {lat,lon}=item.coord;
  const coordinates=[[lon-.01,lat+.002],[lon+.01,lat+.002]];
  assert.ok(routes.within({coordinates,items:all},500).some(x=>x.id===item.id));
  assert.ok(stories.forGuide([],{location:{lat,lon,mode:'area'},radiusKm:5}).some(x=>x.id===item.id&&x.theme==='history'));
 }
});
