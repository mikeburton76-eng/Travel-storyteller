'use strict';
const P=require('./explore-policy');
const {completeSentences}=require('./drive-logic');
// These subjects describe the mapped site itself, so match the opening sentence.
const siteRules=[
 ['Commemorative plaques',/\b(?:commemorative plaque|historical marker|memorial plaque)\b/i],
 ['Maritime history',/\b(?:shipwreck|maritime museum|historic dockyard|ship museum)\b/i],
 ['Castles and historic houses',/\b(?:medieval castle|hilltop castle|royal palace|historic house museum|Japanese castle|fortified palace|feudal castle)\b/i],
 ['Archaeology',/\b(?:archaeological site|archeological site|excavated settlement)\b/i],
 ['Local landscape history',/\b(?:historic cultural landscape|historic terraced landscape|reclaimed polder|historic irrigation landscape)\b/i]
];
const rules=[
 ['Deserted medieval villages',/\b(?:deserted|abandoned) (?:medieval|mediaeval) (?:village|settlement)\b/i],
 ['Hidden waterways',/\b(?:subterranean river|underground river|buried stream|culverted (?:river|stream)|flows? (?:in a culvert|underground|beneath))\b/i],
 ['Street features',/\b(?:steam clock|mounting block|market cross|mercat cross|milepost|milestone|drinking fountain|horse trough|cabmen.s shelter)\b/i],
 ['Filming locations',/\b(?:filming location|filmed (?:here|at)|used as a (?:film set|location for filming))\b/i],
 ['Former uses of buildings',/\b(?:converted (?:into|from)|housed in (?:a|the) former|originally (?:a|an|built as))\b/i],
 ['Old railways',/\b(?:former (?:railway|railroad|freight line)|heritage railroad|rail trail|heritage railway|disused railway|railway viaduct)\b/i],
 ['Mines and quarries',/\b(?:limestone|sandstone|granite|marble|lead|copper|coal|slate|salt|tin|iron|gold) (?:mine|quarry|colliery)\b/i],
 ['Industrial heritage',/\b(?:lime ?kilns?|ironworks|brickworks|steelworks)\b/i],
 ['Mills',/\b(?:cotton mill|textile mill|silk mill|rice mill|sugar mill|watermill|water mill|flour mill|spinning mill|windmill)\b/i],
 ['Geology',/\b(?:limestone cave|basalt columns|volcanic plug|limestone gorge|geological formation)\b/i],
 ['Animal stories',/\b(?:penguin colony|sea turtle nesting beach|seabird colony|breeding colony|breeding seabirds|wildlife sanctuary|zoological garden|safari park|puffins|gannets)\b/i],
 ['Woods and nature reserves',/\b(?:old-growth forest|biosphere reserve|ancient woodland|temperate rainforest|nature reserve|national wildlife refuge)\b/i],
 ['Rivers and bridges',/\b(?:packhorse bridge|suspension bridge|aqueduct|stone arch bridge|tidal river)\b/i],
 ['Walking',/\b(?:long-distance footpath|walking trail|pilgrimage route|hiking trail|walking route)\b/i],
 ['Famous people',/\b(?:birthplace museum|writer.s house museum|former home of|birthplace of)\b/i],
 ['Important buildings',/\b(?:listed building|national historic landmark|world heritage site|opera house)\b/i]
];
function fields(subject){
 const walking=subject==='Walking';
 const nature=['Animal stories','Woods and nature reserves','Geology','Hidden waterways','Rivers and bridges'].includes(subject);
 return {subject,section:walking?'walks':nature?'attractions':'history',theme:walking||nature?'nature':'history',displayCategory:walking?'walks':'attractions'};
}
const plaques=require('./plaque-stories.json').filter(p=>P.allowed(p.name,p.text)).map(p=>({
 id:'openplaque-'+p.id,name:p.name+' plaque',subject:p.subject,text:p.text,lat:p.lat,lon:p.lon,
 source:{kind:'heritage',title:'Open Plaques — '+p.name,url:'https://openplaques.org/plaques/'+p.id}
}));
const placePhotos=require('./place-photos.json');
const geologyExamples={
 "fold": {
  "id": "File:Folded Strata - geograph.org.uk - 4761432.jpg",
  "creator": "Bob Harvey",
  "caption": "Folded strata at West Lulworth",
  "license": "CC BY-SA 2.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
  "sourceUrl": "https://commons.wikimedia.org/wiki/File:Folded_Strata_-_geograph.org.uk_-_4761432.jpg",
  "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Folded_Strata_-_geograph.org.uk_-_4761432.jpg/330px-Folded_Strata_-_geograph.org.uk_-_4761432.jpg"
 },
 "ripple": {
  "id": "File:Fossil ripple marks in sandstone - geograph.org.uk - 6902167.jpg",
  "creator": "Gordon Hatton",
  "caption": "Ancient ripple marks in sandstone at Sandwick",
  "license": "CC BY-SA 2.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
  "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fossil_ripple_marks_in_sandstone_-_geograph.org.uk_-_6902167.jpg",
  "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Fossil_ripple_marks_in_sandstone_-_geograph.org.uk_-_6902167.jpg/250px-Fossil_ripple_marks_in_sandstone_-_geograph.org.uk_-_6902167.jpg"
 },
 "ammonite": {
  "id": "File:Dactylioceras commune.jpg",
  "creator": "Fred Cherrygarden",
  "caption": "A fossil ammonite from Whitby",
  "license": "CC BY-SA 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
  "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dactylioceras_commune.jpg",
  "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/Dactylioceras_commune.jpg/330px-Dactylioceras_commune.jpg"
 }
};
const geologyTopics=[
 [/ammonit/i, 'ammonite', 'Ammonite from Whitby'],
 [/fold|buckl|thrust|tilted|cleavage/i, 'fold', 'Folded rocks at West Lulworth'],
 [/rippl|river|delta|sandstone|current/i, 'ripple', 'Ancient ripple marks at Sandwick'],
 [/cave|cavern|karst|stalact/i, 'geo-marble-arch-caves', 'Marble Arch Caves'],
 [/fluor|crystal|mineral|vein|orebody/i, 'wiki-1046969', 'Blue John veins, Derbyshire'],
 [/glaci|ice sheet|ice age|moraine|till\\b/i, 'geo-cwm-idwal', 'Glacial scenery at Cwm Idwal'],
 [/chalk/i, 'geo-the-needles', 'Chalk stacks at the Needles'],
 [/basalt|lava|volcan|magma|igneous/i, 'wiki-216346', 'Basalt at the Giant’s Causeway'],
 [/beach|shingle|coast|shore/i, 'geo-chesil-beach', 'Chesil Beach, Dorset'],
 [/fossil fish|armoured fish|fish fossil/i, 'geo-achanarras', 'Fossil fish from Achanarras'],
 [/limestone/i, 'geo-malham-cove', 'Limestone at Malham Cove'],
];
function geologyPhoto(text){
 const topic=geologyTopics.find(([pattern])=>pattern.test(text));
 const [,key,label]=topic||[null,'geo-siccar-point','Rock layers at Siccar Point'];
 const photo=geologyExamples[key]||placePhotos[key];
 return {...photo,exampleLabel:'Geology example · '+label};
}
function collectionFields(row){
 if(!row.collection)return {};
 const {collection,period,placeType,area,storyTitle,otherPeriods=[],searchTerms=[]}=row;
 return {collection,period,placeType,area,storyTitle,otherPeriods,searchTerms};
}
const stored=[...require('./local-stories.json'),...plaques].map(row=>({
 ...fields(row.subject),...collectionFields(row),id:row.pageId?'wiki-'+row.pageId:row.id,name:row.name,title:row.name,coord:{lat:row.lat,lon:row.lon},
 image:placePhotos[row.pageId?'wiki-'+row.pageId:row.id]||(row.subject==='Geology'?geologyPhoto(row.name+' '+row.text):null),
 reason:row.text,background:row.text,supportingSources:row.supportingSources||[],selectionBasis:'source',
 source:row.source||{kind:'wikipedia',title:row.name,url:'https://en.wikipedia.org/?curid='+row.pageId}
}));
// Require a named site, its own description and historical evidence.
// A chapel mentioned in a village or hotel description is not a separate site.
const worshipSite=/\b(?:chapel|chantry|hermitage|oratory|friary|priory|monastery|nunnery|abbey|holy well|shrine)\b/i;
const worshipHistory=/\b(?:medi(?:ae|e)val|Anglo-Saxon|Norman|Romanesque|Gothic|monastic|Cistercian|Benedictine|Augustinian|Franciscan|pilgrimage|(?:grade (?:I{1,2}|[12])\*?|category [AB])[ -]+listed|(?:[1-9]|1[0-9])(?:st|nd|rd|th)[ -]century|(?:sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth)[ -]century|(?:built|founded|established|constructed|dating from|dates from) (?:in |around |about |c\. )?(?:[5-9]\d\d|1[0-8]\d\d))\b/i;
function describesWorshipSite(name,first){
 if(!worshipSite.test(name)||/\b(?:road|street|station|school|hotel|village|parish|district|museum|college|university)\b/i.test(name))return false;
 const description=first.split(/\b(?:is|was|are|were)\s+/i)[1]||'';
 const type=description.search(worshipSite);
 if(type<0)return false;
 const prefix=description.slice(0,type).trim();
 return prefix.split(/\s+/).length<=7 && !/\b(?:village|town|hamlet|hotel|school|station|parish|novel|film|near|beside|opposite|overlooking|with|named after)\b/i.test(prefix);
}
function fromPage(page){
 const name=page.title,coord=page.coordinates?.[0],intro=P.plain(page.extract);
 if(!name||!page.pageid||!P.coordinate(coord?.lat,coord?.lon)||page.pageprops?.disambiguation!==undefined||
  !P.allowed(name,intro)||P.sourceMarkup.test(intro)||/^(?:List of|History of|Timeline of) /i.test(name))return null;
 const sentences=completeSentences(intro),first=sentences[0];
 if(!first||first.length>450||/\b(?:is|was) an? (?:[\w-]+ ){0,3}(?:film|actor|novelist|politician|singer|footballer)\b/i.test(first))return null;
 // Match a reported tradition about the mapped place itself.
 const placeType=/\b(?:castle|palace|mansion|manor house|hotel|inn|theatre|theater|fort|prison|lighthouse|abbey|historic house)\b/i;
 const attributed=/\b(?:is|was) (?:said|reputed|believed|reported) to be haunted\b|\bis reportedly haunted\b/i;
 const siteName=name.replace(/\s*\([^)]*\)$/, '').toLowerCase();
 const ghost=placeType.test(first) && sentences.slice(0,4).find(s=>{
  const start=s.toLowerCase().replace(/^the /,'');
  return s.length<=430 && attributed.test(s) &&
   (start.startsWith(siteName.replace(/^the /,'')+' ') || /^(?:it|(?:the |this )(?:castle|palace|house|hotel|inn|theatre|theater|fort|prison|lighthouse|abbey)) (?:is|was) /i.test(s));
 });
 if(ghost)return {...fields('Ghost folklore'),id:'wiki-'+page.pageid,name,title:name,
  reason:ghost===first?first:first+' '+ghost,background:ghost,coord:{lat:coord.lat,lon:coord.lon},
  source:{kind:'wikipedia',title:name,url:'https://en.wikipedia.org/?curid='+page.pageid},selectionBasis:'source'};
 // Keep the tradition tied to the mapped natural feature and preserve its attribution.
 const feature=/\b(?:rock formation|rock pillar|pinnacle|boulder|pool|lake|cave|waterfall|hill|mountain|island)s?\b/i;
 const legend=feature.test(first) && sentences.slice(0,4).find(s=>
  s.length<=430 && /^(?:according to (?:a |an |the )?(?:[\w’-]+ ){0,3}(?:legend|tradition)|(?:a |the )?(?:local |oral )?(?:legend|tradition) (?:says|holds|tells))\b/i.test(s) &&
  (s.toLowerCase().includes(siteName) || /\b(?:this|the|these) (?:boulders?|rocks?|pool|lake|cave|waterfall|hill|mountain|island)\b/i.test(s)));
 if(legend)return {...fields('Landscape folklore'),id:'wiki-'+page.pageid,name,title:name,
  reason:legend===first?first:first+' '+legend,background:legend,coord:{lat:coord.lat,lon:coord.lon},
  source:{kind:'wikipedia',title:name,url:'https://en.wikipedia.org/?curid='+page.pageid},selectionBasis:'source'};
 const formerIndustry=/\b(?:former|disused|abandoned|converted) (?:[\w-]+ ){0,2}(?:quarry|mine|mill|colliery|ironworks|factory|brickworks|power station|shipyard)\b/i;
 const newUse=/\b(?:now (?:houses|forms|serves as|an?|part of)|became (?:an?|part of)|converted into)\b[^.!?]{0,65}\b(?:museum|reserve|park|gallery|hotel|trail|theatre|gardens?)\b/i;
 const reuse= formerIndustry.test(first) && !/\b(?:near|beside|overlooking|opposite) (?:an? |the )?(?:former|disused)/i.test(first)
  && sentences.slice(0,4).find(s=>s.length<=430 && newUse.test(s) && (s===first || /^(?:It|The (?:site|quarry|mine|mill|building|works))\b/i.test(s)));
 if(reuse)return {...fields('Industrial heritage'),id:'wiki-'+page.pageid,name,title:name,
  reason:reuse===first?first:first+' '+reuse,background:intro.slice(0,1800),coord:{lat:coord.lat,lon:coord.lon},
  source:{kind:'wikipedia',title:name,url:'https://en.wikipedia.org/?curid='+page.pageid},selectionBasis:'source'};
 let subject,hook;
 for(const sentence of sentences){
  if(sentence.length>430)continue;
  const era=sentence.match(/\b((?:Late )?Neolithic and (?:Early )?Bronze Age|Late Neolithic|Neolithic|Bronze Age|Iron Age|Roman|Medieval|Jōmon|Maya|Inca|Ancestral Puebloan|Norse) (?:auxiliary |military |chambered |long |round |burial )?(?:settlement|hillfort|fort|stone circle|henge|barrow|tomb|villa|amphitheatre|temple|city|oppidum|village|pueblo|nuraghe|road)\b/i);
  if(era&&sentence===first){
   subject=era[1].replace(/ and Early Bronze Age/i,' and Bronze Age')+' archaeology';hook=sentence;break;
  }
  if(/\b(?:King|Queen|Emperor|Empress|Sultan|Tsar|Maharaja)\s+[A-Z]/.test(sentence)&&/\b(?:stayed|visited|lodged|took refuge)\b/i.test(sentence)&&/\b[1-2]\d{3}\b/.test(sentence)){
   subject='Royal visits';hook=sentence;break;
  }
  const definingFeature=sentence===first && !/\b(?:near|beside|opposite|overlooking|next to)\b/i.test(first) && siteRules.find(([,pattern])=>pattern.test(first));
  const match=definingFeature||rules.find(([,pattern])=>pattern.test(sentence));
  if(match){
   const label=match[0];
   if(['Deserted medieval villages','Important buildings'].includes(label)&&sentence!==first)continue;
   if(label==='Important buildings'&&/\b(?:village|parish|market town|spa town|district)\b/i.test(first))continue;
   subject=label;hook=sentence;break;
  }
 }
 if(!hook && describesWorshipSite(name,first) && P.visitorSuitable(name,intro)){
  hook=sentences.slice(0,3).find((s,i)=>s.length<=430 && worshipHistory.test(s) &&
   (i===0||/^(?:it|its|the (?:building|site|ruins|remains)|this)\b/i.test(s)||worshipSite.test(s)));
  if(hook)subject='Historic places of worship';
 }
 if(!hook)return null;
 const detail=hook===first?sentences[1]:hook;
 const reason=detail&&detail.length<=430?[first,detail].join(' '):first;
 return {...fields(subject),...(subject==='Geology'?{image:geologyPhoto(name+' '+reason)}:{}),id:'wiki-'+page.pageid,name,title:name,reason,background:intro.slice(0,1800),coord:{lat:coord.lat,lon:coord.lon},source:{kind:'wikipedia',title:name,url:'https://en.wikipedia.org/?curid='+page.pageid},selectionBasis:'source'};
}
function mergeStories(items,stories){
 const result=items.slice();
 for(const story of stories){
  const i=result.findIndex(item=>item.id===story.id||item.source?.url===story.source.url||
   (item.name.toLowerCase()===story.name.toLowerCase()&&P.distanceKm(item.coord,story.coord)<1));
  if(i<0){result.push(story);continue;}
  const old=result[i];
  if(old.subject===story.subject&&old.reason===story.reason){
   if(story.collection||(!old.image&&story.image))result[i]={...old,...collectionFields(story),image:old.image||story.image};
   continue;
  }
  if(old.romanRoad||old.eventArea||old.historyOnly||old.source?.kind==='route-publisher')continue;
  result[i]={...old,...collectionFields(story),image:old.image||story.image||null,subject:story.subject,reason:story.reason,source:story.source,
   background:[story.background,old.background].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' '),
   supportingSources:[...new Map([old.source,...old.supportingSources||[],...story.supportingSources||[]].filter(s=>s&&s.url!==story.source.url).map(s=>[s.url,s])).values()]};
 }
 return result;
}
function forGuide(items,pool){
 const radius=pool.location.mode==='nearby'?Math.min(pool.radiusKm,3):pool.radiusKm;
 const nearby=[...(pool.subjectStories||[]),...stored].filter(s=>P.distanceKm(pool.location,s.coord)<=radius)
  .map(s=>({...s,distanceKm:Number(P.distanceKm(pool.location,s.coord).toFixed(2))}));
 const local=mergeStories(items,nearby);
 for(const sight of require('./us-visitor-sights').visitorSights(pool.location,radius)){
  const index=local.findIndex(item=>item.id===sight.id||item.source?.url===sight.source.url||
   (item.name.toLowerCase()===sight.name.toLowerCase()&&item.coord&&P.distanceKm(item.coord,sight.coord)<2));
  if(index<0){local.push(sight);continue;}
  const old=local[index];
  if(old.displayCategory==='walks'){local.push(sight);continue;}
  local[index]={...old,...sight,id:old.id,supportingSources:[...old.supportingSources||[]]};
 }
 if(pool.location.mode!=='area'||!pool.location.scale||radius>=20)return local;
 const heritageCount=local.filter(item=>item.displayCategory==='attractions').length;
 if(heritageCount>=4)return local;
 const wider=stored.filter(s=>s.displayCategory==='attractions').map(s=>({...s,distanceKm:P.distanceKm(pool.location,s.coord)}))
  .filter(s=>s.distanceKm>radius&&s.distanceKm<=20).sort((a,b)=>a.distanceKm-b.distanceKm);
 const result=local.slice();
 for(const story of wider){
  if(result.some(s=>s.id===story.id||s.source?.url===story.source.url||s.name===story.name))continue;
  result.push({...story,widerHeritage:true,distanceKm:Number(story.distanceKm.toFixed(2))});
  if(result.length-local.length>=4-heritageCount)break;
 }
 return result;
}
module.exports={stored,fromPage,forGuide,mergeStories};
