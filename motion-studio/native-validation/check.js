'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const M = require('../core');
const fixture = require('./fixtures.json');
const graph = M.validate(fixture.graph);
const rung = M.compile(graph);
const st = M.readST(M.emitST(rung));
const inputTags = {S:'Start',A:'Ack',T:'Trip',R:'Reset'};
const letters = Object.keys(inputTags);
const outputTags = graph.tracks;
const header = ['case','fixture_scan','execution_count',...Object.values(inputTags),'Step','Age',...outputTags];
const bit = value => Number(value===true);
const assertion = (got,want,id,scan,key) => assert.strictEqual(got,want,`${id} scan ${scan}: ${key} expected ${want}, got ${got}`);

function observations() {
  const rows=[];
  for(const c of fixture.cases) {
    assert.equal(c.inputs.length,c.expected.length,c.id);
    let g=M.initial(graph), l=M.initialLadder(graph), s=M.initialLadder(graph);
    for(const [i,bits] of c.inputs.entries()) {
      const scan=i+1;
      assert(bits==='-'||/^[SATR]+$/.test(bits),'Unknown fixture signal');
      const input=Object.fromEntries(letters.map(k=>[inputTags[k],bits.includes(k)]));
      const [step,age,coilBits]=c.expected[i].split(':');
      assert.match(coilBits,/^[01]{3}$/);
      const test = [Number(step),Number(age),...Array.from(coilBits,Number)];
      g=M.stepGraph(graph,g,input); l=M.stepLadder(graph,rung,l,input); s=M.stepST(graph,st,s,input);
      const check = (name,actual) => actual.forEach((v,j)=>assertion(v,test[j],c.id,scan,`${name} ${header[j+7]}`));
      const actualG=M.observe(graph,g.step,g.age);
      check('graph',[g.step,g.age,...outputTags.map(t=>bit(actualG[t]))]);
      for(const [name,backend] of [['ladder',l],['ST',s]]) check(name,[backend.Step,backend.Age,...outputTags.map(t=>bit(backend[t]))]);
      rows.push([c.id,scan,scan,...Object.values(input).map(bit),...test]);
    }
  }
  return rows;
}

function formatCsv(rows) {return [header,...rows].map(row=>row.join(',')).join('\n')+'\n';}

function checkCaptured(text,rows) {
  const lines=text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
  assert.equal(lines.shift(),header.join(','),'Wrong capture header; use the reference format exactly');
  for(const [row,wanted] of rows.entries()){
    const [id,scan]=wanted;
    assert(row<lines.length,`Missing capture: ${id} scan ${scan}`);
    const actual=lines[row].split(',');
    assert.equal(actual.length,header.length,`${id} scan ${scan}: wrong column count`);
    // Compare the execution counter as well as IDs, staged inputs and observed results.
    actual.forEach((value,col)=>assertion(value,String(wanted[col]),id,scan,header[col]));
  }
  assert.equal(lines.length,rows.length,'Unexpected extra records after the final case');
}

function selfTest(rows){
  const csv=formatCsv(rows);
  checkCaptured(csv,rows);
  checkCaptured('\uFEFF'+csv.replace(/\n/g,'\r\n'),rows);
  const bad=(i,j,value,re)=>{const edited=rows.map(r=>r.slice());edited[i][j]=value;assert.throws(()=>checkCaptured(formatCsv(edited),rows),re);};
  bad(8,2,99,/deadline-edge scan 4: execution_count/);
  bad(8,4,0,/deadline-edge scan 4: Ack/);
  bad(8,7,1,/deadline-edge scan 4: Step/);
  bad(8,11,1,/deadline-edge scan 4: UnusedLamp/);
  assert.throws(()=>checkCaptured(formatCsv(rows.slice(0,-1)),rows),/Missing capture/);
  assert.throws(()=>checkCaptured(formatCsv([...rows,rows[0]]),rows),/extra records/);
}

try{
  const rows=observations();
  const [mode,input,extra]=process.argv.slice(2);
  if(!mode){selfTest(rows);console.log(`PASS: ${rows.length} frozen scan checks against graph, neutral ladder and interpreted ST. No vendor capture supplied.`);}
  else if(mode==='reference'&&!input) process.stdout.write(formatCsv(rows));
  else if(mode==='compare'&&input&&!extra){
    checkCaptured(fs.readFileSync(input,'utf8'),rows);
    console.log(`MATCH: ${rows.length} captured scans across ${fixture.cases.length} cases. This command does not authenticate the capture or verify native import.`);
  }else throw Error('Usage: node check.js [reference | compare captured.csv]');
}catch(e){console.error(e.message);process.exitCode=1;}
