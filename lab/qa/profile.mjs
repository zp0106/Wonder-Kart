import {courses} from '../courses.mjs'
for(const [key,t] of Object.entries(courses)){
 const pts=[]
 for(let s=0;s<t.length;s+=.5){
  const p=t.at(s)
  if(t.profile)for(const x of [-13,0,13]){
    const q=t.at(s,x)
    if(Math.abs(t.nearest(q.x,q.z).offset-x)>.01)throw Error(key+' overlap '+s)
  }
  pts.push([s,p.x,p.z,p.y,p.halfWidth*2,Math.abs(p.slope)*100])
 }
 const range=i=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))]
 const radii=t.legs.filter(l=>l.k).map(l=>Math.round(Math.abs(1/l.k)))
 console.error(key,JSON.stringify([t.length,range(3),range(4),range(5)[1],radii].flat(Infinity).map(x=>+x.toFixed(2))))
 console.log(JSON.stringify({key,pts,runs:t.runs,turns:t.legs.filter(l=>l.k).map(l=>[l.s+l.span/2,Math.round(1/Math.abs(l.k))]),markers:[...(t.devices??[]).map(d=>[d.s,d.kind]),...(t.jump?[[t.jump.lip,'jump']]:[])]}))
}
