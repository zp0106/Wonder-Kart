"""node qa/profile.mjs | python qa/profile.py"""
import sys,json
import matplotlib.pyplot as plt
import numpy as np
data={x['key']:x for x in map(json.loads,sys.stdin)}
fig,axes=plt.subplots(2,3,figsize=(14,6),height_ratios=[2,1],layout='constrained')
for i,(key,title,col) in enumerate([('prior','V0.9   Oasis','#967247'),('oasis','V1.0   Oasis','#dc582c'),('glacier','V1.0   Aurora','#1474bc')]):
 a,b=axes[:,i]
 v=np.array(data[key]['pts'])
 s,x,z,y,w,_=v.T
 a.plot(x,-z,lw=6,c='#d7e2e8')
 a.scatter(x,-z,c=y,s=3,vmin=0,vmax=22,cmap='viridis')
 a.set_aspect('equal')
 b.fill_between(s,0,y,color=col,alpha=.22)
 b.plot(s,y,color=col,lw=2)
 a.set_title(f'{title}   /   {max(s):.0f} m',fontweight='bold',color=col)
 for location,typ in [[17,'start']]+data[key]['markers']:
  p=round(location*2)
  marker={'start':'s','pad':'>','gate':'X','jump':'^'}.get(typ,'o')
  for ax,u,h in [(a,x,-z),(b,s,y)]:ax.scatter(u[p],h[p],s=54,marker=marker,color='#051d37',edgecolors='white',zorder=5)
 b.set(xlim=(0,1620),ylim=(-1,25),xlabel='Distance (m)',ylabel='Height (m)')
 for ax in (a,b):
  ax.grid(alpha=.15)
  ax.spines[['top','right']].set_visible(False)
fig.suptitle('WONDER KART    /    Route & elevation     •     Square: start     Triangle: jump     Arrow: boost     X: gate',fontsize=14)
fig.savefig('../docs/v1.0/routes.png',dpi=144)
