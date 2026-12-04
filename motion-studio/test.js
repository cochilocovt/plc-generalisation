'use strict';
const assert=require('node:assert/strict');
const M=require('./core');
const {demo}=M;
const raw=(a={})=>a;
function apply(p,values){
  let g=M.initial(p);
  return values.map(v=>{g=M.stepGraph(p,g,v);return M.observe(p,g.step,g.age);});
}
assert.deepEqual(M.validate(JSON.parse(JSON.stringify(demo))),demo);
for(const change of [
  p=>p.steps[0].ticks=0, p=>p.steps[0].wait='Absent', p=>p.steps[1].id=p.steps[0].id,
  p=>p.tracks.push('belt'),p=>p.sensors.push('PrevStart'),p=>p.tracks.push('Age'),
  p=>p.sensors.push('Trip'),p=>p.physicalAddress='%QX0.0',p=>p.steps[0].label='<'.repeat(33)
]){
  const p=structuredClone(demo);change(p);assert.throws(()=>M.validate(p));
}
assert.equal(M.simulate(demo,'normal').trace.at(-1).step,'Idle');
for(const scenario of ['stale','missing','trip']){
  const x=M.simulate(demo,scenario,'PartPresent').trace.at(-1);
  assert.equal(x.step,'Fault');assert.equal(x.Belt,false);assert.equal(x.InspectLamp,false);
}
assert.equal(M.simulate(demo,'reset').trace.at(-1).step,'Idle');
const [begun,trip,latched,reset,held,low,restart]=apply(demo,[
  {Start:true},{Trip:true,Reset:true},{Start:true},{Reset:true,Start:true},
  {Start:true},{},{Start:true}
]);
assert.equal(begun.step,'S01');assert.equal(trip.step,'Fault');assert.equal(latched.step,'Fault');
assert.equal(reset.step,'Idle');assert.equal(held.step,'Idle');assert.equal(low.step,'Idle');assert.equal(restart.step,'S01');
const quick=structuredClone(demo);quick.steps[0].ticks=1;
const [first,complete]=apply(quick,[{Start:true},{PartPresent:true}]);
assert.equal(first.step,'S01');assert.equal(complete.step,'S02'); // New feedback wins on deadline.
assert.equal(apply(quick,[{Start:true},{}]).at(-1).step,'Fault');
const silent=structuredClone(demo);
silent.sensors=[];silent.feedback=[];silent.tracks=['Check'];
silent.steps=[{id:'S04',label:'Hold',on:[],wait:'time',ticks:1}];
assert.equal(M.simulate(silent,'normal').trace[0].Check,false);
assert.equal(M.simulate(silent,'normal').trace[1].step,'Idle');
const custom=structuredClone(demo);custom.tracks.push('ClampLamp');custom.sensors.push('FixtureReady');
custom.steps[0].on=['ClampLamp'];custom.steps[0].wait='FixtureReady';
assert.match(M.simulate(custom,'normal').trace.at(-1).explanation,/no sensor response/);
custom.feedback.push({sensor:'FixtureReady',source:null,scans:2});
assert.equal(M.simulate(custom,'normal').outcome,'complete');
assert.deepEqual(M.compile(custom),M.compile({...custom,feedback:[]})); // Replay setup never changes generated code.
assert.equal(M.simulate(custom,'normal').trace[0].ClampLamp,true);
assert.equal(M.simulate(custom,'missing','FixtureReady').trace.at(-1).step,'Fault');

const noBelt=structuredClone(demo);noBelt.steps[0].on=[];
const timedOut=M.simulate(noBelt,'normal');
assert.equal(timedOut.outcome,'fault');
assert.equal(timedOut.trace.at(-1).before,'S01');
assert.equal(timedOut.trace.at(-1).tick,8);
assert.match(timedOut.trace.at(-1).explanation,/Belt was never commanded on/);
const noLamp=structuredClone(demo);noLamp.steps[2].on=[];
assert.match(M.simulate(noLamp,'normal').trace.at(-1).explanation,/Inspect.*InspectLamp was never/);
const slow=structuredClone(demo);slow.feedback[0].scans=9;
assert.match(M.simulate(slow,'normal').trace.at(-1).explanation,/8 consecutive scan.*9 required/);
slow.feedback[0].scans=8;
assert.equal(M.simulate(slow,'normal').outcome,'complete'); // Deadline scan is included.
const early=structuredClone(demo);early.steps[2].wait='PartPresent';early.steps[1].on=['Belt'];early.steps[2].on=['Belt'];
assert.match(M.simulate(early,'normal').trace.at(-1).explanation,/already high/);
early.steps[1].on=[];
assert.equal(M.simulate(early,'normal').outcome,'complete');
assert.equal(M.simulate(noBelt,'reset').trace.at(-1).before,'S01'); // A post-reset fault ends replay.
assert.throws(()=>M.validate({...demo,feedback:[{sensor:'PartPresent',source:'Missing',scans:2}]}));
const legacy=structuredClone(demo);delete legacy.feedback;legacy.schema='motion-studio/v1';
assert.deepEqual(M.validate(legacy),demo);
legacy.steps[0].label='Custom Feed';
assert.deepEqual(M.validate(legacy).feedback,[]);

const vectors=Array.from({length:32},(_,i)=>Object.fromEntries(
  ['Start','Reset','Trip','PartPresent','InspectDone'].map((k,j)=>[k,Boolean(i&(1<<j))])
));
let count=0;
const rung=M.compile(demo), st=M.readST(M.emitST(rung));
function exercise(depth,g,l,s){
  if (!depth)return;
  for(const i of vectors){
    const a=M.stepGraph(demo,g,raw(i)), b=M.stepLadder(demo,rung,l,i), c=M.stepST(demo,st,s,i);
    const want=M.observe(demo,a.step,a.age);
    for(const actual of [b,c]){
      assert.deepEqual(M.observe(demo,actual.Step,actual.Age),want);
      for(const k of demo.tracks)assert.equal(actual[k],want[k]);
    }
    if (i.Trip) assert.equal(want.step,'Fault');
    if (want.step==='Fault'||want.step==='Idle') assert(demo.tracks.every(k=>!want[k]));
    count++;exercise(depth-1,a,b,c);
  }
}
exercise(3,M.initial(demo),M.initialLadder(demo),M.initialLadder(demo));
assert.equal(count,33824);
const wrong=M.readST(M.emitST(rung).replace('IF (Trip) THEN','IF (NOT Trip) THEN'));
const changed=M.stepST(demo,wrong,M.initialLadder(demo),{Start:true});
assert.equal(changed.Step,-1); // Sanity check: the reader checks the text, not the source rung graph.
assert.throws(()=>M.readST('IF TRUE THEN\nStep := 1;'));
// Exhaust every one-scan transition from every state reachable by the fixed demo.
const seen=new Set();
const queue=[[M.initial(demo),M.initialLadder(demo),M.initialLadder(demo)]];
const key=g=>JSON.stringify(g);
seen.add(key(queue[0][0]));
let transitions=0;
for(let n=0;n<queue.length;n++){
  const [g,l,s]=queue[n];
  for(const i of vectors){
    const a=M.stepGraph(demo,g,i), b=M.stepLadder(demo,rung,l,i), c=M.stepST(demo,st,s,i);
    const want=M.observe(demo,a.step,a.age);
    assert.deepEqual(b,c);
    assert.deepEqual(M.observe(demo,b.Step,b.Age),want);
    for(const [signal,on] of Object.entries(a.previous).filter(([name])=>!['Reset','Trip'].includes(name)))assert.equal(b['Prev'+signal],on);
    for(const k of demo.tracks)assert.equal(b[k],want[k]);
    if(!seen.has(key(a))){seen.add(key(a));queue.push([a,b,c]);}
    transitions++;
  }
}
assert.equal(seen.size,196);
assert.equal(transitions,6272);
console.log('PASS: 6,272 transitions across all 196 reachable demo states; missing commands, delay boundary, stale signal, external pulse, and v1 migration.');
console.log('PASS: 33,824 bounded scan comparisons, five scenarios, fault-priority/restart/deadline tests, custom signal checks and malformed imports.');
