'use strict';
const places=require('./us-visitor-sights.json');
const P=require('./explore-policy');

function visitorSights(location,radiusKm){
 const title=(location.title||location.label||'').trim().toLowerCase();
 const matches=[];
 for(const [code,[area,rows]] of Object.entries(places)){
  const parkName=area.toLowerCase();
  const parkGuide=location.mode==='area'&&
   (title===parkName||(/ national park$/.test(parkName)&&title===parkName.replace(/ national park$/,'')))&&
   !code.endsWith('-local');
  for(const [name,lat,lon,path,reason,credit] of rows){
   const coord={lat,lon},distanceKm=P.distanceKm(location,coord);
   // Only a named park guide can include associated sights beyond the normal local radius.
   if(distanceKm>(parkGuide?180:radiusKm))continue;
   const url=path.startsWith('https://')?path:'https://www.nps.gov/places/'+path;
   matches.push({id:'us-sight-'+url,name,title:name,coord,distanceKm:Number(distanceKm.toFixed(2)),
    reason,background:reason,section:'attractions',displayCategory:'attractions',theme:P.themeOf(name,reason),
    parkGuide,subject:parkGuide?'Park sight · '+area:'Visitor sight · '+area,
    source:{kind:'heritage',title:credit||'National Park Service',url},selectionBasis:'source'});
  }
 }
 return matches.sort((a,b)=>Number(b.parkGuide)-Number(a.parkGuide)||a.distanceKm-b.distanceKm).slice(0,16);
}
module.exports={visitorSights};
