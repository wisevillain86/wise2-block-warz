from pathlib import Path
import numpy as np, trimesh as t
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals
from PIL import Image, ImageDraw
O=Path(__file__).resolve().parents[1]/'assets/phase2'; O.mkdir(exist_ok=True)
def mat(c,m=.7,r=.3,e=0):return PBRMaterial(baseColorFactor=[*c,1],metallicFactor=m,roughnessFactor=r,emissiveFactor=np.array(c)*e)
def apply(g,p,m):g.apply_translation(p);g.visual=TextureVisuals(material=m);return g
def box(s,p,m):return apply(t.creation.box(s),p,m)
def cyl(r,h,p,m,n=32):return apply(t.creation.cylinder(r,h,sections=n),p,m)
def save(n,parts):
 s=t.Scene();[s.add_geometry(g,node_name=f'part_{i}') for i,g in enumerate(parts)];p=O/(n+'.glb');p.write_bytes(s.export(file_type='glb'));assert len(t.load(p,force='scene').geometry)
black=mat([.025,.03,.045]); silver=mat([.48,.55,.63],.95); colors={'cyan':(.02,.65,1),'red':(.9,.025,.08),'violet':(.55,.12,.95),'gold':(1,.55,.03),'green':(.02,.8,.35),'blue':(.08,.22,1),'ivory':(.9,.9,.8)}
for n,c in colors.items():
 glow=mat(c,.35,.24,.65); pts=np.array([[x,y,z] for x in [-.47,.47] for y in [-.47,.47] for z in [-.3,.3]])
 # clipped corners: permutations of one inset axis on each corner
 pts=np.array([[a*(.47 if k!=0 else .38),b*(.47 if k!=1 else .38),d*(.3 if k!=2 else .21)] for a in [-1,1] for b in [-1,1] for d in [-1,1] for k in range(3)])
 body=t.convex.convex_hull(pts);body.visual=TextureVisuals(material=black)
 parts=[body,box([.69,.69,.045],[0,0,.31],silver),box([.58,.58,.055],[0,0,.34],glow)]
 for a in [-1,1]:
  parts.extend([box([.7,.035,.04],[0,a*.40,.30],glow),box([.035,.7,.04],[a*.40,0,.30],glow)])
 save('obsidian_'+n,parts)
# arena props in Z-up local space, glTF import orientation must be checked
for name,c in colors.items():
 g=mat(c,.3,.3,.7);save('energy_pylon_'+name,[cyl(.65,.2,[0,0,.1],silver),cyl(.42,3,[0,0,1.7],black,8),cyl(.45,.15,[0,0,2.8],g,8),cyl(.3,.7,[0,0,3.3],g,8)])
for name in ['forge','neon','horizon','distorted','temple','championship']:
 c=colors[dict(forge='cyan',neon='violet',horizon='blue',distorted='red',temple='green',championship='gold')[name]];g=mat(c,.3,.3,.7);parts=[cyl(7,.3,[0,0,-.15],black,64)]
 if name=='forge':
  for i in range(8):
   a=i*np.pi/4;x,y=5*np.cos(a),5*np.sin(a);parts += [cyl(.55,4,[x,y,2],silver,8),cyl(.62,.2,[x,y,3.5],g,8)]
 elif name=='neon':
  for i in range(12):
   x=(i%6-2.5)*2;y=5 if i<6 else -5;h=2+(i*7%5);parts += [box([1.3,1.2,h],[x,y,h/2],black),box([1.1,.04,.12],[x,y-.62,h*.8],g)]
 elif name=='horizon':
  for i in range(16):
   a=i*np.pi/8;parts += [box([.4,.4,2],[6*np.cos(a),6*np.sin(a),1],silver),box([.3,.3,.3],[6*np.cos(a),6*np.sin(a),2.1],g)]
 elif name=='distorted':
  for i in range(10):
   x=(i-4.5)*1.2;h=1+abs(x)*.7;parts += [box([.8,1,h],[x,4,h/2],mat(colors['red' if x<0 else 'blue'],.8,.2,.4))]
 elif name=='temple':
  for x in [-3,3]:parts += [box([.6,.6,4],[x,4,2],silver)]
  parts += [box([7,.9,.5],[0,4,4],g),box([8,1,.3],[0,4,4.5],black)]
 else:
  for i in range(3):parts += [cyl(3+i*1.3,.2,[0,0,.3-i*.1],silver,48)]
  for x in [-5,5]:parts += [box([.7,.7,4],[x,3,2],g)]
 save('stage_'+name,parts)
# original procedural carbon tile
im=Image.new('RGB',(256,256));d=ImageDraw.Draw(im)
for y in range(0,256,16):
 for x in range(0,256,16):
  v=30 if (x//16+y//16)%2 else 48;d.rectangle((x,y,x+15,y+15),fill=(v,v+2,v+5))
  for k in range(0,16,3):
   if v==30:d.line((x+k,y,x+k,y+15),fill=(v+12,v+14,v+17))
   else:d.line((x,y+k,x+15,y+k),fill=(v+12,v+14,v+17))
im.save(O/'carbon_weave.png')
