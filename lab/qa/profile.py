"""node qa/profile.mjs | python qa/profile.py"""
import sys,json
import matplotlib.pyplot as plt
import numpy as np
data={x['key']:x for x in map(json.loads,sys.stdin)}
fig,axes=plt.subplots(2,3,figsize=(14,6),height_ratios=[2,1],layout='constrained')
for i,(key,title,col) in enumerate([('oasis','V1.1   Oasis','#dc582c'),('glacier','V1.1   Aurora','#1474bc'),('falls','V1.1   Icefall','#057674')]):
 a,b=axes[:,i]
 v=np.array(data[key]['pts'])
 s,x,z,y,w,_=v.T
 a.plot(x,-z,lw=6,c='#d7e2e8')
 a.scatter(x,-z,c=y,s=3,vmin=0,vmax=28,cmap='viridis')
 for pos,r in data[key]['turns']:
  j=round(pos*2)
  a.annotate('R'+str(r),(x[j],-z[j]),xytext=(5,6),textcoords='offset points',fontsize=8)
 for lo,hi in data[key]['runs']:
  sel=(s>=lo)&(s<hi)
  a.plot(x[sel],-z[sel],lw=4,color='#ffad12',zorder=3)
  b.axvspan(lo,hi,color='#ffad12',alpha=.25)
 a.margins(.17)
 a.set_aspect('equal')
 b.fill_between(s,0,y,color=col,alpha=.22)
 b.plot(s,y,color=col,lw=2)
 a.set_title(f'{title}   /   {max(s):.0f} m',fontweight='bold',color=col)
 for location,typ in [[17,'start']]+data[key]['markers']:
  p=round(location*2)
  marker={'start':'s','pad':'>','gate':'X','jump':'^'}.get(typ,'o')
  for ax,u,h in [(a,x,-z),(b,s,y)]:ax.scatter(u[p],h[p],s=54,marker=marker,color='#051d37',edgecolors='white',zorder=5)
 b.set(xlim=(0,1620),ylim=(-1,32),xlabel='Distance (m)',ylabel='Height (m)')
 for ax in (a,b):
  ax.grid(alpha=.15)
  ax.spines[['top','right']].set_visible(False)
fig.suptitle('WONDER KART    /    Route & elevation     •     Gold: sprint     Square: start     Triangle: jump     Arrow: boost     X: gate',fontsize=14)
fig.savefig('../docs/v1.1/routes.png',dpi=144)
