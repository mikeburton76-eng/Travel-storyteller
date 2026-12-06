'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {regionalDiscovery}=require('../regional-discovery');
const claim=value=>({mainsnak:{datavalue:{value}}});
test('local languages and regional vocabulary both contribute without duplicating a landmark',async()=>{
 const records={
  Q1:{P17:[claim({id:'Q16'})]},Q16:{P37:[claim({id:'Q2'}),claim({id:'Q3'})]},
  Q2:{P218:[claim('en')]},Q3:{P424:[claim('fr')],P218:[claim('fr')]}
 };
 const hosts=[];
 const fetchImpl=async url=>{
  hosts.push(url.hostname);
  const ids=url.searchParams.get('ids');
  const data=ids?{entities:Object.fromEntries(ids.split('|').map(id=>[id,{claims:records[id]}]))}:
   {query:{pages:{1:{langlinks:[{'*':'Test mill'}]},2:{langlinks:[{'*':'Test mill'}]}}}};
  return {ok:true,json:async()=>data};
 };
 const result=await regionalDiscovery({wikidata:'Q1',lat:46,lon:-71},6,fetchImpl);
 assert.deepEqual(result.titles,['Test mill']);assert.match(result.terms[0],/portage/);
 assert.deepEqual(hosts.filter(h=>h.endsWith('wikipedia.org')),['fr.wikipedia.org']);
});
