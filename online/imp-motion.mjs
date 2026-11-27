// Engine-independent clock. Use with Babylon Sprite.cellIndex or a Canvas atlas.
export const CLIPS = Object.freeze({idle:{start:0,count:8,fps:12,loop:true},hover:{start:8,count:8,fps:12,loop:true}});
export class ImpMotion {
  constructor(applyFrame){this.applyFrame=applyFrame;this.state='idle';this.elapsed=0;this.last=-1;}
  setState(state){if(!CLIPS[state])throw new Error(`Unknown animation: ${state}`);if(state!==this.state){this.state=state;this.elapsed=0;this.last=-1;}}
  update(deltaMs){if(!Number.isFinite(deltaMs)||deltaMs<0)return;this.elapsed+=Math.min(deltaMs,100);const c=CLIPS[this.state];const index=c.start+Math.floor(this.elapsed*c.fps/1000)%c.count;if(index!==this.last){this.last=index;this.applyFrame(index);}return index;}
}
export function attachBabylonMotion(scene,sprite){const motion=new ImpMotion(i=>{sprite.cellIndex=i;});const observer=scene.onBeforeRenderObservable.add(()=>motion.update(scene.getEngine().getDeltaTime()));return {motion,dispose(){scene.onBeforeRenderObservable.remove(observer);}};}
export function drawFrame(ctx,image,index,x,y,width,height){const size=512;ctx.drawImage(image,index%4*size,Math.floor(index/4)*size,size,size,x-width*.5,y-height*.85,width,height);}
