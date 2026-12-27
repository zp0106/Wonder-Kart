"""node qa/profile.mjs | python qa/survey12.py"""
import sys,json
from matplotlib import pyplot as plt
import numpy as np
d=next(row for row in map(json.loads,sys.stdin) if row['key']=='forest')
s,x,z,y,w,g=np.array(d['pts']).T
fig=plt.figure(figsize=(12,6.8),layout='constrained')
gs=fig.add_gridspec(3,2,width_ratios=[1,1.3])
a=fig.add_subplot(gs[:,0]);a.set_aspect('equal')
a.plot(x,-z,lw=10,color='#deefd9')
a.scatter(x,-z,c=y,cmap='viridis',s=7)
for p,r in d['turns']:
 j=round(p*2)
 a.annotate('R'+str(r),(x[j],-z[j]),xytext=(6,7),textcoords='offset points',fontsize=8)
for p,label in [(17,'Start'),(145,'A'),(420,'B'),(556,'Exit')]:
 j=p*2
 a.scatter(x[j],-z[j],c='#ed8023',zorder=4)
 a.annotate(label,(x[j],-z[j]),xytext=(6,10),textcoords='offset points',weight='bold')
a.set_title('Giant forest   /   1,847 m   /   radii in metres')
for i,(title,lo,hi) in enumerate([('Main road elevation   /   +21.4 m',0,1847),('A    Creek gap   /   left path continues',90,220),('B    Canopy deck   /   4.8 m above the trail',380,620)]):
 b=fig.add_subplot(gs[i,1])
 b.set_title(title,loc='left')
 b.plot(s,y,color='#137c5f',lw=2)
 b.set_xlim(lo,hi)
 b.set_ylabel('Height (m)')
 if i==0:
  for start,end in d['runs']:b.axvspan(start,end,color='#ffc24e',alpha=.4)
 elif i==1:
  b.axvspan(146,170,color='#54c5fa',alpha=.4)
  b.plot(s,np.where((s<146)|(s>=170),y,np.nan),c='#e5731d',ls='--')
 else:
  b.plot([455,556],[14.2,14.2],lw=4,color='#a46422')
  b.set_ylim(7,18)
  b.axvline(420,c='#de2381')
  b.set_xlabel('Centreline station (m)')
for ax in fig.axes:
 ax.grid(alpha=.18);ax.spines[['top','right']].set_visible(False)
fig.suptitle('WONDER KART     /     V1.2      •      Route survey     /     Gold bands indicate sprint zones',fontsize=15)
fig.savefig('../docs/v1.2/survey.png',dpi=130)
