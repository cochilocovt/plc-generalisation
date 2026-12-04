/* Synthetic scan model. No machine interface. */
(function (root) {
  'use strict';
  const control = ['Start', 'Reset', 'Trip'];
  const inputsOf = p => [...control, ...p.sensors];
  const symbol = /^[A-Za-z][A-Za-z0-9]{0,23}$/;
  const reserved = new Set(['start','reset','trip','step','age','nextstep','nextage','advanced',
    'time','true','false','if','then','else','elsif','endif','and','or','not','xor','var','endvar',
    'bool','int','dint','real','byte','word','dword','program','function','functionblock','case','for','while','repeat','return','mod','div','array','of']);
  const copy = x => JSON.parse(JSON.stringify(x));
  const demo = {schema:'motion-studio/v2', tickMs:100, tracks:['Belt','InspectLamp'], sensors:['PartPresent','InspectDone'], feedback:[
    {sensor:'PartPresent',source:'Belt',scans:2},{sensor:'InspectDone',source:'InspectLamp',scans:2}
  ], steps:[
    {id:'S01', label:'Feed part', on:['Belt'], wait:'PartPresent', ticks:8},
    {id:'S02', label:'Settle', on:[], wait:'time', ticks:3},
    {id:'S03', label:'Inspect', on:['InspectLamp'], wait:'InspectDone', ticks:7},
    {id:'S04', label:'Release', on:['Belt'], wait:'time', ticks:3},
  ]};
  function validate(p) {
    if (p?.schema==='motion-studio/v1' && Object.keys(p).sort().join()==='schema,sensors,steps,tickMs,tracks') {
      // Only recognize a matching built-in graph; imported custom links are never guessed.
      const builtIn=['tracks','sensors','steps'].every(k=>JSON.stringify(p[k])===JSON.stringify(demo[k]));
      p={...p,schema:demo.schema,feedback:builtIn?copy(demo.feedback):[]};
    }
    if (!p || Object.keys(p).sort().join() !== 'feedback,schema,sensors,steps,tickMs,tracks' ||
      p.schema !== demo.schema || !Number.isInteger(p.tickMs) || p.tickMs < 10 ||
      p.tickMs > 1000 || !Array.isArray(p.steps) || p.steps.length < 1 || p.steps.length > 8)
      throw Error('Use one to eight steps and a scan period of 10–1000 ms.');
    if(!Array.isArray(p.sensors)||p.sensors.length>8||!Array.isArray(p.tracks)||p.tracks.length<1||p.tracks.length>8)
      throw Error('Use one to eight outputs and up to eight feedback signals.');
    const signals=new Set();
    for(const k of [...p.tracks,...p.sensors]){
      if(typeof k!=='string'||!symbol.test(k)||reserved.has(k.toLowerCase())||/^prev/i.test(k)||signals.has(k.toLowerCase()))
        throw Error('Use unique signal names: a letter first, then letters or numbers. Reserved names are not allowed.');
      signals.add(k.toLowerCase());
    }
    if(!Array.isArray(p.feedback)||p.feedback.length>p.sensors.length)throw Error('Invalid replay feedback setup.');
    const configured=new Set();
    for(const f of p.feedback){
      if(!f || Object.keys(f).sort().join()!=='scans,sensor,source' || !p.sensors.includes(f.sensor)
        || configured.has(f.sensor) || (f.source!==null && !p.tracks.includes(f.source))
        || !Number.isInteger(f.scans) || f.scans<1 || f.scans>(f.source===null?825:100))
        throw Error('Each simulated sensor needs one valid source and scan count.');
      configured.add(f.sensor);
    }
    const ids = new Set();
    for (const s of p.steps) {
      if (!s || Object.keys(s).sort().join() !== 'id,label,on,ticks,wait' ||
        typeof s.id !== 'string' || !/^S[0-9]{2}$/.test(s.id) || ids.has(s.id) ||
        typeof s.label !== 'string' || !s.label.trim() || s.label.length > 32 ||
        !Array.isArray(s.on) || new Set(s.on).size !== s.on.length || s.on.some(x=>!p.tracks.includes(x)) ||
        !['time', ...p.sensors].includes(s.wait) || !Number.isInteger(s.ticks) || s.ticks<1 || s.ticks>100)
        throw Error('Each step needs a unique ID, a label, a completion condition and 1–100 scans.');
      ids.add(s.id);
    }
    return copy(p);
  }
  const initial = p => ({step:0, age:0, previous:Object.fromEntries(inputsOf(p).map(x=>[x,false]))});
  const norm = (p,v) => Object.fromEntries(inputsOf(p).map(k=>[k,v[k]===true]));
  const observe = (p,step,age) => ({
    step: step===0?'Idle':step===-1?'Fault':p.steps[step-1].id, age,
    ...Object.fromEntries(p.tracks.map(k=>[k,step>0 && p.steps[step-1].on.includes(k)]))
  });
  // The graph model does not use compiler expressions or execute the generated rungs.
  function stepGraph(p, state, raw) {
    const i = norm(p,raw);
    let {step,age} = state;
    if (i.Trip) {step=-1; age=0;}
    else if (i.Reset) {step=0; age=0;}
    else if (step===0 && i.Start && !state.previous.Start) {step=1; age=0;}
    else if (step>0) {
      const s=p.steps[step-1];
      age++;
      if (s.wait==='time' && age>=s.ticks || s.wait!=='time' && i[s.wait] && !state.previous[s.wait]) {
        step=step===p.steps.length?0:step+1; age=0;
      } else if (s.wait!=='time' && age>=s.ticks) {step=-1; age=0;}
    }
    return {step,age,previous:i};
  }
  // A bounded, explicit rung representation: OR branches, series contacts, ordered actions.
  const contact=(left, cmp='=', right=true)=>({left,cmp,right});
  const not=x=>contact(x,'=',false);
  const set=(tag,value)=>({tag,value});
  function compile(raw) {
    const p=validate(raw), r=[];
    const add=(src,series,actions)=>r.push({src,branches:[series],actions});
    add('Scan setup',[],[set('NextStep','Step'),set('NextAge','Age'),set('Advanced',false)]);
    const choose=(v)=>[set('NextStep',v),set('NextAge',0),set('Advanced',true)];
    const free=()=>not('Advanced');
    add('Trip wins',[contact('Trip')],choose(-1));
    add('Reset to idle',[free(),contact('Reset')],choose(0));
    add('New start edge',[free(),contact('Step','=',0),contact('Start'),not('PrevStart')],choose(1));
    p.steps.forEach((s,n)=>{
      const gate=()=>[free(),contact('Step','=',n+1)];
      const deadline = contact('Age','>=',s.ticks-1);
      const condition = s.wait==='time'?[deadline]:[contact(s.wait),not('Prev'+s.wait)];
      add(s.id+' Complete',[...gate(),...condition],choose(n===p.steps.length-1?0:n+2));
      if(s.wait!=='time') add(s.id+' Timeout',[...gate(),deadline],choose(-1));
      add(s.id+' Wait',gate(),[set('NextAge',{add:'Age',by:1})]);
    });
    add('Commit step',[],[set('Step','NextStep'),set('Age','NextAge')]);
    for(const track of p.tracks) {
      const branches=p.steps.flatMap((s,n)=>s.on.includes(track)?[[contact('Step','=',n+1)]]:[]);
      r.push({src:'Output '+track,branches,actions:[set(track,true)],coil:true});
    }
    add('Sample edges',[],['Start',...p.sensors].map(k=>set('Prev'+k,k)));
    return r;
  }
  function stepLadder(p, r, state, raw) {
    const v={...state,...norm(p,raw)};
    const value=x=>typeof x==='string'?v[x]:x&&typeof x==='object'?v[x.add]+x.by:x;
    for(const rung of r){
      const power=rung.branches.some(b=>b.every(c=>c.cmp==='='?v[c.left]===value(c.right):v[c.left]>=value(c.right)));
      for(const a of rung.actions) {
        if(rung.coil)v[a.tag]=power;
        else if(power)v[a.tag]=value(a.value);
      }
    }
    return v;
  }
  const initialLadder=p=>({Step:0,Age:0,...Object.fromEntries(['Start',...p.sensors].map(k=>['Prev'+k,false]))});
  const literal=x=>typeof x==='boolean'?String(x).toUpperCase():typeof x==='object'?x.add+' + '+x.by:String(x);
  const condText=c=>c.cmp==='='&&typeof c.right==='boolean'?(c.right?c.left:'NOT '+c.left):c.left+' '+c.cmp+' '+literal(c.right);
  const branchesText=branches=>!branches.length?'FALSE':branches.some(b=>!b.length)?'TRUE':
    branches.map(b=>'('+b.map(condText).join(' AND ')+')').join(' OR ');
  function emitST(r) {
    return ['(* SIMULATION ONLY. Routine body; internal declarations and first-scan initialisation required. *)',
      ...r.flatMap(rung=>{
        const guard=branchesText(rung.branches);
        const actions=rung.actions.map(a=>a.tag+' := '+literal(a.value)+';');
        return ['(* '+rung.src+' *)',...(rung.coil?[rung.actions[0].tag+' := '+guard+';']:
          guard==='TRUE'?actions:['IF '+guard+' THEN',...actions.map(x=>'    '+x),'END_IF;'])];
      })].join('\n')+'\n';
  }
  // Independent strict reader for the exact ST subset emitted above. Not a vendor compiler.
  function readST(source) {
    const statements=[];
    let group=null;
    for(const line of source.replace(/\(\*[\s\S]*?\*\)/g,'').split('\n').map(s=>s.trim()).filter(Boolean)){
      if(line==='END_IF;'){if(group===null)throw Error('Orphan END_IF');group=null;continue;}
      const guard=line.match(/^IF (.+) THEN$/);
      if(guard){if(group!==null)throw Error('Unexpected nested IF');group=[];statements.push({guard:guard[1],body:group});continue;}
      const a=line.match(/^([A-Za-z][A-Za-z0-9]*) := (.+);$/);
      if(!a)throw Error('Unsupported output statement: '+line);
      (group??statements).push({tag:a[1],expr:a[2]});
    }
    if(group!==null) throw Error('Unclosed IF');
    return statements;
  }
  function stExpr(expr,v) {
    const tokens=expr.match(/>=|:=|[=()+]|-?\d+|[A-Za-z][A-Za-z0-9]*/g)??[];
    if(tokens.join('')!==expr.replace(/\s/g,''))throw Error('Unsupported ST expression');
    let i=0;
    function atom(){
      const t=tokens[i++];
      if(t==='('){const k=or();if(tokens[i++]!==')')throw Error('Missing closing parenthesis');return k;}
      if(t==='TRUE'||t==='FALSE')return t==='TRUE';
      if(/^-?\d+$/.test(t??''))return Number(t);
      if(Object.hasOwn(v,t))return v[t];
      throw Error('Unknown atom '+t);
    }
    function sum(){const a=atom();if(tokens[i]==='+'){i++;return a+atom();}return a;}
    function cmp(){if(tokens[i]==='NOT'){i++;return !cmp();}const a=sum(),op=tokens[i];if(op==='='||op==='>='){i++;const b=sum();return op==='='?a===b:a>=b;}return a;}
    function and(){let a=cmp();while(tokens[i]==='AND'){i++;const b=cmp();a=a&&b;}return a;}
    function or(){let a=and();while(tokens[i]==='OR'){i++;const b=and();a=a||b;}return a;}
    const x=or();if(i!==tokens.length)throw Error('Unexpected ST expression suffix');return x;
  }
  function stepST(p,program,state,raw){
    const v={...state,...norm(p,raw)};
    const walk=list=>list.forEach(s=>{if(s.body){if(stExpr(s.guard,v))walk(s.body);}else v[s.tag]=stExpr(s.expr,v);});
    walk(program);return v;
  }
  function simulate(raw,scenario,inject){
    const p=validate(raw), ladder=compile(p), program=readST(emitST(ladder));
    let g=initial(p), l=initialLadder(p), st=initialLadder(p);
    const faultSensor=p.sensors.includes(inject)?inject:p.sensors[0];
    const setup=new Map(p.feedback.map(f=>[f.sensor,f]));
    const onScans=new Map(p.tracks.map(k=>[k,0]));
    const trace=[];
    for(let tick=0;tick<825;tick++) {
      const before=observe(p,g.step,g.age);
      const step=g.step>0?p.steps[g.step-1]:null;
      const i={Start:tick===0||(scenario==='reset'&&tick===4),
        Trip:(scenario==='trip'||scenario==='reset')&&tick===2,
        Reset:scenario==='reset'&&tick===3};
      const prior=g.previous;
      for(const output of p.tracks)onScans.set(output,before[output]?onScans.get(output)+1:0);
      const linked=step && setup.get(step.wait);
      for(const sensor of p.sensors){
        const f=setup.get(sensor);
        const value=!!f && (f.source===null ? tick+1===f.scans : onScans.get(f.source)>=f.scans);
        i[sensor]=sensor===faultSensor && scenario==='stale' ? true :
          sensor===faultSensor && scenario==='missing' ? false : value;
      }
      g=stepGraph(p,g,i); l=stepLadder(p,ladder,l,i);st=stepST(p,program,st,i);
      const result=observe(p,g.step,g.age);
      if(JSON.stringify(result)!==JSON.stringify(observe(p,l.Step,l.Age))||
         JSON.stringify(result)!==JSON.stringify(observe(p,st.Step,st.Age))||
         p.tracks.some(k=>l[k]!==result[k]||st[k]!==result[k]))throw Error('Backend disagreement at scan '+tick);
      let explanation=null;
      if(i.Trip) explanation='Simulated trip input was sampled high.';
      else if(g.step===-1 && step) {
        const sensor=step.wait;
        const prefix=step.label+' ('+step.id+'): '+sensor+' did not produce a fresh rising edge. ';
        let why;
        if(sensor===faultSensor&&scenario==='missing')why='The scenario forced it low.';
        else if(sensor===faultSensor&&scenario==='stale')why='The scenario held it high before this step.';
        else if(!linked)why='There is no sensor response or external pulse configured.';
        else if(i[sensor]&&prior[sensor])why='It was already high; the PLC must sample a low before another rise.';
        else if(linked.source===null)why='The external pulse is set for scan '+linked.scans+'; it did not arrive during the wait.';
        else if(!trace.some(x=>x.step===step.id&&x[linked.source])&&!before[linked.source])
          why=linked.source+' was never commanded on in this step.';
        else why=linked.source+' was on for '+onScans.get(linked.source)+' consecutive scan(s) at timeout; '+linked.scans+' required.';
        explanation=prefix+why;
      }
      trace.push({tick, ms:(tick+1)*p.tickMs,before:before.step, ...result, inputs:i, explanation});
      const pendingReset=scenario==='reset'&&tick<4;
      if(!pendingReset && g.step===-1)return {trace,outcome:'fault',stop:'Replay stopped on a fault'};
      if(!pendingReset && g.step===0)return {trace,outcome:'complete',stop:'Cycle completed in the model'};
    }
    return {trace,outcome:'limit',stop:'Stopped at the 825-scan replay limit'};
  }
  const api={validate,compile,emitST,condText,literal,readST,initial,stepGraph,initialLadder,stepLadder,stepST,observe,simulate,demo};
  if(typeof module!=='undefined')module.exports=api;else root.Motion=api;
})(globalThis);
