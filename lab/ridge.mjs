// Survey metres along the centreline. Keep all adjacent terraces disjoint.
export const ridge={
  id:'oasis',name:'绿洲飞跃',series:'desert',
  legs:[[164],[20,180],[86],[19,-180],[137],[44,90],[32,-60],[32,60],
    [128],[53,135],[39,-45],[240],[48,90],[66],[36,53],[36,-53],['toX',48],[48,90],['toZ',0]],
  halfWidth:6.2,rail:14,widen:[[627,821,2],[900,1160,2]],
  hills:[],profile:[[15,153,22],[376,514,-22],[787,925,12],[982,1145,-12]],
  jump:{start:672,lip:693,end:717,height:2.4,rounding:1.6,stunt:true,rearm:1180},
  strips:[{start:536,end:565,lo:-5,hi:3,surface:'puddle'},
    {start:696,end:714,lo:0,hi:7,surface:'quicksand'},
    {start:728,end:773,lo:-1.8,hi:1.8,surface:'quicksand'},
    {start:715,end:740,lo:2,hi:6,surface:'target'},
    {start:1080,end:1115,lo:-6,hi:2,surface:'puddle'}],
  devices:[{kind:'pad',s:45,x:0,w:9},{kind:'pad',s:652,x:4,w:5},
    {kind:'rock',s:955,x:-4,w:2.5},{kind:'pad',s:1015,x:1,w:9}],
  obstacles:[],resetSpacing:12,arch:17,checkpoints:[.24,.49,.74],mills:[],boxRows:[72,265,455,586,815,974,1140,1285,1450]
}
export const glacierConfig={
  id:'glacier',name:'极光冰川',series:'polar',
  legs:[[152],[41,90],[143],[24,180],[84],[23,-180],[173],[46,90],[164],
    [36,90],[58],[30,65],[30,-130],[30,65],['toX',51],[51,90],['toZ',0]],
  strips:[[126,220,-7,7],[345,434,0,7],[516,589,-7,0],[618,752,0,7],[773,827,3,9],[1090,1253,-7,7]].map(([start,end,lo,hi])=>({start,end,lo,hi,surface:"ice"})),
  devices:[{kind:"pad",s:236,x:0,w:8},{kind:"gate",s:688,x:4,w:2.4,travel:3,period:4},{kind:"pad",s:712,x:4,w:4},{kind:"pad",s:819,x:7,w:3},{kind:"pad",s:858,x:0,w:8}],
  halfWidth:7,rail:14,widen:[[744,856,4.5]],hills:[],profile:[[23,201,17],[360,562,-13],[664,817,12],[925,1126,-16]],
  obstacles:[],resetSpacing:12,arch:17,checkpoints:[.22,.48,.77],mills:[],boxRows:[91,255,422,589,786,902,1100,1250]
}
