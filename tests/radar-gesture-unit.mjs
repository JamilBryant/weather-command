import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/radar-viewport.js';
const source=readFileSync(new URL('../public/radar.js',import.meta.url),'utf8');
// Run the production gesture handler functions against a small DOM-shaped
// fixture. This tests coordinates and commit ordering separately from GPU FPS.
const gestureCode=source.slice(source.indexOf('    function gesturePoint()'),source.indexOf("    view.addEventListener('pointerdown'"));
let frames=[],draws=0;
const style={},classes=new Set();
const view={getBoundingClientRect:()=>({left:10,top:20,width:400,height:600})};
const pan={style,classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}};
const harness=new Function('view','pan','draw','requestAnimationFrame','cancelAnimationFrame','gestureCenter',`
let z=7,center={x:9000,y:12000},gesture=null,pointers=new Map(),motionFrame=0,deferredDraw=false;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
${gestureCode}
return {start(pts){pointers=new Map(pts.map((p,i)=>[i,p]));beginGesture()},move(pts){pointers=new Map(pts.map((p,i)=>[i,p]));gesture.last=gesturePoint();paintGesture()},end(){finishGesture(true)},get state(){return {z,center,gesture}}};
`)(view,pan,()=>draws++,f=>{frames.push(f);return frames.length},()=>{},globalThis.WCRadarViewport.gestureCenter);
harness.start([{x:100,y:150}]);harness.move([{x:180,y:175}]);
assert.match(style.transform,/translate3d\(80px,25px,0\)/);
assert.equal(draws,0);
harness.end();assert.equal(draws,1);
assert.deepEqual(harness.state.center,{x:8920,y:11975});
harness.start([{x:100,y:150},{x:160,y:150}]);
harness.move([{x:85,y:150},{x:175,y:150}]);assert.match(style.transform,/scale\(1\.5\)/);
assert.equal(draws,1);
harness.end();assert.equal(harness.state.z,8);assert.equal(draws,2);
// Small pinches shouldn't jump a whole zoom level.
harness.start([{x:100,y:150},{x:200,y:150}]);
harness.move([{x:90,y:150},{x:210,y:150}]);
harness.end();assert.equal(harness.state.z,8);assert.equal(draws,2);
assert.equal(style.transform,'');
console.log('Drag and pinch transforms, anchored zoom and a single redraw on release passed.');
