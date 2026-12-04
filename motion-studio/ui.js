'use strict';
const M=window.Motion, $=id=>document.getElementById(id);
const clone=x=>JSON.parse(JSON.stringify(x));
const key='motion-studio/graph/v1';
function loadGraph(){try{const x=localStorage.getItem(key);return x?M.validate(JSON.parse(x)):clone(M.demo);}catch{return clone(M.demo);}}
function persist(){try{localStorage.setItem(key,JSON.stringify(graph));}catch{/* Export remains available. */}}
let graph=loadGraph(), selected=0, scan=0, running=null, replay, rungs, keyencePlan;
const history=[], future=[];
const names=(t)=>t.replace(/([a-z0-9])([A-Z])/g,'$1 $2');
const remember=()=>{history.push(clone(graph));if(history.length>48)history.shift();future.length=0;};
function el(tag,content,cls){
  const n=document.createElement(tag);
  if(content!==undefined)n.textContent=content;
  if(cls)n.className=cls;
  return n;
}
function action(label,pressed,cls,handler){
  const b=el('button',label,cls);b.type='button';b.setAttribute('aria-pressed',String(pressed));b.onclick=handler;return b;
}
function stop(){if(running!==null)clearInterval(running);running=null;$('play').textContent='Play';}
function commit(change){
  const draft=clone(graph);
  try{change(draft);const valid=M.validate(draft);if(JSON.stringify(valid)!==JSON.stringify(graph))remember();graph=valid;selected=Math.min(selected,graph.steps.length-1);refresh();}
  catch(e){$('message').textContent=e.message;}
}
function chart(){
  const tbl=$('chart');tbl.replaceChildren();
  const hdr=el('tr');hdr.append(el('th','Outputs'));
  graph.steps.forEach((s,i)=>{
    const th=el('th');th.scope='col';th.dataset.step=s.id;
    const b=action(s.label,i===selected,'step',()=>{selected=i;chart();edit();$('name').focus();});
    b.prepend(el('small',s.id));th.append(b);hdr.append(th);
  });
  const head=el('thead');head.append(hdr);tbl.append(head);
  const body=el('tbody');
  graph.tracks.forEach(t=>{
    const row=el('tr'),th=el('th',names(t));th.scope='row';row.append(th);
    graph.steps.forEach((s,i)=>{
      const on=s.on.includes(t),td=el('td');td.dataset.step=s.id;
      const b=action(on?'ON':'OFF',on,'bit',()=>commit(g=>{
        const cell=g.steps[i];cell.on=on?cell.on.filter(k=>k!==t):[...cell.on,t];selected=i;
      }));
      b.setAttribute('aria-label',s.label+' · '+names(t)+(on?' on':' off'));
      td.append(b);row.append(td);
    });
    body.append(row);
  });
  const row=el('tr'),h=el('th','Advances on');h.scope='row';row.append(h);
  graph.steps.forEach(s=>{
    const td=el('td'),time=s.ticks*graph.tickMs+' ms';
    td.append(el('small',s.wait==='time'?time:s.wait+' ↑ · '+time+' timeout'));row.append(td);
  });
  body.append(row);tbl.append(body);
}
function edit(){
  const s=graph.steps[selected];
  $('period').value=graph.tickMs;$('name').value=s.label;
  $('wait').replaceChildren(new Option('After a delay','time'),...graph.sensors.map(k=>new Option(names(k)+' rises',k)));
  $('wait').value=s.wait;$('ticks').value=s.ticks;
  $('ticks-label').textContent=s.wait==='time'?'Delay (scans)':'Timeout (scans)';
  $('remove').disabled=graph.steps.length===1;$('add').disabled=graph.steps.length===8;
  $('left').disabled=selected===0;$('right').disabled=selected===graph.steps.length-1;
  $('undo').disabled=!history.length;$('redo').disabled=!future.length;
  for(const [list,kind] of [['output-signals','tracks'],['feedback-signals','sensors']]){
    const target=$(list);target.replaceChildren();
    for(const k of graph[kind]){
      const b=el('button',k+' ×');b.type='button';b.setAttribute('aria-label','Remove '+k);
      b.disabled=(kind==='tracks'&&graph.tracks.length===1)||graph.steps.some(s=>kind==='tracks'?s.on.includes(k):s.wait===k);
      b.onclick=()=>commit(g=>{g[kind]=g[kind].filter(x=>x!==k);g.feedback=g.feedback.filter(f=>f.sensor!==k&&f.source!==k);});
      target.append(b);
    }
  }
  const model=$('sensor-model');model.replaceChildren();
  if(!graph.sensors.length)model.append(el('p','Add a feedback signal in the motion graph to configure its response.','meta'));
  for(const sensor of graph.sensors){
    const row=el('div',undefined,'sensor-row'), name=names(sensor);
    const f=graph.feedback.find(f=>f.sensor===sensor);
    const source=el('select'), count=el('input');
    source.setAttribute('aria-label',name+' response');
    source.replaceChildren(new Option('No response',''),new Option('External pulse','@pulse'),
      ...graph.tracks.map(k=>new Option('Driven by '+names(k),k)));
    source.value=f?(f.source??'@pulse'):'';
    count.type='number';count.min='1';count.max=f?.source===null?'825':'100';count.step='1';
    count.value=f?.scans??2;count.disabled=!f;
    count.setAttribute('aria-label',name+(f?.source===null?' pulse scan':' response delay'));
    count.setAttribute('aria-describedby','sensor-help');
    const update=(value,ticks)=>commit(g=>{
      g.feedback=g.feedback.filter(x=>x.sensor!==sensor);
      if(value)g.feedback.push({sensor,source:value==='@pulse'?null:value,scans:ticks});
    });
    source.onchange=()=>{const value=source.value;update(value,f&&((f.source===null)===(value==='@pulse'))?f.scans:2);};
    count.onchange=()=>{
      if(!count.value||!count.checkValidity()){$('message').textContent='Choose a whole replay scan between 1 and '+count.max+'.';count.value=f.scans;return;}
      update(source.value,count.valueAsNumber);
    };
    const sourceLabel=el('label','Response'),countLabel=el('label',f?.source===null?'Pulse at scan':'Delay (scans)');
    sourceLabel.append(source);countLabel.append(count);row.append(el('strong',name),sourceLabel,countLabel);model.append(row);
  }
  const fault=$('fault-target'), was=fault.value;
  fault.replaceChildren(...graph.sensors.map(k=>new Option(names(k),k)));
  if(graph.sensors.includes(was))fault.value=was;
  for(const code of ['missing','stale']) $('scenario').querySelector('[value='+code+']').disabled=!graph.sensors.length;
  if(!$('scenario').value||$('scenario').selectedOptions[0]?.disabled)$('scenario').value='normal';
}
function show(){
  const t=replay.trace[scan];
  $('scrub').value=scan;$('next').disabled=scan===replay.trace.length-1;
  const status=$('telemetry');status.replaceChildren();
  const values={'Scan':String(t.tick+1),'Elapsed':t.ms+' ms','State':graph.steps.find(x=>x.id===t.step)?.label??t.step,
    'Outputs on':graph.tracks.filter(k=>t[k]).map(names).join(', ')||'None',
    'High inputs':Object.keys(t.inputs).filter(x=>t.inputs[x]).join(', ')||'None'};
  for(const [k,v] of Object.entries(values)){
    const p=el('span',k+': ','pill');p.append(el('strong',v));status.append(p);
  }
  const highlight=t.step==='Fault'?t.before:t.step;
  $('chart').querySelectorAll('[data-step]').forEach(x=>x.classList.toggle('scan-active',x.dataset.step===highlight));
  $('replay-note').textContent=t.step==='Fault'?(t.explanation??'Fault remains latched.')+' Outputs are off in this model.':
    'Graph, emitted ST subset and neutral ladder agree for this scan.';
  $('replay-note').classList.toggle('fault',t.step==='Fault');
}
function resetReplay(){
  stop();scan=0;$('fault-target-label').hidden=!['missing','stale'].includes($('scenario').value);
  replay=M.simulate(graph,$('scenario').value,$('fault-target').value);
  const final=replay.trace.at(-1), result=$('replay-result'), end=$('replay-end');
  result.textContent=replay.outcome==='fault'?'Fault at scan '+(final.tick+1)+': '+final.explanation:
    replay.stop+' · '+replay.trace.length+' scans';
  result.className=replay.outcome==='complete'?'result-good':'result-bad';
  end.textContent=replay.outcome==='fault'?'Inspect fault':'Inspect result';
  $('scrub').max=replay.trace.length-1;show();
}
function refreshKeyence(){
  const status=$('kv-status');
  try{
    if(!window.MotionKeyence)throw Error('The KEYENCE adapter could not load.');
    keyencePlan=window.MotionKeyence.plan({schema:'neutral-rungs/v1',graph,rungs});
    $('kvmap').textContent=keyencePlan.tags.map(({symbol,device,type,role})=>
      device.padEnd(6)+' '+symbol.padEnd(28)+' '+type.padEnd(8)+' '+role
    ).join('\n');
    status.textContent='';
  }catch(e){
    keyencePlan=null;
    $('kvmap').textContent='';
    status.textContent='KV list unavailable. '+e.message;
  }
  status.hidden=!!keyencePlan;
  $('kvfile').disabled=$('kvmapfile').disabled=!keyencePlan;
}
function refresh(){
  $('message').textContent='';chart();edit();rungs=M.compile(graph);$('st').textContent=M.emitST(rungs);
  const target=$('rungs');target.replaceChildren();
  rungs.forEach((r,i)=>{
    const row=el('div',undefined,'rung');row.append(el('b',String(i+1).padStart(2,'0')+'  '+r.src));
    const graphic=el('div',undefined,'ladder'), paths=el('div',undefined,'branches');
    for(const path of r.branches.length?r.branches:[null]){
      const segment=el('div',undefined,'branch');
      if(!path?.length)segment.append(el('code',path?'Always':'Never','contact'));
      else path.forEach(c=>segment.append(el('code',M.condText(c),'contact')));
      paths.append(segment);
    }
    const actions=el('div');
    r.actions.forEach(a=>actions.append(el('code',r.coil?a.tag:a.tag+' ← '+M.literal(a.value),r.coil?'coil':'move')));
    graphic.append(paths,actions);row.append(graphic);target.append(row);
  });
  refreshKeyence();resetReplay();persist();
}
$('edit').onsubmit=e=>{e.preventDefault();commit(g=>{const s=g.steps[selected];s.label=$('name').value.trim();s.wait=$('wait').value;s.ticks=$('ticks').valueAsNumber;});};
$('wait').onchange=()=>{$('ticks-label').textContent=$('wait').value==='time'?'Delay (scans)':'Timeout (scans)';};
$('period').onchange=()=>commit(g=>g.tickMs=$('period').valueAsNumber);
$('example').onclick=()=>{remember();graph=clone(M.demo);selected=0;$('scenario').value='normal';refresh();};
$('add').onclick=()=>commit(g=>{
  let n=1;const id=()=>('S'+String(n).padStart(2,'0'));
  while(g.steps.some(s=>s.id===id()))n++;
  g.steps.push({id:id(),label:'New step',on:[],wait:'time',ticks:3});selected=g.steps.length-1;
});
$('remove').onclick=()=>commit(g=>{g.steps.splice(selected,1);});
function move(by){commit(g=>{const to=selected+by;[g.steps[selected],g.steps[to]]=[g.steps[to],g.steps[selected]];selected=to;});}
$('left').onclick=()=>move(-1);$('right').onclick=()=>move(1);
$('replay-end').onclick=()=>{stop();scan=replay.trace.length-1;show();};
$('scenario').onchange=resetReplay;$('fault-target').onchange=resetReplay;
for(const [form,field,kind] of [['output-form','out-name','tracks'],['feedback-form','feedback-name','sensors']]){
  $(form).onsubmit=e=>{e.preventDefault();const k=$(field).value.trim();commit(g=>g[kind].push(k));if(graph[kind].includes(k))$(field).value='';};
}
$('undo').onclick=()=>{if(history.length){future.push(clone(graph));graph=history.pop();selected=Math.min(selected,graph.steps.length-1);refresh();}};
$('redo').onclick=()=>{if(future.length){history.push(clone(graph));graph=future.pop();selected=Math.min(selected,graph.steps.length-1);refresh();}};
$('scrub').oninput=()=>{stop();scan=Number($('scrub').value);show();};
$('next').onclick=()=>{stop();scan=Math.min(scan+1,replay.trace.length-1);show();};
$('play').onclick=()=>{
  if(running!==null){stop();return;}
  if(scan===replay.trace.length-1){scan=0;show();}
  $('play').textContent='Pause';
  running=setInterval(()=>{scan++;show();if(scan>=replay.trace.length-1)stop();},Math.max(180,graph.tickMs));
};
function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$('tracefile').onclick=()=>{
  const keys=Object.keys(replay.trace[0].inputs);
  const header=['scan','ms','before','after','age',...keys.map(k=>'in_'+k),...graph.tracks.map(k=>'out_'+k)];
  const rows=replay.trace.map(x=>[x.tick+1,x.ms,x.before,x.step,x.age,...keys.map(k=>Number(x.inputs[k])),...graph.tracks.map(k=>Number(x[k]))]);
  download('motion-replay.csv',[header,...rows].map(row=>row.join(',')).join('\n')+'\n');
};
$('save').onclick=()=>download('motion-graph.json',JSON.stringify(graph,null,2)+'\n');
$('stfile').onclick=()=>download('motion-simulation.st',M.emitST(rungs));
$('ldfile').onclick=()=>download('motion-neutral-rungs.json',JSON.stringify({schema:'neutral-rungs/v1',graph,rungs},null,2)+'\n');
$('kvfile').onclick=()=>download('motion-kv-list.txt',keyencePlan.text);
$('kvmapfile').onclick=()=>{
  const rows=keyencePlan.tags.map(({symbol,device,type,role})=>[symbol,device,type,role].join(','));
  download('motion-kv-device-map.csv',['symbol,device,type,role',...rows].join('\r\n')+'\r\n');
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const f=$('file').files[0];if(!f)return;
  try{
    if(f.size>50000)throw Error('Graph file exceeds the 50 KB import limit.');
    const loaded=M.validate(JSON.parse(await f.text()));remember();graph=loaded;selected=0;refresh();
  }catch(e){$('message').textContent='Import rejected: '+e.message;}
  finally{$('file').value='';}
};
refresh();
