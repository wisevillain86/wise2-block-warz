from pathlib import Path
import trimesh as t, numpy as np
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals
out=Path(__file__).resolve().parents[1]/'assets/meshes';out.mkdir(exist_ok=True)
def box(size,pos,color,metal=.65,glow=False):
 m=t.creation.box(size);m.apply_translation(pos);m.visual=TextureVisuals(material=PBRMaterial(baseColorFactor=color,metallicFactor=metal,roughnessFactor=.28,emissiveFactor=np.array(color[:3])*.5 if glow else [0,0,0]));return m
def save(name,parts):
 s=t.Scene();[s.add_geometry(m,node_name=f'part_{i}') for i,m in enumerate(parts)];p=out/(name+'.glb');p.write_bytes(s.export(file_type='glb'));assert len(t.load(p,force='scene').geometry)>0
colors={'cyan':[.02,.7,1,1],'crimson':[.85,.02,.09,1],'violet':[.5,.12,.95,1],'gold':[1,.55,.04,1],'green':[.02,.8,.35,1],'blue':[.04,.2,1,1],'ivory':[.9,.9,.85,1]}
for name,c in colors.items():
 save('block_'+name,[box([.94,.94,.65],[0,0,0],[.04,.05,.07,1]),box([.82,.82,.08],[0,0,.35],c, .3,True),box([.94,.05,.08],[0,.44,.35],c,.5,True),box([.94,.05,.08],[0,-.44,.35],c,.5,True)])
for name,c in [('forge',colors['cyan']),('neon',colors['violet']),('horizon',colors['blue']),('distorted',colors['crimson']),('temple',colors['green']),('championship',colors['gold'])]:
 parts=[box([18,2,12],[0,-1,0],[.06,.07,.09,1])]
 for x in [-8,8]:
  for z in [-5,5]:
   parts.extend([box([.8,6,.8],[x,3,z],[.1,.12,.15,1]),box([.22,5,.85],[x,3,z],c,.4,True)])
 for i in range(6):parts.append(box([2,.1,.15],[-6+i*2.4,.06,4],c,.3,True))
 save('arena_'+name,parts)
save('board_frame',[box([10.6,20.6,.3],[0,0,-.3],[.025,.03,.05,1])]+[box([.3,20.8,.65],[x,0,0],colors['cyan'],.6,True) for x in [-5.2,5.2]]+[box([10.7,.3,.65],[0,y,0],[.2,.23,.28,1]) for y in [-10.2,10.2]])
