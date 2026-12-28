export const forestConfig={
 id:'forest',name:'巨木森林',series:'forest',
 legs:[[260],[65,90],[275],[52,112],[66],[45,-74],[48,52],[196],[55,90],[43,-109],[43,109],['toX',66],[66,90],['toZ',0]],
 halfWidth:8,rail:14,widen:[],hills:[],profile:[[15,139,14],[146,196,-4.6],[625,818,12],[907,1115,-15],[1190,1350,-6.4]],
 runs:[[28,146],[380,555],[895,1050]],arch:17,resetSpacing:12,checkpoints:[.22,.49,.74],mills:[],obstacles:[],boxRows:[63,253,381,650,861,1010,1220,1400],
 devices:[{kind:'pad',s:131,x:4,w:6},{kind:'cliff',s:145,x:4,w:6},{kind:'spring',s:420,x:4,w:6},{kind:'pad',s:490,x:4,w:7,upper:true},{kind:'pad',s:933,x:0,w:9}],
 strips:[{start:139,end:196,lo:-14,hi:0,surface:'roots'},{start:455,end:552,lo:-14,hi:14,surface:'roots'}]
}
export const deck=s=>s>=455&&s<556?4.8:0
// One shared mesh survey. Emit only physical surfaces, including both levels.
export function panels(track,emit){
 const cuts=[0,146,170,455,556,track.length]
 for(let j=1;j<cuts.length;j++)for(let a=cuts[j-1];a<cuts[j];a+=2){
  const b=Math.min(a+2,cuts[j])
  emit(a,b,-14,j===2?0:14,0)
  if(deck(a))emit(a,b,0,9,deck(a))
 }
}
