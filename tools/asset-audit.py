import pathlib,hashlib,json,struct
root=pathlib.Path('assets'); items=[]
for p in sorted(root.rglob('*')):
 if not p.is_file():continue
 b=p.read_bytes(); row={'path':str(p),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()}
 if p.suffix=='.glb':
  magic,version,size=struct.unpack_from('<4sII',b);assert magic==b'glTF' and version==2 and size==len(b),p
  n,kind=struct.unpack_from('<II',b,12);g=json.loads(b[20:20+n]);row['meshes']=len(g.get('meshes',[]));row['nodes']=len(g.get('nodes',[]))
 items.append(row)
pathlib.Path('docs/ASSET_MANIFEST.json').write_text(json.dumps(items,indent=2));print(len(items),'assets;',sum(x['path'].endswith('.glb') for x in items),'GLBs validated')
