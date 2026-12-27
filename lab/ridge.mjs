// Survey metres along the centreline. Keep all adjacent terraces disjoint.
export const ridge={
  id:'oasis',name:'绿洲飞跃',series:'desert',
  legs:[[190],[80,90],[85],[40,167],[40,-167],[174],[53,90],[88],[58,90],['toX',72],[72,90],['toZ',0]],
  halfWidth:7.5,rail:14,widen:[[620,815,1],[395,635,-.8]],
  hills:[],profile:[[26,196,22],[208,396,-22],[833,974,10],[1015,1195,-10]],
  runs:[[28,185],[1090,1300]],
  jump:{start:672,lip:693,end:717,height:2.4,rounding:1.6,stunt:true,rearm:1180},
  strips:[{start:439,end:465,lo:-5,hi:3,surface:'puddle'},
    {start:696,end:714,lo:0,hi:7,surface:'quicksand'},
    {start:728,end:773,lo:-1.8,hi:1.8,surface:'quicksand'},
    {start:715,end:740,lo:2,hi:6,surface:'target'},
    {start:1080,end:1115,lo:-6,hi:2,surface:'puddle'}],
  devices:[{kind:'pad',s:334,x:0,w:9},{kind:'pad',s:652,x:4,w:5},
    {kind:'rock',s:924,x:-4,w:2.5},{kind:'pad',s:1074,x:1,w:9}],
  obstacles:[],resetSpacing:12,arch:17,checkpoints:[.24,.49,.74],mills:[],boxRows:[72,265,455,586,815,974,1140,1285,1450]
}
export const glacierConfig={
  id:'glacier',name:'极光冰川',series:'polar',
  legs:[[138],[76,156],[40,-116],[43,50],[188],[57,90],[107],[54,90],[47],[52,-50],[52,50],['toX',66],[66,90],['toZ',0]],
  runs:[[478,638],[1094,1280]],cave:[511,635],
  strips:[[173,291,-6,4],[351,416,0,7],[510,635,0,7],[664,721,3,8],[982,1022,-5,4]].map(([start,end,lo,hi])=>({start,end,lo,hi,surface:"ice"})),
  devices:[{kind:"pad",s:105,x:0,w:9},{kind:"gate",s:577,x:4,w:2.4,travel:3,period:4},{kind:"pad",s:601,x:4,w:4},{kind:"pad",s:752,x:0,w:9}],
  halfWidth:7.5,rail:14,widen:[[503,642,-1.2],[654,746,2]],hills:[],profile:[[16,196,17],[300,463,-9],[490,641,12],[701,876,-20]],
  obstacles:[],resetSpacing:12,arch:17,checkpoints:[.22,.48,.77],mills:[],boxRows:[67,237,393,535,731,882,1008,1200,1350]
}
export const fallsConfig={
  id:'falls',name:'冰瀑雪谷',series:'polar',
  legs:[[167],[45,149],[37,-149],[42],[48,90],[58],[79,90],[223],[73,90],['toX',64],[64,90],['toZ',0]],
  runs:[[699,873],[1031,1197]],
  halfWidth:7.4,rail:14,widen:[[375,560,-1.3],[681,900,1.6]],hills:[],
  profile:[[18,180,16],[283,459,12],[520,666,-5],[684,890,-23]],
  // Inner frozen shelf through the bowl, versus the grippy outside apron.
  strips:[{start:390,end:498,lo:-6,hi:2,surface:'ice'},{start:547,end:681,lo:1,hi:7,surface:'ice'}],
  devices:[{kind:'pad',s:89,x:0,w:9},{kind:'crate',s:552,x:2,w:1.5},{kind:'pad',s:610,x:4.5,w:3.6},{kind:'rock',s:657,x:6,w:1.6}],
  obstacles:[],resetSpacing:12,arch:17,checkpoints:[.22,.46,.74],mills:[],boxRows:[60,209,345,458,587,770,966,1130]
}
