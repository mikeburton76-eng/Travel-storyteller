'use strict';
(()=>{
 const $=id=>document.getElementById(id),L=globalThis.DriveLogic;
 let trip={items:[],audio:{},savedAt:null},running=false,watch=null,epoch=0,preparing=false,downloadController=null,guideController=null,audioController=null;
 let savedAreas=[],savedLoaded=false,selectedRouteId='';
 const JR=globalThis.JourneyRoute,legacyRoute=globalThis.DiscoverRouteTest;
 const trialRoute=globalThis.location && new URLSearchParams(globalThis.location.search).get('trial')==='buxton-tideswell'
  ?globalThis.DiscoverTideswellTrial:null;
 let routePlan=legacyRoute;
 function selectDownloadPlaces(items){
  return JR.select(items,downloadCount,trialRoute&&routePlan?.id===trialRoute.id?L.PLAYBACK_METRES:Infinity);
 }
 try{selectedRouteId=localStorage.getItem('discoverPlaces.selectedRoute')||'';}catch{}
 const routeArea=()=>savedAreas.find(a=>a.id===selectedRouteId&&a.routeId);
 const flexibleRoute=()=>!!routeArea()?.coordinates;
 const routeItems=()=>flexibleRoute()?null:routeArea()?.items.filter(item=>legacyRoute&&JR.project(item.coord,legacyRoute.coordinates).metres<=L.PLAYBACK_METRES);
 function selectRoute(id){selectedRouteId=id;try{localStorage.setItem('discoverPlaces.selectedRoute',id);}catch{}rebuild();renderRouteControls();}
 function renderRouteControls(){
  const choice=$('journeySource'),locked=running||preparing||starting||!savedLoaded;
  choice.replaceChildren();const normal=document.createElement('option');normal.value='';normal.textContent='Just drive · nearby places';choice.append(normal);
  for(const area of savedAreas.filter(a=>a.routeId)){const option=document.createElement('option');option.value=area.id;option.textContent=area.label+' · '+area.items.length+' saved';choice.append(option);}
  if(savedLoaded&&selectedRouteId&&!routeArea()){selectedRouteId='';try{localStorage.removeItem('discoverPlaces.selectedRoute');}catch{}}
  $('planRoute').disabled=locked||planning;
  for(const id of ['routeFrom','routeTo','routeRadius'])$(id).disabled=locked;
  choice.value=selectedRouteId;choice.disabled=locked;$('routeDownload').disabled=locked||!routePlan?.items.length||!$('routeConfirmed').checked;$('routeConfirmed').disabled=locked;$('stopSavedAudio').disabled=running||starting;
  $('routeModeStatus').textContent=flexibleRoute()?'Saved journey selected. GPS can also find nearby stories while online.':routeArea()?'Route mode: only saved places on this route. No nearby searches or automatic rerouting.':'Nearby discovery is selected. A route download will select the saved route for you.';
 }
 $('journeySource').onchange=()=>{if(running||preparing||starting)return;selectRoute($('journeySource').value);};
 $('openRouteTest').onclick=()=>{$('route-test').open=true;};
 $('routeConfirmed').onchange=()=>renderRouteControls();
 $('routeDownload').onclick=()=>{if(!$('routeConfirmed').checked)return;$('prepare').onclick('route');};
 function renderRoutePreview(){
  if(!routePlan||!JR)return;const items=selectDownloadPlaces(L.places(routePlan.from?routePlan.items:JR.within(routePlan,L.PLAYBACK_METRES)));
  $('routePreviewPlaces').replaceChildren(...items.map(item=>{const li=document.createElement('li');li.textContent=item.name+' · '+Math.round(item.route.metres)+' m from the route';return li;}));
  $('routePreviewStatus').textContent=items.length+' of '+downloadCount+' requested stories within '+radiusLabel(routePlan.radiusM||L.PLAYBACK_METRES)+' of the road route. Downloads will be spread along it, where sources are available.';
 }
 
 const routeEnds={From:{title:'Buxton',lat:53.259,lon:-1.914},To:{title:'Sheffield',lat:53.3811,lon:-1.4701}};
 const radiusInput=$('routeRadius');
 let searchRadius=1000,planEpoch=0,planning=false;
 const radiusLabel=m=>m<1000?m+' m':Number((m/1000).toFixed(1))+' km';
 function clearPlan(){
  planEpoch++;planning=false;routePlan=null;$('routeConfirmed').checked=false;
  $('plannedRoad').textContent='';$('routePreviewPlaces').replaceChildren();$('routePreviewStatus').textContent='';
  renderRouteControls();
 }
 if(globalThis.DiscoverPlaceSearch){
  routePlan=null;
  for(const side of ['From','To']){
   const input=$('route'+side);
   input.addEventListener('input',()=>{routeEnds[side]=null;clearPlan();});
   globalThis.DiscoverPlaceSearch.attach({form:$('route'+side+'Form'),input,list:$('route'+side+'Choices'),message:$('route'+side+'Message'),clearScope:$('route'+side+'Clear'),onChoose:place=>{routeEnds[side]=place;clearPlan();}});
  }
 }
 try{const km=Number(localStorage.getItem('discoverPlaces.routeRadiusKm'));if(km>=0.1&&km<=20)searchRadius=Math.round(km*1000);}catch{}
 radiusInput.value=String(searchRadius/1000);$('routeRadiusValue').textContent=radiusLabel(searchRadius);
 radiusInput.oninput=()=>{
  searchRadius=Math.round(Number(radiusInput.value)*1000);$('routeRadiusValue').textContent=radiusLabel(searchRadius);
  try{localStorage.setItem('discoverPlaces.routeRadiusKm',radiusInput.value);}catch{}
  clearPlan();
 };
 $('planRoute').onclick=async()=>{
  if(running||starting||preparing||planning)return;
  clearPlan();
  if(!routeEnds.From||!routeEnds.To){$('plannedRoad').textContent='Choose a place match for both From and To.';return;}
  const generation=planEpoch;
  planning=true;renderRouteControls();$('plannedRoad').textContent='Finding a driving route and checking nearby stories…';
  try{
   const planned=await json('/api/journey-route',{from:routeEnds.From,to:routeEnds.To,radiusM:searchRadius,trial:trialRoute&&routeEnds.From===trialRoute.from&&routeEnds.To===trialRoute.to?'buxton-tideswell':undefined});
   if(generation!==planEpoch)return;
   routePlan=planned;
   const map=document.createElement('a');map.textContent='View proposed roads on OpenStreetMap';map.target='_blank';map.rel='noopener';
   map.href='https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route='+encodeURIComponent([planned.from,...(planned.via||[]),planned.to].map(p=>p.lat+','+p.lon).join(';'));
   $('plannedRoad').textContent=planned.label+' · '+(planned.distanceM/1609.344).toFixed(1)+' miles · about '+Math.round(planned.durationS/60)+' minutes before traffic. ';
   $('plannedRoad').append(map);renderRoutePreview();
  }catch(error){if(generation===planEpoch)$('plannedRoad').textContent=error.message;}
  finally{if(generation===planEpoch){planning=false;renderRouteControls();}}
 };

 const validCount=n=>Number.isInteger(n)&&n>=1&&n<=30;
 const downloadKey='discoverPlaces.downloadCount';
 const downloadChoice=$('downloadCount');
 let downloadCount=8;try{const n=Number(localStorage.getItem(downloadKey));if(validCount(n))downloadCount=n;}catch{}
 downloadChoice.value=String(downloadCount);
 $('downloadValue').textContent=String(downloadCount);
 downloadChoice.oninput=downloadChoice.onchange=()=>{if(running||preparing||starting)return;const n=Number(downloadChoice.value);downloadCount=validCount(n)?n:8;downloadChoice.value=String(downloadCount);$('downloadValue').textContent=String(downloadCount);try{localStorage.setItem(downloadKey,String(downloadCount));}catch{}renderRoutePreview();};
 let detectPace=L.createPaceDetector(),pace="detecting";
 const hearingRadius=()=>L.playbackRadius(pace);
 let source,wakeLock,lastHeading=null,lastGood=null,fix=null,movement=null,pending=null,buffer=null,audioBusy=false,lastEnd=-Infinity,lastSearch=null,lastSearchTime=0,retryAt=0,guideRetryAt=0,guideBusy=false,staleTimer;
 const played=new Set(),latchedPlaces=new Map(),closestDistances=new Map(),buffers=new Map(),preparedItems=new Map(),events=[];let previewURL,arrivalItems=[],arrivalBusy=false,arrivalController=null,lastArrivalSearch=null,lastArrivalTime=0,arrivalRetry=0,lastWaiting='';let nearbyItems=[];
 let roadFix=null;
 let lastPlayedPlace=null;
 let visiblePlaceCards='';
 const distanceKey='discoverPlaces.drivingDistance';
 try{L.setPlaybackMetres(localStorage.getItem(distanceKey));}catch{L.setPlaybackMetres(400);}
 const distanceChoice=$('journeyDistance');
 if(distanceChoice){
  distanceChoice.value=String(L.PLAYBACK_METRES);
  $('playbackValue').textContent=radiusLabel(L.PLAYBACK_METRES);
  distanceChoice.oninput=distanceChoice.onchange=()=>{
   if(running||starting){distanceChoice.value=String(L.PLAYBACK_METRES);return;}
   L.setPlaybackMetres(distanceChoice.value);
   $('playbackValue').textContent=radiusLabel(L.PLAYBACK_METRES);
   distanceChoice.value=String(L.PLAYBACK_METRES);
   try{localStorage.setItem(distanceKey,String(L.PLAYBACK_METRES));$('distanceStatus').textContent='Saved on this phone and browser.';}
   catch{$('distanceStatus').textContent='Used for this session; this browser could not save your choice.';}
   $('nearbyPlacesRadius').textContent='Explore places within '+L.PLAYBACK_METRES+' metres of your location.';renderRoutePreview();rebuild();
   document.querySelectorAll('[data-journey-distance]').forEach(node=>node.textContent=String(L.PLAYBACK_METRES));
  };
 }
 if(trialRoute){
  routePlan=trialRoute;
  routeEnds.From=trialRoute.from;routeEnds.To=trialRoute.to;
  $('routeFrom').value=trialRoute.from.title;$('routeTo').value=trialRoute.to.title;
  downloadCount=8;downloadChoice.value='8';$('downloadValue').textContent='8';
  searchRadius=trialRoute.radiusM;radiusInput.value=String(searchRadius/1000);$('routeRadiusValue').textContent=radiusLabel(searchRadius);
  L.setPlaybackMetres(400);distanceChoice.value='400';$('playbackValue').textContent='400 m';
  $('route-test').open=true;
  $('plannedRoad').textContent=trialRoute.label+' · '+(trialRoute.distanceM/1609.344).toFixed(1)+' miles. Review the places below and download before leaving.';
 }
 document.querySelectorAll('[data-journey-distance]').forEach(node=>node.textContent=String(L.PLAYBACK_METRES));
 $('nearbyPlacesRadius').textContent='Explore places within '+L.PLAYBACK_METRES+' metres of your location.';
 const placeIcons={nature:'🌿',culture:'🎨',experience:'🎟️',architecture:'🏛️',history:'📜'};
 function renderNearbyPlaces(){
  const currentFix=running&&!parkedCheck&&fix&&Date.now()-fix.time<=10000?fix:null;
  const explored=(routeItems()||[...nearbyItems,...trip.items,...preparedItems.values()]).filter(item=>item.kind!=='arrival');
  const nearby=L.nearbyPlaces(explored,currentFix).sort((a,b)=>a.name.localeCompare(b.name));
  $('nearbyPlaces').hidden=!running||parkedCheck;
  $('nearbyPlacesStatus').textContent=!currentFix?'Waiting for a fresh location.':
   nearby.length?'':'No Explore places loaded within '+L.PLAYBACK_METRES+' m.';
  const signature=JSON.stringify(nearby.map(item=>[L.key(item),item.name,item.theme,item.image,item.reason,item.background]));
  if(signature===visiblePlaceCards)return;
  visiblePlaceCards=signature;
  $('nearbyPlaceCards').replaceChildren(...nearby.map(item=>{
   const card=document.createElement('article');
   card.className='nearby-place-card';
   const icon=document.createElement('span');
   icon.textContent=L.placeIcon(item);
   icon.setAttribute('aria-hidden','true');
   const title=document.createElement('h3');
   title.append(icon,document.createTextNode(' '+item.name));
   card.append(title);
   if(/^https:\/\//.test(item.image?.url||'')){
    const image=document.createElement('img');
    image.src=item.image.url;
    image.alt=item.image.exampleLabel||item.image.caption||item.name;
    image.loading='lazy';
    image.referrerPolicy='no-referrer';
    image.onerror=()=>{image.hidden=true;};
    card.append(image);
    if(/^https:\/\//.test(item.image.sourceUrl||'')){
     const credit=document.createElement('a');
     credit.className='small';
     credit.href=item.image.sourceUrl;
     credit.target='_blank';
     credit.rel='noopener';
     credit.textContent=[item.image.exampleLabel,item.image.creator,item.image.license].filter(Boolean).join(' · ')||'Photo source';
     card.append(credit);
    }
   }
   const description=document.createElement('p');
   description.textContent=L.narration(item,{nearby:false});
   card.append(description);
   return card;
  }));
 }

 const mediaPlayer=globalThis.createDrivePlayer({element:$('savedPreview'),log:message=>log(message)});
 const phoneMode=()=>globalThis.DiscoverNarrator?.get().provider==='phone';
 const textClip=text=>({phoneText:String(text),size:String(text).length*2});
 const nativePlayer={stop(options){globalThis.DiscoverNarrator?.stop();mediaPlayer.stop(options);},resume(){return phoneMode()?globalThis.DiscoverNarrator.resume():mediaPlayer.resume();},play(clip,callbacks={}){if(clip?.phoneText){mediaPlayer.stop();$('savedPreview').hidden=true;globalThis.DiscoverNarrator?.speak(clip.phoneText,{...callbacks,onTiming:(name,seconds)=>log(name+' phone voice started after '+seconds.toFixed(1)+' seconds.')});}else{globalThis.DiscoverNarrator?.stop();mediaPlayer.play(clip,callbacks);}}};
 globalThis.DiscoverNarrator?.addChangeListener(()=>{nativePlayer.stop();voiceCheckBlob=null;buffers.clear();preparedItems.clear();rebuild();saved();});let voiceCheckBlob=null,parkedCheck=false,parkedTimer=null,historyReplay=null,starting=false;
 const history=globalThis.DriveHistory.createDriveHistory({onWarning:message=>{$('historyWarning').textContent=message;}});
 function log(message){events.push(new Date().toLocaleTimeString('en-GB')+' '+message);if(events.length>100)events.shift();$('log').textContent=events.join('\n');}
 function status(message){$('status').textContent=message;}
 function waiting(reason,message){$('decision').textContent=reason;status(message);if(lastWaiting!==reason){lastWaiting=reason;log('Waiting: '+reason);}}
 const currentArrival=i=>i?.kind==='arrival'&&[3,4,5].includes(i.profileVersion)&&L.valid(i.coord)&&typeof i.reason==='string'&&Date.parse(i.reviewAfter)>Date.now();
 function rebuild(){if(routeArea()&&!flexibleRoute()){candidates=L.places(routeItems());return;}candidates=L.places([...arrivalItems.filter(currentArrival),...trip.items.filter(i=>i.kind!=='arrival'||currentArrival(i)),...nearbyItems,...[...preparedItems.values()].filter(i=>i.kind!=='arrival'||currentArrival(i))]);}
 function nextLabel(approach){return approach.item.name+' · '+Math.round(approach.metres)+' m'+(approach.arrival?' from the reference point · plays within '+hearingRadius()+' m': approach.eta===null?' · stopped; last travel direction held':' · about '+Math.round(approach.eta)+' s');}
 function connection(){const c=navigator.connection;$('connection').textContent=navigator.onLine===false?'Offline: using downloaded information and audio only.':'Connection available'+(c?.effectiveType?' · browser estimate '+c.effectiveType:'')+'. Actual preparation times are measured below.';}
 const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('discover-driving-test',2);r.onupgradeneeded=()=>{for(const name of ['trip','arrivals'])if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name);};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 async function storage(action,value,namespace='trip'){const d=await db();try{return await new Promise((resolve,reject)=>{const tx=d.transaction(namespace,action==='get'?'readonly':'readwrite'),store=tx.objectStore(namespace);let result;const r=action==='get'?store.get('current'):action==='delete'?store.delete('current'):store.put(value,'current');r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Save cancelled'));});}finally{d.close();}}
 function areaId(label){return String(label||'Saved area').trim().toLowerCase();}
 function useAreas(areas){
  savedAreas=areas;const items=new Map(),audio={};
  for(const area of areas)for(const item of area.items||[]){const k=L.key(item);if(area.audio?.[k]?.size){items.set(k,item);audio[k]=area.audio[k];}}
  trip={label:areas.map(a=>a.label).join(', '),items:[...items.values()],audio,savedAt:areas.map(a=>a.savedAt).filter(Boolean).sort().at(-1)};
 }
 function areaBytes(areas){return areas.reduce((sum,a)=>sum+Object.values(a.audio||{}).reduce((n,b)=>n+(b?.size||0),0),0);}
 async function commitAreas(areas){
  if(areaBytes(areas)>240*1024*1024)throw Error('Saved audio has reached the 240 MB storage limit. Remove an area to make room.');
  await storage('put',{version:2,areas});useAreas(areas);rebuild();renderSavedAreas();
 }
 function renderSavedAreas(){
  const list=$('savedAreasList');list.replaceChildren();
  const locked=running||preparing||starting||!savedLoaded;
  downloadChoice.disabled=locked;
  for(const area of savedAreas){
   const card=document.createElement('details'),heading=document.createElement('summary'),info=document.createElement('p'),remove=document.createElement('button');
   heading.textContent=area.label+' · '+area.items.length+' saved';
   info.className='small';info.textContent=(area.items.some(i=>area.audio[L.key(i)]?.phoneText)?'Includes saved text for a phone voice; this is not an audio recording. ':'')+(areaBytes([area])/1024/1024).toFixed(1)+' MB · '+(area.partial?'Download incomplete. Completed clips below are available.':'Ready on this phone.')+(area.requested?' Requested '+area.requested+'; found '+area.available+'.':'');
   remove.type='button';remove.className='secondary';remove.textContent='Delete '+area.label;remove.disabled=locked;
   remove.onclick=async()=>{if(running||preparing||starting||!savedLoaded)return;preparing=true;renderHistory();try{nativePlayer.stop({release:true});await commitAreas(savedAreas.filter(a=>a.id!==area.id));buffers.clear();preparedItems.clear();rebuild();saved();}catch(error){$('savedStatus').textContent='Could not delete this area: '+error.message;}finally{preparing=false;renderHistory();}};
   card.append(heading,info);
   for(const item of area.items){
    const entry=document.createElement('details'),name=document.createElement('summary'),text=document.createElement('p'),listen=document.createElement('button');
    name.textContent=item.name;text.textContent=item.spokenText||L.narration(item,{nearby:false});listen.type='button';listen.textContent='Listen';listen.disabled=locked||(!phoneMode()&&!!area.audio[L.key(item)]?.phoneText);
    listen.onclick=()=>{if(running||preparing||starting)return;prime();$('previewLabel').hidden=false;$('previewLabel').textContent=item.name;nativePlayer.play(phoneMode()?textClip(withStoryLength(item,item.spokenText||L.narration(item,{nearby:false}))):area.audio[L.key(item)],{onError:message=>{$('savedListenStatus').textContent=message;},onProgress:()=>{$('savedListenStatus').textContent='Playing: '+item.name;},onEnd:()=>{$('savedListenStatus').textContent='Finished: '+item.name;}});};
    entry.append(name,text,listen);
    if(/^https:\/\//.test(item.source?.url||'')){const link=document.createElement('a');link.href=item.source.url;link.target='_blank';link.rel='noopener';link.textContent='Source (connection needed)';entry.append(link);}
    card.append(entry);
   }
   card.append(remove);list.append(card);
  }
  $('savedAreasEmpty').hidden=!!savedAreas.length;
 }
 $('stopSavedAudio').onclick=()=>{if(running||starting)return;nativePlayer.stop();$('savedListenStatus').textContent='Stopped.';};
 function saved(){renderSavedAreas();const sample=trip.items.find(i=>!phoneMode()&&trip.audio[L.key(i)]&&!trip.audio[L.key(i)].phoneText&&(i.kind!=='arrival'||currentArrival(i)));if(previewURL)URL.revokeObjectURL(previewURL);$('savedPreview').hidden=!sample;$('previewLabel').hidden=!sample;if(sample){previewURL=URL.createObjectURL(trip.audio[L.key(sample)]);$('savedPreview').src=previewURL;}else $('savedPreview').removeAttribute('src');const count=trip.items.filter(i=>trip.audio[L.key(i)]).length;$('savedStatus').textContent=trip.savedAt?`${count} places saved on this phone for ${trip.label}. Saved ${new Date(trip.savedAt).toLocaleString('en-GB')}.`:'No offline places saved yet.';if(trip.savedAt&&!trip.items.some(i=>i.kind==='arrival'))$('savedStatus').textContent+=' No town arrival introduction is saved; individual place clips are available.';if(trip.items.some(i=>i.kind==='arrival'&&!currentArrival(i)))$('savedStatus').textContent+=' An arrival introduction needs updating or its annual review. Prepare again while connected.';}
 async function shell(){if(!('serviceWorker'in navigator))throw Error('Offline page saving is unavailable in this browser.');const r=await navigator.serviceWorker.register('/drive-test-sw.js',{scope:'/drive-test'});const worker=r.installing||r.waiting||r.active;if(!worker)throw Error('Offline page could not be saved.');if(worker.state!=='activated')await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Offline page setup took too long. Try again.')),30000);worker.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(timer);resolve();}if(worker.state==='redundant'){clearTimeout(timer);reject(Error('Offline page saving failed.'));}});});$('offlineStatus').textContent='The On the Go page is saved for offline reopening at this address.';}
 async function json(url,body,signal){const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal});const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed ('+r.status+').');return data;}
 async function guide(input,signal,onPreview=()=>{}){const end=Date.now()+120000;while(true){const data=await json('/api/explore',{...input,progressive:true,specialists:false},signal);onPreview(data);if(data.complete!==false)return data;if(Date.now()>end)throw Error('Guide preparation took too long. Try again while connected.');await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(new DOMException('Cancelled','AbortError'))},timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},1500);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});}}
 let voice;
 async function audio(item,signal,text=L.narration(item)){const started=performance.now();if(phoneMode()){if(!globalThis.DiscoverNarrator.get().voice)throw Error('Choose an available phone voice first.');return {blob:textClip(text),seconds:0};}if(!voice){const r=await fetch('/voices',{signal});if(!r.ok)throw Error('Voice is unavailable.');voice=(await r.json()).defaultVoice;}
 const r=await fetch('/speech',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,voice}),signal});if(!r.ok){const data=await r.json();throw Error(data.error||'Could not prepare this clip.');}const blob=await r.blob();if(blob.size>6*1024*1024||!blob.size)throw Error('Unexpected audio size.');return {blob,seconds:(performance.now()-started)/1000};}
 function timeout(controller,ms){return setTimeout(()=>controller.abort(),ms);}
 let chosenDestination='';
 async function destination(place,signal){
  if(chosenDestination===place)return place;
  $('destinationChoices').replaceChildren();$('destinationChoices').hidden=true;$('destinationMessage').textContent='Finding the town or village to prepare…';
  const response=await fetch('/api/place-matches?q='+encodeURIComponent(place),{signal}),data=await response.json();
  if(!response.ok)throw Error(data.error||'Place choices are unavailable.');
  const choices=(data.choices||[]).filter(p=>!p.broad);
  if(choices.length===1){chosenDestination=choices[0].title;$('destination').value=chosenDestination;$('destinationMessage').textContent=choices[0].description||'';return chosenDestination;}
  $('destinationMessage').textContent=choices.length?'Choose the place you mean below, then preparation will begin.':'No clear town or village found. Add its region and country, or try a nearby town.';
  for(const place of choices){const button=document.createElement('button');button.type='button';const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=place.title;detail.textContent=place.description||'';button.append(title,detail);button.onclick=()=>{chosenDestination=place.title;$('destination').value=place.title;$('destinationChoices').replaceChildren();$('destinationChoices').hidden=true;$('destinationMessage').textContent=place.description||'';$('prepare').onclick();};$('destinationChoices').append(button);}
  $('destinationChoices').hidden=!choices.length;$('savedStatus').textContent='Choose a place before downloading. Previous saved clips remain available.';return null;
 }
 $('prepare').onclick=async(mode)=>{
 if(preparing||running||starting||!savedLoaded)return;const place=$('destination').value.trim();if(!place&&mode!=='route')return;preparing=true;renderHistory();$('testVoice').disabled=true;$('testAutomatic').disabled=true;$('prepare').disabled=true;$('start').disabled=true;$('forget').disabled=true;$('cancelPrepare').disabled=false;const controller=downloadController=new AbortController(),timer=timeout(controller,Math.max(12,downloadCount*2)*60*1000);
 try{let g,arrivals=[];const isRoute=mode==='route';if(isRoute){if(!routePlan||!$('routeConfirmed').checked)throw Error('Check the proposed route before downloading.');await shell();g={location:{label:routePlan.label},items:JR.within(routePlan,routePlan.radiusM||L.PLAYBACK_METRES)};}else{const selected=await destination(place,controller.signal);if(!selected)return;await shell();$('savedStatus').textContent='Finding places near '+selected+'…';g=await guide({place:selected},controller.signal);try{arrivals=(await json('/api/arrivals',{place:g.location.label},controller.signal)).items||[];}catch(error){if(controller.signal.aborted)throw error;log('Arrival introduction not downloaded: '+error.message);}}
 const available=isRoute?L.places(g.items):L.places([...arrivals,...g.items]).sort((a,b)=>Number(b.kind==='arrival')-Number(a.kind==='arrival')||Number(!!b.mustSee)-Number(!!a.mustSee)||(a.distanceKm||0)-(b.distanceKm||0));const items=isRoute?selectDownloadPlaces(available):available.slice(0,downloadCount);if(!items.length)throw Error('No places with usable coordinates were found. Try a nearby town.');
 const id=isRoute?routePlan.id:areaId(g.location.label),previous=savedAreas.find(a=>a.id===id),next={id,routeId:isRoute?routePlan.id:null,coordinates:isRoute&&routePlan.from?routePlan.coordinates:null,routeRadius:isRoute?(routePlan.radiusM||L.PLAYBACK_METRES):null,label:g.location.label,items:[],audio:{},requested:downloadCount,available:available.length,partial:true,savedAt:new Date().toISOString()},failures=[];
 // Keep old clips during a refresh. Replace the area only once the complete new selection is safely stored.
 const snapshot=()=>{const merged=new Map((previous?.items||[]).map(i=>[L.key(i),i]));for(const i of next.items)merged.set(L.key(i),i);return {...next,items:[...merged.values()],audio:{...previous?.audio,...next.audio}};};
 for(const item of items){
  if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
  $('savedStatus').textContent=`${next.items.length} of ${items.length} saved · Preparing ${item.name}…`;
  let a;try{a=await audio(item,controller.signal,L.narration(item));}catch(error){if(controller.signal.aborted)throw error;failures.push(item.name);log('Download failed: '+item.name+' · '+error.message);continue;}
  if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
  next.items.push({...item,spokenText:L.narration(item)});next.audio[L.key(item)]=a.blob;
  await commitAreas([...savedAreas.filter(area=>area.id!==id),snapshot()]);if(isRoute)selectRoute(id);
  $('savedStatus').textContent=`${next.items.length} of ${items.length} saved on this phone.`;
  log((phoneMode()?'Saved text: ':'Downloaded ')+item.name+' · '+a.seconds.toFixed(1)+' seconds');
 }
 if(!next.items.length)throw Error('No new audio could be saved.');
 next.partial=failures.length>0;
 await commitAreas([...savedAreas.filter(area=>area.id!==id),failures.length?snapshot():next]);
 buffers.clear();preparedItems.clear();rebuild();saved();
 $('savedStatus').textContent+=` ${next.items.length} of ${items.length} selected places saved.`+(available.length<downloadCount?` Only ${available.length} suitable places were available for the requested ${downloadCount}.`:'')+(failures.length?` ${failures.length} failed; completed downloads and older clips were kept.`:'');
 log('Offline area saved: '+next.items.length+' clips.');
 }catch(error){$('savedStatus').textContent=(controller.signal.aborted?'Download cancelled or timed out.':error.message)+' Completed downloads and previous saved clips remain available.';log('Preparation stopped: '+error.message);}
 finally{clearTimeout(timer);downloadController=null;preparing=false;renderHistory();$('testVoice').disabled=false;$('testAutomatic').disabled=false;$('prepare').disabled=false;$('start').disabled=false;$('forget').disabled=false;$('cancelPrepare').disabled=true;}
 };
 $('cancelPrepare').onclick=()=>downloadController?.abort();
 $('forget').onclick=async()=>{if(running||preparing||starting||!savedLoaded)return;preparing=true;renderHistory();try{nativePlayer.stop({release:true});await storage('delete');useAreas([]);buffers.clear();preparedItems.clear();rebuild();saved();log('Saved trip deleted.');}catch{status('Saved trip could not be deleted.');}finally{preparing=false;renderHistory();}};
 function prime(){try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}}
 async function decoded(item,blob){
 const key=L.key(item);if(buffers.has(key))return buffers.get(key);if(!blob?.size)throw Error('The audio clip is empty.');
 buffers.set(key,blob);preparedItems.set(key,item);
 while(buffers.size>10||[...buffers.values()].reduce((sum,b)=>sum+b.size,0)>24*1024*1024){const oldest=buffers.keys().next().value;buffers.delete(oldest);preparedItems.delete(oldest);}
 rebuild();return blob;
 }
 let candidates=[];
 const AHEAD_CLIPS=3;
 let aheadJob=null;
 const audioRetries=new Map();
 const audioReady=item=>phoneMode()?!!globalThis.DiscoverNarrator.get().voice:!!((buffers.get(L.key(item))&&!buffers.get(L.key(item)).phoneText)||(trip.audio[L.key(item)]&&!trip.audio[L.key(item)].phoneText));
 const audioEligible=item=>audioReady(item)||Date.now()>=(audioRetries.get(L.key(item))||0);
 function aheadPlaces(){
  if(!fix||Date.now()-fix.time>10000||!movement)return [];
  return candidates.filter(item=>history.check(item).allowed&&(!source||L.key(source.item)!==L.key(item)))
   .map(item=>L.approaching(item,fix,movement,played,Math.max(5000,L.PLAYBACK_METRES+500))).filter(Boolean)
   .sort((a,b)=>a.metres-b.metres).slice(0,AHEAD_CLIPS).map(approach=>approach.item);
 }
 // One session-owned download at a time. Selection changes detach a waiter;
 // they must not cancel speech generation already in progress on the server.
 function startAudioJob(item,id){
  const controller=new AbortController(),job={key:L.key(item),item,controller,task:null,timedOut:false};aheadJob=job;
  const timer=setTimeout(()=>{job.timedOut=true;controller.abort();},190000);
  renderAhead();
  log('Preparing audio buffer: '+item.name);
  job.task=audio(item,controller.signal).then(async result=>{
   if(!running||id!==epoch||controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
   await decoded(item,result.blob);audioRetries.delete(job.key);
   log('Buffered audio ready: '+item.name+' · '+result.seconds.toFixed(1)+' seconds');
   return result;
  });
  job.task.catch(error=>{
   if(running&&id===epoch&&(!controller.signal.aborted||job.timedOut)){audioRetries.set(job.key,Date.now()+30000);log('Audio buffer waiting for connection: '+item.name+' · '+error.message);}
  }).finally(()=>{
   clearTimeout(timer);
   if(aheadJob===job){aheadJob=null;if(running&&id===epoch)evaluate();}
  });
  return job;
 }
 function waitForAudio(job,signal){
  return new Promise((resolve,reject)=>{
   const abort=()=>reject(new DOMException('Selection changed','AbortError'));
   if(signal.aborted){abort();return;}
   signal.addEventListener('abort',abort,{once:true});
   job.task.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
 }
 function renderAhead(){
  const items=running&&!parkedCheck?aheadPlaces():[];
  const job=aheadJob?.controller.signal.aborted?null:aheadJob;
  const ready=items.filter(audioReady).length;
  $('ahead').textContent=ready+' ready · '+items.length+(items.length===1?' place':' places')+' ahead (up to '+AHEAD_CLIPS+')';
  const rows=items.map(item=>{
   const row=document.createElement('li');
   const state=audioReady(item)?(phoneMode()?'Text ready to speak':'Ready'):job?.key===L.key(item)?'Downloading':
    navigator.onLine===false?'Needs signal':audioEligible(item)?'Waiting to download':'Waiting to retry';
   row.textContent=item.name+' — '+state;
   return row;
  });
  if(job&&!items.some(item=>L.key(item)===job.key)){
   const row=document.createElement('li');
   row.textContent='Finishing download for '+job.item.name;
   rows.push(row);
  }
  $('aheadPlaces').replaceChildren(...rows);
 }
 function fillAhead(){
  if(!running||parkedCheck||aheadJob||audioBusy||navigator.onLine===false)return;
  const item=aheadPlaces().find(item=>!audioReady(item)&&audioEligible(item));
  if(item)startAudioJob(item,epoch);
 }

 async function refreshGuide(current,id){
 if((routeArea()&&!flexibleRoute())||guideBusy||navigator.onLine===false||Date.now()<guideRetryAt)return;
 if(lastSearch&&Date.now()-lastSearchTime<90000)return;
 if(lastSearch&&L.distance(lastSearch,current)<1200)return;
 guideBusy=true;const controller=guideController=new AbortController(),timer=timeout(controller,125000);lastSearchTime=Date.now();const started=performance.now();
 try{await guide({lat:Number(current.lat.toFixed(3)),lon:Number(current.lon.toFixed(3))},controller.signal,g=>{if(!running||id!==epoch)return;nearbyItems=g.items;rebuild();evaluate();});if(running&&id===epoch){lastSearch=current;log('Nearby guide prepared in '+((performance.now()-started)/1000).toFixed(1)+' seconds.');}}
 catch(error){if(running&&id===epoch){guideRetryAt=Date.now()+60000;log('Nearby guide unavailable; using saved places. '+error.message);}}
 finally{clearTimeout(timer);if(guideController===controller){guideBusy=false;guideController=null;}}
 }
 async function prepareCandidate(item,id){
 audioBusy=true;let timedOut=false;const key=L.key(item),controller=audioController=new AbortController(),timer=setTimeout(()=>{timedOut=true;controller.abort();},190000);
 const current=()=>id===epoch&&running&&pending===item&&!controller.signal.aborted;
 try{
  while(current()&&!audioReady(item)){
   if(navigator.onLine===false)throw Error('No saved audio for this place.');
   const job=aheadJob||startAudioJob(item,id);
   try{await waitForAudio(job,controller.signal);}catch(error){if(job.key===key||controller.signal.aborted)throw error;}
   if(!current())return;
   // The shared job's cleanup runs after its waiters; let it release the slot.
   if(aheadJob===job)aheadJob=null;
  }
  if(!current())return;
  buffer=phoneMode()?textClip(spokenText(item)):buffers.get(key)||await decoded(item,trip.audio[key]);
  if(!current())return;
  $('timing').textContent=phoneMode()?'Text ready · phone voice, no server audio preparation':trip.audio[key]?'Ready · saved on this phone':'Ready · prepared earlier this session';
  log((phoneMode()?'Phone narration ready: ':'Reusing prepared audio: ')+item.name);$('play').disabled=false;evaluate();
 }catch(error){
  if(id===epoch&&running&&pending===item&&(!controller.signal.aborted||timedOut)){
   log('Audio unavailable: '+item.name+' · '+(timedOut?'Preparation timed out':error.message));audioRetries.set(key,Date.now()+30000);pending=null;buffer=null;status('Waiting for downloaded audio or a connection.');
  }
 }finally{clearTimeout(timer);if(audioController===controller){audioBusy=false;audioController=null;if(running&&id===epoch)evaluate();}}
 }

 function renderHistory(){
  globalThis.DiscoverNarrator?.setLocked(running||starting||preparing);
  renderRouteControls();
  renderSavedAreas();
  if(distanceChoice)distanceChoice.disabled=running||starting;
  const snapshot=history.snapshot();$('skipFamiliar').checked=snapshot.skipFamiliar;$('skipFamiliar').disabled=running||preparing||starting;$('resetHistory').disabled=running||preparing||starting;$('historyList').replaceChildren();
  $('historyStatus').textContent=snapshot.places.length+' places remembered on this browser. Each plays at most once per local calendar day.';
  for(const entry of snapshot.places){const row=document.createElement('p'),label=document.createElement('span'),button=document.createElement('button');label.textContent=entry.name+' · '+entry.count+' plays · last '+entry.lastDay+(entry.allowOnce?' · one replay allowed':'')+' ';button.type='button';button.className='secondary';button.textContent='Hear this place again';button.disabled=running||preparing||starting;button.onclick=()=>replayPlace(entry.key);row.append(label,button);$('historyList').append(row);}
 }
 function replayPlace(key){
  if(running||preparing)return;history.allowOnce(key);for(const item of [...trip.items,...arrivalItems,...nearbyItems])if(history.key(item)===key)played.delete(L.key(item));renderHistory();
  const item=[...trip.items,...arrivalItems,...nearbyItems].find(i=>history.key(i)===key&&(i.kind!=='arrival'||currentArrival(i))&&audioReady(i));
  if(!item){status('One replay is allowed when this place is next available and you pass within '+L.PLAYBACK_METRES+' metres.');return;}
  nativePlayer.stop();prime();running=true;parkedCheck=true;historyReplay=item;++epoch;source=null;pending=item;buffer=phoneMode()?textClip(spokenText(item)):buffers.get(L.key(item))||trip.audio[L.key(item)];lastEnd=-Infinity;retryAt=0;
  $('start').disabled=true;$('stop').disabled=false;$('prepare').disabled=true;$('testVoice').disabled=true;$('testAutomatic').disabled=true;$('forget').disabled=true;renderHistory();log('Listener requested a replay: '+item.name);play(true);
 }
 $('skipFamiliar').onchange=()=>{if(running||preparing)return;history.setSkipFamiliar($('skipFamiliar').checked);renderHistory();};
 $('resetHistory').onclick=()=>{if(running||preparing)return;history.clear();played.clear();latchedPlaces.clear();closestDistances.clear();renderHistory();status('Listening history reset. Places may play again on the next journey.');log('Listener reset listening history.');};
 function withStoryLength(item,opening){return globalThis.DiscoverNarrator?.fullStory?.()?L.fullStory(item,opening):opening;}
 function spokenText(item){
  if(running&&!parkedCheck&&item.romanRoad?.line&&L.followingRomanRoad(item.romanRoad.line,fix))return withStoryLength(item,'You’re following the line of a Roman road. '+item.reason);
  const savedItem=trip.items.find(saved=>L.key(saved)===L.key(item));
  const place=savedItem?{...savedItem,...item}:item;return withStoryLength(place,L.narration(place));
 }
 function renderMore(){
  $('moreStory').hidden=!lastPlayedPlace||running||starting;
  $('morePlace').textContent=lastPlayedPlace?.name||'';
 }
 function rememberPlayedPlace(item){
  lastPlayedPlace=item;
  $('moreText').textContent='';
  $('moreStatus').textContent='';
  $('moreListen').hidden=true;
 }
 $('tellMore').onclick=()=>{
  if(running||starting||preparing||!lastPlayedPlace)return;
  const item=lastPlayedPlace;
  const text=L.followUp(item,spokenText(item));
  $('moreText').textContent=text;
  $('moreListen').hidden=!text;
  $('moreStatus').textContent=text?'':'The source has no further distinct details for this place.';
 };
 $('moreCancel').onclick=()=>downloadController?.abort();
 $('moreListen').onclick=async()=>{
  const text=$('moreText').textContent;
  if(running||starting||preparing||!lastPlayedPlace||!text)return;
  if(navigator.onLine===false){
   $('moreStatus').textContent='The extra details are ready to read. Reconnect to listen.';
   return;
  }
  preparing=true;
  const controller=downloadController=new AbortController();
  const timer=timeout(controller,190000);
  prime();
  $('moreListen').disabled=true;
  $('start').disabled=true;
  $('moreCancel').hidden=false;
  $('moreStatus').textContent='Preparing the extra audio…';
  try{
   const result=await audio(lastPlayedPlace,controller.signal,text);
   if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
   $('previewLabel').hidden=false;
   $('previewLabel').textContent='Tell me more audio:';
   $('moreStatus').textContent='Playing the extra details.';
   nativePlayer.play(result.blob,{
    onEnd:()=>{$('moreStatus').textContent='Extra details finished.';},
    onError:()=>{$('moreStatus').textContent='Audio could not play. The extra details are ready to read.';},
    onPaused:()=>{$('moreStatus').textContent='Audio paused. Use the audio controls above to resume.';}
   });
  }catch(error){
   $('moreStatus').textContent=controller.signal.aborted?'Audio preparation stopped. The extra details are ready to read.':'Audio could not be prepared. The extra details are ready to read.';
  }finally{
   clearTimeout(timer);
   downloadController=null;
   preparing=false;
   $('moreListen').disabled=false;
   $('start').disabled=false;
   $('moreCancel').hidden=true;
  }
 };
 function show(item){$('arrivalReview').textContent=item.kind==='arrival'?'Source checked '+new Date(item.checkedAt).toLocaleDateString('en-GB')+' · annual review after '+new Date(item.reviewAfter).toLocaleDateString('en-GB')+'.':'';$('placeName').textContent=item.collection?item.name+' · '+item.period+' · '+item.placeType:item.name;$('placeText').textContent=spokenText(item);$('source').replaceChildren();for(const source of item.sources||[item.source]){if(!/^https:\/\//.test(source?.url||''))continue;const a=document.createElement('a');a.href=source.url;a.textContent='Source: '+(source.title||item.name)+' ↗ ';a.target='_blank';a.rel='noopener';$('source').append(a);}}
 function play(manual=false){
  if(!running)return;if(source){if(manual)nativePlayer.resume();return;}if(!buffer||!pending)return;
  if(!parkedCheck&&!history.check(pending).allowed){const reason=history.check(pending).reason;waiting(reason,'Skipping '+pending.name+': '+reason+'. Use Hear this place again while parked to allow a replay.');pending=null;buffer=null;$('play').disabled=true;return;}
  if(!manual&&!parkedCheck){
   if(!fix||Date.now()-fix.time>10000||pace==='detecting'||(pace==='walking'&&fix.accuracy>35))return;
   if(pending.romanRoad?.line){if(!L.followingRomanRoad(pending.romanRoad.line,fix))return;}
   else if(L.distance(fix,pending.coord)>hearingRadius()||L.movingAway(pending,fix,movement))return;
  }
  if(!manual&&!parkedCheck&&!isLatched(pending)&&(!fix||Date.now()-fix.time>10000||!L.approaching(pending,fix,movement,played)?.trigger))return;
  const item=pending,clip=phoneMode()?textClip(spokenText(item)):buffer,id=epoch,token=source={item};prime();show(item);$('play').disabled=false;$('previewLabel').hidden=false;$('previewLabel').textContent='Journey narration · '+(globalThis.DiscoverNarrator?.get().name||'Narrator');
  const distanceLabel=!manual&&!parkedCheck?' · '+Math.round(L.distance(fix,item.coord))+' m from reference point':'';
  log((manual?'Manual playback requested: ':'Automatic playback requested: ')+item.name+distanceLabel);status('Starting the audio player for '+item.name+'…');
  nativePlayer.play(clip,{
   onProgress(){if(!running||id!==epoch||source!==token)return;played.add(L.key(item));latchedPlaces.delete(L.key(item));closestDistances.delete(L.key(item));const heard=historyReplay||(!parkedCheck?item:null);if(heard){if(!parkedCheck)rememberPlayedPlace(heard);history.record(heard);historyReplay=null;renderHistory();}pending=null;buffer=null;$('play').disabled=true;$('decision').textContent='Player clock advancing';status('Audio player active: '+item.name+'. Sound at the phone/car output is not verified.');lastWaiting='';renderAhead();},
   onEnd(){if(id!==epoch||source!==token)return;source=null;lastEnd=Date.now();$('play').disabled=true;if(parkedCheck){stop('Parked automatic check finished. Only proceed if you heard the clip.');}else if(running){status('Clip finished in the player. Looking ahead for another place.');evaluate();}},
   onPaused(){if(id!==epoch||source!==token)return;$('play').disabled=false;waiting('Audio paused or interrupted','Stop safely and tap Play prepared clip to resume.');},
   onError(message){if(id!==epoch||source!==token)return;source=null;played.delete(L.key(item));pending=item;buffer=clip;$('play').disabled=false;retryAt=Date.now()+30000;waiting('Audio player needs a tap',message);}
  });
 }
 function latchNearby(){
  if(parkedCheck||!fix||Date.now()-fix.time>10000)return;
  for(const item of L.places([...candidates,...(pending?[pending]:[])])){
   const k=L.key(item);if(latchedPlaces.has(k)||!history.check(item).allowed||played.has(L.key(item)))continue;
   const approach=L.approaching(item,fix,movement,played);if(approach?.trigger){latchedPlaces.set(k,item);closestDistances.set(k,approach.metres);log('Queued after entering '+hearingRadius()+' m: '+item.name+' · '+Math.round(approach.metres)+' m. Queued while ahead; a turn away will discard it.');}
  }
 }
 function dropPlacesBehind(){
  if(parkedCheck||!fix||Date.now()-fix.time>10000)return;
  for(const item of L.places([...latchedPlaces.values(),...(pending?[pending]:[])])){
   if(item.romanRoad?.line&&L.followingRomanRoad(item.romanRoad.line,fix))continue;
   const key=L.key(item),metres=L.distance(fix,item.coord),closest=Math.min(closestDistances.get(key)??metres,metres);closestDistances.set(key,closest);
   if(!L.movingAway(item,fix,movement)&&metres<=closest+Math.max(100,fix.accuracy*2))continue;
   latchedPlaces.delete(key);closestDistances.delete(key);log('Discarding unplayed '+item.name+': moving away. Looking ahead instead.');
   if(pending&&L.key(pending)===key){audioController?.abort();audioController=null;audioBusy=false;pending=null;buffer=null;retryAt=0;$('play').disabled=true;if(!source){$('next').textContent='Looking ahead';$('timing').textContent='Finding the next place ahead';$('placeName').textContent='';$('placeText').textContent='';$('source').replaceChildren();$('arrivalReview').textContent='';}}
  }
 }
 const isLatched=item=>!!item&&latchedPlaces.has(L.key(item));
 function evaluate(){
  if(!parkedCheck&&routeArea()&&!flexibleRoute()&&fix&&legacyRoute&&JR.project(fix,legacyRoute.coordinates).metres>1000){if(!source){latchedPlaces.clear();pending=null;buffer=null;waiting('Away from saved route','You are more than 1 km from the saved road route. Saved route narration will resume when you return. There is no automatic rerouting.');}return;}

 if(!running)return;
 if(pending?.romanRoad?.line&&!parkedCheck&&!L.followingRomanRoad(pending.romanRoad.line,fix)){
  latchedPlaces.delete(L.key(pending));audioController?.abort();audioController=null;audioBusy=false;pending=null;buffer=null;
 }
 for(const [key,item] of latchedPlaces)if(item.romanRoad?.line&&!L.followingRomanRoad(item.romanRoad.line,fix))latchedPlaces.delete(key);
 renderNearbyPlaces();dropPlacesBehind();latchNearby();renderAhead();if(source){fillAhead();return;}
 for(const [key,item]of latchedPlaces)if(played.has(L.key(item))||!history.check(item).allowed)latchedPlaces.delete(key);
 const queued=[...latchedPlaces.values()].filter(item=>audioEligible(item)&&(navigator.onLine!==false||audioReady(item))).sort((a,b)=>fix?L.distance(fix,a.coord)-L.distance(fix,b.coord):0)[0];
 const fresh=fix&&Date.now()-fix.time<=10000;
 if(!fresh){waiting('Fresh GPS needed','Waiting for fresh GPS before choosing or starting another place.');return;}
 const available=candidates.filter(item=>audioEligible(item)&&(navigator.onLine!==false||audioReady(item)));
 const eligible=available.filter(i=>history.check(i).allowed);
 if(pending&&!history.check(pending).allowed){audioController?.abort();audioController=null;audioBusy=false;pending=null;buffer=null;$('play').disabled=true;}
 const best=queued?{item:queued,trigger:true,latched:true}:L.choose(eligible,fix,movement,played);
 if(pending&&best?.trigger&&L.key(best.item)!==L.key(pending)&&(!isLatched(pending)||(fix&&L.distance(fix,best.item.coord)<=hearingRadius()&&(L.distance(fix,pending.coord)>hearingRadius()||(L.distance(fix,best.item.coord)+75<L.distance(fix,pending.coord)))))){
  log('Switching from '+pending.name+' to nearer queued '+best.item.name+'.');audioController?.abort();audioController=null;audioBusy=false;pending=null;buffer=null;retryAt=0;$('play').disabled=true;
 }
 if(pending&&Date.now()<retryAt)return;
 if(pending){const locked=isLatched(pending),approach=locked?{item:pending,metres:fix?L.distance(fix,pending.coord):0,trigger:L.distance(fix,pending.coord)<=hearingRadius(),latched:true}:L.approaching(pending,fix,movement,played,Math.max(5000,hearingRadius()+500));
  if(!approach){closestDistances.delete(L.key(pending));audioController?.abort();pending=null;buffer=null;$('play').disabled=true;}
  else{$('next').textContent=locked?pending.name+' · queued from your '+hearingRadius()+' m approach':nextLabel(approach);if(buffer){fillAhead();if(!approach.trigger)waiting('Outside '+hearingRadius()+' m playback area','Audio is ready for '+pending.name+' · '+Math.round(approach.metres)+' m from the reference point. It will queue when you enter '+hearingRadius()+' m.');else if(Date.now()-lastEnd<20000)waiting('Gap between clips','This place is queued. Waiting for the gap between clips; turning away will discard it.');else play();}else $('decision').textContent=locked?'Place queued; preparing audio':'Preparing voice ahead';return;}}
 if(audioBusy||Date.now()<retryAt)return;
 if(Date.now()-lastEnd<20000){fillAhead();return;}
 const next=best;if(!next){fillAhead();const suppressed=L.choose(available,fix,movement,new Set());if(suppressed&&!history.check(suppressed.item).allowed){const why=history.check(suppressed.item).reason;$('next').textContent=suppressed.item.name+' · '+why;waiting(why,'Skipping '+suppressed.item.name+': '+why+'.');return;}$('next').textContent='No suitable place ahead';waiting(navigator.onLine===false?'No downloaded place in range':!movement?'Direction not established':'No place in range',navigator.onLine===false?'No saved place in range. GPS is working; download the arrival introduction before leaving.':!movement?'Waiting for a clear direction for landmarks. A clear direction is needed for all automatic narration.':'Looking ahead for a nearby place or arrival introduction.');return;}
 pending=next.item;buffer=null;show(pending);$('next').textContent=next.latched?pending.name+' · queued from your '+hearingRadius()+' m approach':nextLabel(next);$('timing').textContent='Preparing ahead…';status('Preparing '+pending.name+'.');prepareCandidate(pending,epoch);
 }
 function position(p,id){if(!running||id!==epoch)return;const c=p.coords,current={lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,speed:c.speed,heading:c.heading,time:p.timestamp};$('accuracy').textContent=Number.isFinite(c.accuracy)?'±'+Math.round(c.accuracy)+' m':'Unavailable';if(Date.now()-current.time>10000||current.time>Date.now()+5000||!L.valid(current)||!Number.isFinite(current.accuracy)||current.accuracy>75){fix=null;movement=null;renderAhead();renderNearbyPlaces();waiting('GPS accuracy or age','Waiting for a fresh GPS fix accurate to about 75 metres or better.');return;}
 if(roadFix&&current.time-roadFix.time<=15000)current.previousRoadFix=roadFix;
 if(!roadFix||current.time-roadFix.time>15000||L.distance(roadFix,current)>=25){roadFix={lat:current.lat,lon:current.lon,time:current.time,accuracy:current.accuracy};}
 const nextPace=detectPace(current);
 if(nextPace!==pace){
  pace=nextPace;latchedPlaces.clear();closestDistances.clear();
  log('Detected '+pace+' · listening within '+hearingRadius()+' m.');
 }
 fix=current;movement=L.motion(current,lastGood,lastHeading);if(movement&&!movement.stationary)lastHeading=movement.heading;if(!lastGood||L.distance(lastGood,current)>Math.max(12,current.accuracy,lastGood.accuracy)||current.time-lastGood.time>30000)lastGood=current;
 if(pace==='walking'&&!movement)movement={speed:0,heading:lastHeading,stationary:true};
 if(movement)movement.mode=pace;
 const paceLabel=pace==='detecting'?'Detecting pace':pace==='walking'?'Walking or slow traffic · 35 m':'Driving · '+radiusLabel(hearingRadius());
 $('speed').textContent=paceLabel+' · '+(movement?(movement.stationary?(Number.isFinite(movement.heading)?'0 mph · last travel direction held':'Paused or waiting for direction'):Math.round(movement.speed*2.23694)+' mph'):'Waiting for movement');refreshGuide(current,id);refreshArrivals(current,id);evaluate();}
 async function startTracking(){if(running||preparing)return;detectPace=L.createPaceDetector();pace='detecting';$('journeyLive').open=true;if(!navigator.geolocation){status('Location is unavailable in this browser.');return;}try{prime();}catch(error){status(error.message);return;}nativePlayer.stop();$('savedPreview').hidden=true;$('previewLabel').hidden=true;running=true;renderHistory();const id=++epoch;played.clear();latchedPlaces.clear();closestDistances.clear();pending=null;buffer=null;lastHeading=null;lastGood=null;roadFix=null;fix=null;movement=null;lastSearch=null;lastSearchTime=0;lastEnd=-Infinity;retryAt=0;arrivalRetry=0;lastArrivalSearch=null;lastArrivalTime=0;guideRetryAt=0;audioRetries.clear();nearbyItems=[];rebuild();renderNearbyPlaces();$('start').disabled=true;$('stop').disabled=false;$('prepare').disabled=true;$('testVoice').disabled=true;$('testAutomatic').disabled=true;$('forget').disabled=true;status('Waiting for precise location permission…');log('V20 · up to 3 clips ahead · '+L.PLAYBACK_METRES+' m forward selection · Driving session started · '+(navigator.onLine===false?'offline':'online'));shell().catch(error=>{$('offlineStatus').textContent=error.message});try{navigator.wakeLock?.request('screen').then(lock=>{if(running&&id===epoch)wakeLock=lock;else lock.release();}).catch(()=>{});}catch{}watch=navigator.geolocation.watchPosition(p=>position(p,id),error=>{if(id!==epoch)return;fix=null;movement=null;renderAhead();renderNearbyPlaces();status('Location unavailable: '+(error.code===1?'allow precise location in your browser settings.':'waiting for GPS.'));log('GPS error '+error.code);},{enableHighAccuracy:true,maximumAge:0,timeout:15000});staleTimer=setInterval(()=>{if(running){if(fix&&Date.now()-fix.time>10000){movement=null;renderAhead();renderNearbyPlaces();if(!source&&!latchedPlaces.size)waiting('GPS fix is old','GPS fix is old. Waiting before selecting another place.');}if(latchedPlaces.size)evaluate();}},2000);}
 function stop(message='Journey stopped.'){clearTimeout(parkedTimer);parkedTimer=null;parkedCheck=false;historyReplay=null;latchedPlaces.clear();closestDistances.clear();starting=false;running=false;aheadJob?.controller.abort();aheadJob=null;lastHeading=null;downloadController?.abort();renderHistory();epoch++;if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;clearInterval(staleTimer);guideController?.abort();audioController?.abort();arrivalController?.abort();arrivalController=null;arrivalBusy=false;guideController=null;audioController=null;guideBusy=false;audioBusy=false;source=null;nativePlayer.stop();pending=null;buffer=null;$('play').disabled=true;wakeLock?.release().catch(()=>{});wakeLock=null;$('start').disabled=false;$('start').textContent='Start journey with sound';$('stop').disabled=true;$('prepare').disabled=false;$('testVoice').disabled=false;$('testAutomatic').disabled=false;$('forget').disabled=false;$('decision').textContent='Stopped';renderAhead();renderNearbyPlaces();renderMore();status(message);log(message);}
 function start(){
  log('Start tapped · '+(globalThis.DiscoverNarrator?.get().name||'Narrator'));if(running||preparing||starting){log('Start blocked: another session or download is active.');status('Wait for preparation to finish, or cancel it, before starting.');return;}if(phoneMode()&&!globalThis.DiscoverNarrator.get().voice){status('Choose an available phone voice and preview it before starting.');return;}if(!navigator.geolocation){status('Location is unavailable in this browser.');return;}
  starting=true;renderMore();const id=++epoch;prime();$('start').disabled=true;$('stop').disabled=false;$('prepare').disabled=true;$('testVoice').disabled=true;$('testAutomatic').disabled=true;$('forget').disabled=true;renderHistory();$('previewLabel').hidden=false;$('previewLabel').textContent='Journey sound';status('You should hear a short sound confirmation. GPS starts when it finishes. Stay parked if you hear nothing.');log('V20 Start tapped: '+(phoneMode()?'phone voice confirmation':'local chime')+' requested directly from the button gesture.');
  nativePlayer.play(phoneMode()?textClip('Your journey is ready.'):L.startChime(),{onProgress(){if(id===epoch&&starting)status('Sound confirmation is playing. Stay parked if you cannot hear it.');},onEnd(){if(id!==epoch||!starting)return;starting=false;log('Sound confirmation finished; starting GPS automatically.');startTracking();},onPaused(){if(id===epoch&&starting)status('Startup was paused. Stop, then tap Start journey again while parked.');},onError(message){if(id!==epoch||!starting)return;starting=false;stop('Sound could not start: '+message);}});
 }
 $('start').onclick=start;$('stop').onclick=()=>stop();$('play').onclick=()=>{prime();play(true);};
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||starting))stop('Test paused because the page was hidden. Tap Start when safely parked to resume.');});
 window.addEventListener('pagehide',()=>{downloadController?.abort();if(running||starting)stop();});window.addEventListener('online',()=>{connection();retryAt=0;guideRetryAt=0;audioRetries.clear();lastSearch=null;evaluate();});window.addEventListener('offline',()=>{connection();aheadJob?.controller.abort();if(running&&!source&&!buffer){audioController?.abort();audioController=null;audioBusy=false;pending=null;}evaluate();});
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(events.join('\n'));$('copy').textContent='Copied';}catch{$('copy').textContent='Select and copy the results below';}};

 async function refreshArrivals(current,id){
  if((routeArea()&&!flexibleRoute())||arrivalBusy||navigator.onLine===false||Date.now()<arrivalRetry)return;
  if(lastArrivalSearch&&(Date.now()-lastArrivalTime<60000||L.distance(lastArrivalSearch,current)<1000))return;
  arrivalBusy=true;const controller=arrivalController=new AbortController(),timer=timeout(controller,35000);lastArrivalTime=Date.now();
  try{const result=await json('/api/arrivals',{lat:Number(current.lat.toFixed(3)),lon:Number(current.lon.toFixed(3)),known:arrivalItems.filter(i=>i.profileVersion===5&&currentArrival(i)).map(i=>i.pageId)},controller.signal);if(!running||id!==epoch)return;lastArrivalSearch=current;const merged=new Map(arrivalItems.filter(currentArrival).map(i=>[i.id,i]));for(const i of result.items||[])if(currentArrival(i))merged.set(i.id,i);arrivalItems=[...merged.values()].slice(-32);storage('put',arrivalItems,'arrivals').catch(()=>{});rebuild();if(result.items?.length)log('Arrival introductions ready: '+result.items.map(i=>i.placeName).join(', ')+'. Annual source review when used.');evaluate();}
  catch(error){if(running&&id===epoch){arrivalRetry=Date.now()+60000;log('Arrival lookup unavailable: '+error.message+' Using saved introductions where available.');}}
  finally{clearTimeout(timer);if(arrivalController===controller){arrivalBusy=false;arrivalController=null;}}
 }
 $('testVoice').onclick=async()=>{
  if(running||preparing)return;if(phoneMode()){$('narratorPreview').onclick();return;}prime();preparing=true;renderHistory();$('testVoice').disabled=true;$('testAutomatic').disabled=true;$('prepare').disabled=true;$('start').disabled=true;const controller=downloadController=new AbortController(),timer=timeout(controller,190000);$('cancelPrepare').disabled=false;status('Preparing the selected narrator…');
  try{const result=await audio({kind:'arrival',reason:'Discover Places is ready. The Crescent opened in October 2020. You are 400 metres away.'},controller.signal);voiceCheckBlob=result.blob;$('previewLabel').hidden=false;$('previewLabel').textContent='Selected voice check:';nativePlayer.play(result.blob,{onError:message=>status(message),onProgress:()=>status('The preview player is active. When finished, use Start journey with sound; no separate confirmation is needed.')});status('Voice preview requested. Check that you can hear it before starting.');log('Selected voice check prepared in '+result.seconds.toFixed(1)+' seconds. Native media player; audibility not yet confirmed.');}
  catch(error){status('Voice check failed: '+error.message);log('Voice check failed: '+error.message);}
  finally{clearTimeout(timer);downloadController=null;preparing=false;renderHistory();$('testVoice').disabled=false;$('testAutomatic').disabled=false;$('prepare').disabled=false;$('start').disabled=false;$('cancelPrepare').disabled=true;}
 };
 $('testAutomatic').onclick=()=>{
  if(running||preparing||starting)return;
  const savedItem=trip.items.find(i=>(phoneMode()||trip.audio[L.key(i)]&&!trip.audio[L.key(i)].phoneText)&&(i.kind!=='arrival'||currentArrival(i))),clip=savedItem?(phoneMode()?textClip(spokenText(savedItem)):trip.audio[L.key(savedItem)]):voiceCheckBlob;
  if(!clip){status('Prepare a saved trip or preview your selected voice first, then try this parked check.');return;}
  nativePlayer.stop();prime();running=true;parkedCheck=true;historyReplay=null;renderHistory();++epoch;played.clear();latchedPlaces.clear();closestDistances.clear();source=null;pending={...(savedItem||{}),id:'parked-automatic-check',kind:'arrival',name:'Parked check: '+(savedItem?.name||'Selected narrator'),reason:savedItem?.reason||'Selected voice automatic playback check',coord:savedItem?.coord||{lat:0,lon:0},arrivalRadiusM:100,prepareRadiusM:500};buffer=clip;movement=null;lastEnd=-Infinity;retryAt=0;
  $('start').disabled=true;$('stop').disabled=false;$('prepare').disabled=true;$('testVoice').disabled=true;$('testAutomatic').disabled=true;$('forget').disabled=true;$('play').disabled=true;
  log('Parked automatic check: simulated arrival only; GPS tracking is off. A saved clip will be requested in 5 seconds without another tap.');status('Remain parked. The saved clip should start automatically in 5 seconds.');$('decision').textContent='Parked automatic check countdown';
  parkedTimer=setTimeout(()=>{parkedTimer=null;if(!running||!parkedCheck)return;fix={...pending.coord,accuracy:1,time:Date.now(),speed:0,heading:null};play();},5000);
 };

 storage('get',undefined,'arrivals').then(value=>{if(Array.isArray(value))arrivalItems=value.filter(currentArrival).slice(-32);if(running){rebuild();evaluate();}}).catch(()=>{});

 storage('get').then(value=>{if(value?.version===2&&Array.isArray(value.areas))useAreas(value.areas);else if(value?.items&&value?.audio){useAreas(value.items.length?[{...value,id:areaId(value.label)}]:[]);if(value.welcomeAudio)voiceCheckBlob=value.welcomeAudio;}savedLoaded=true;saved();}).catch(()=>{$('savedStatus').textContent='This browser cannot save an offline trip. Online journeys are still available.';}).finally(()=>{renderHistory();if(!preparing&&!running)$('start').disabled=false;});connection();renderHistory();renderRoutePreview();
})();



