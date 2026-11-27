// Presentation only: authoritative board and network state remain untouched.
export const STATES = Object.freeze(['idle','walk','run','takeoff','airborne','land','sitDown','seated','standUp','perk','damage','victory','defeat']);
export class ImpPresentation {
  constructor({apply, clips, initial={x:0,y:0,z:0}, smoothing=16, snapDistance=4}) {
    if(typeof apply!=='function'||!clips?.idle) throw Error('apply and idle clip required');
    this.apply=apply;this.clips=clips;this.position={...initial};this.target={...initial};this.smoothing=smoothing;this.snapDistance=snapDistance;this.state='idle';this.time=0;this.seq=-1;this.lastEvent=-1;this.missing=new Set();
  }
  snapshot({seq,x,y,z=0,teleport=false}) {
    if(![seq,x,y,z].every(Number.isFinite)||seq<=this.seq)return false;
    this.seq=seq;this.target={x,y,z};
    if(teleport||Math.hypot(x-this.position.x,y-this.position.y,z-this.position.z)>this.snapDistance)this.position={...this.target};
    return true;
  }
  setState(state,eventId) {
    if(!STATES.includes(state))throw Error('Unknown state '+state);
    if(eventId!==undefined){if(!Number.isFinite(eventId)||eventId<=this.lastEvent)return false;this.lastEvent=eventId;}
    if(state===this.state)return false;
    this.state=state;this.time=0;return true;
  }
  update(ms) {
    if(!Number.isFinite(ms)||ms<0)return;
    const dt=Math.min(ms,100)/1000;const k=1-Math.exp(-this.smoothing*dt);
    for(const axis of ['x','y','z'])this.position[axis]+=(this.target[axis]-this.position[axis])*k;
    let state=this.state;let c=this.clips[state];if(!c){this.missing.add(state);c=this.clips.idle;}
    this.time+=dt;const raw=Math.floor(this.time*c.fps+1e-9);const frame=c.start+(c.loop?raw%c.count:Math.min(raw,c.count-1));
    this.apply({position:{...this.position},frame,state,missing:!this.clips[state]});
    if(!c.loop&&raw>=c.count&&c.next)this.setState(c.next);
  }
}
export function bindBabylonPresentation(scene,sprite,options){
  const controller=new ImpPresentation({...options,apply:({position,frame})=>{sprite.position.copyFromFloats(position.x,position.y,position.z);sprite.cellIndex=frame;}});
  const obs=scene.onBeforeRenderObservable.add(()=>controller.update(scene.getEngine().getDeltaTime()));
  let disposed=false;return {controller,dispose(){if(!disposed){disposed=true;scene.onBeforeRenderObservable.remove(obs);}}};
}
