import assert from 'node:assert/strict'
import test from 'node:test'
import {measure,angle,restore,pick,good,validRep,nearest,sideOf} from '../engine.js'
import {demoFrame} from '../draw.js'
import {metrics,detect} from '../squat.js'
const frames=Array.from({length:175},(_,i)=>demoFrame(i/12)),rows=frames.map(f=>measure(f,1))
const point=(x,y,v=1)=>({x,y,v})
const id={duration:14.5,width:960,height:540,size:0,digest:'demo'}
const {reps}=detect(rows)
const record={id,version:'form-lab/0.4',lo:0,hi:14.5,side:1,frames,reps}
test('90°, 180°, zero length, occlusion',()=>{
 const a=point(0,0),b=point(0,4)
 assert.equal(angle(a,b,point(4,4)),90);assert.equal(angle(a,b,point(0,9)),180)
 assert.equal(angle(a,a,b),null);assert.equal(angle(a,b,point(4,4,.2)),null)
})
test('4 cycles with varying depth and pace',()=>{
 assert.equal(reps.length,4)
 const m=reps.map(r=>metrics(rows,r))
 assert.ok(m[3].min>m[0].min&&m[3].up>m[0].up)
 assert.ok(m.every(x=>Math.abs(x.down+x.hold+x.up-x.total)<1e-6))
})
test('paused bottom counts once',()=>{
 const r=Array.from({length:90},(_,i)=>measure({...demoFrame(i<23?i/12:i<70?1.92:(i-47)/12),t:i/12},1))
 const out=detect(r).reps;assert.equal(out.length,1);assert.ok(out[0].d-out[0].b>3.5)
})
test('start and end cropped',()=>{
 const result=detect(rows.slice(21,145));assert.equal(result.reps.length,2);assert.ok(result.issues.length>=2)
})
test('occluded landmark excludes the interrupted rep',()=>{
 const r=structuredClone(rows);r[22].knee=null
 assert.equal(detect(r).reps.length,3);assert.equal(metrics(r,reps[0]).min,null)
})
test('partial movement',()=>{
 const r=structuredClone(rows)
 for(const x of r.slice(0,43)){x.y=235+(x.y-235)*.29;x.knee=172+(x.knee-172)*.29}
 assert.equal(detect(r).reps.length,3);assert.equal(detect(r).issues.length,1)
})
test('jitter and irregular samples',()=>{
 assert.equal(detect(rows.map((f,i)=>({...f,t:f.t+Math.sin(i)*.015,knee:f.knee+Math.sin(i)*1.7}))).reps.length,4)
 assert.equal(detect(Array.from({length:60},(_,i)=>({...rows[0],t:i/10,y:235+Math.sin(i)}))).reps.length,0)
 assert.equal(nearest([0,.04,.095],.075,x=>x),2)
})
test('pick by torso, reject ambiguous or missing subjects',()=>{
 const p=frames[0].p,q=structuredClone(p)
 for(const v of Object.values(q))v.x+=230
 const a=pick([p]);assert.ok(a);assert.equal(pick([p,q]),null)
 assert.equal(pick([q,p],a).p,p);assert.equal(pick([q],a),null);assert.equal(pick([p,p],a),null)
})
test('recovery and rejection of unsafe or mismatched records',()=>{
 const copy=JSON.parse(JSON.stringify(record));assert.deepEqual(restore(copy,id).reps,reps)
 assert.throws(()=>restore(record,{...id,digest:'other'}));copy.frames[0].p[0].x=1e9;assert.throws(()=>restore(copy,id))
 assert.throws(()=>restore({...record,reps:[reps[0],reps[0]]},id))
 assert.ok(!validRep({...reps[0],a:4},0,10))
})
test('changes propagate to angles, range and duration',()=>{
 const r=structuredClone(rows);const before=metrics(r,reps[0]);r[22].knee=32
 const after=metrics(r,{...reps[0],e:3.5});assert.ok(after.rom>before.rom&&after.up>before.up)
})
test('prefer complete knee measurements even if the other shoulder has higher confidence',()=>{
 const f=demoFrame(0);f.p[27].v=.59;f.p[12].v=.4
 assert.equal(sideOf([f]),1)
})
test('MoveNet and MediaPipe use distinct confidence limits',()=>{
 assert.equal(good({v:.5,cpu:true}),true);assert.equal(good({v:.5}),false)
})
