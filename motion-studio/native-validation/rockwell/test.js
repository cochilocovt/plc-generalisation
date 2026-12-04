'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const Motion = require('../../core');
const {graph, cases} = require('../fixtures.json');
const {plan} = require('./plan');
const {captureFixture} = require('./capture');
const {checkProfile} = require('./profile');

const bundle = {schema: 'neutral-rungs/v1', graph, rungs: Motion.compile(graph)};
const clone = value => JSON.parse(JSON.stringify(value));
const inputTags = {S: 'Start', A: 'Ack', T: 'Trip', R: 'Reset'};

function testPlan() {
  const result = plan(bundle);
  assert.equal(result.status, 'unverified');
  assert.equal(result.profile, null);
  assert.deepEqual(result, plan(clone(bundle)));
  assert.deepEqual(result.tags.map(({name, type, scope}) => [name, type, scope]), [
    ...['Start', 'Reset', 'Trip', 'Ack', 'LampA', 'LampB', 'UnusedLamp'].map(tag => ['MS_' + tag, 'BOOL', 'program']),
    ...['Step', 'Age', 'NextStep', 'NextAge'].map(tag => ['MS_' + tag, 'DINT', 'program']),
    ...['Advanced', 'PrevStart', 'PrevAck'].map(tag => ['MS_' + tag, 'BOOL', 'program'])
  ]);
  const neutral = bundle.rungs.map(rung => rung.src);
  assert.deepEqual(result.rungs.map(rung => rung.source), [...neutral, 'Sample edges']);
  assert.deepEqual(result.rungs.find(rung => rung.source === 'Output LampA'), {
    source: 'Output LampA',
    paths: [[{op: 'EQ', args: ['MS_Step', 1]}], [{op: 'EQ', args: ['MS_Step', 3]}]],
    actions: [{op: 'OTE', args: ['MS_LampA']}]
  });
  assert.deepEqual(result.rungs.find(rung => rung.source === 'Output UnusedLamp').paths, [[{op: 'AFI', args: []}]]);

  const reject = (mutate, pattern) => {
    const changed = clone(bundle);
    mutate(changed);
    assert.throws(() => plan(changed), pattern);
  };
  reject(b => { b.schema = 'neutral-rungs/v2'; }, /Expected a neutral-rungs\/v1 export/);
  reject(b => { b.profile = 'guessed'; }, /Expected a neutral-rungs\/v1 export/);
  reject(b => { b.graph.tracks[0] = 'aCK'; }, /unique signal names/);
  reject(b => { b.graph.tracks[0] = 'PrevAck'; }, /unique signal names/);
  reject(b => { b.rungs[1].actions.reverse(); }, /Neutral rung 2 \(Trip wins\)/);
  reject(b => { [b.rungs[1], b.rungs[2]] = [b.rungs[2], b.rungs[1]]; }, /Neutral rung 2 \(Trip wins\)/);
  reject(b => { b.rungs[1].branches[0][0].cmp = '<>'; }, /Neutral rung 2 \(Trip wins\)/);
  reject(b => { b.rungs[0].actions[0].value = 'Local:1:I.Data'; }, /Neutral rung 1 \(Scan setup\)/);
  reject(b => { b.rungs.pop(); }, /Sample edges/);
  reject(b => { b.rungs.push(b.rungs[0]); }, /after end/);
  reject(b => { b.rungs.find(r => r.src === 'Output UnusedLamp').branches = [[]]; }, /Output UnusedLamp/);

  // Evaluate plan objects against the frozen observations, separately from the neutral evaluator.
  const contacts = {
    AFI: () => false,
    XIC: ([tag], v) => v[tag] === 1,
    XIO: ([tag], v) => v[tag] === 0,
    EQ: ([tag, literal], v) => v[tag] === literal,
    GE: ([tag, literal], v) => v[tag] >= literal
  };
  const actions = {
    MOVE: ([src, dest], v) => { v[dest] = typeof src === 'number' ? src : v[src]; },
    ADD: ([src, delta, dest], v) => { v[dest] = v[src] + delta; },
    OTL: ([tag], v) => { v[tag] = 1; },
    OTU: ([tag], v) => { v[tag] = 0; }
  };
  let count = 0;
  for (const {id, inputs, expected} of cases) {
    const values = Object.fromEntries(result.tags.map(tag => [tag.name, 0]));
    values.MS_UnusedLamp = 1;
    for (const [index, bits] of inputs.entries()) {
      for (const [letter, tag] of Object.entries(inputTags)) values['MS_' + tag] = Number(bits.includes(letter));
      for (const rung of result.rungs) {
        const power = rung.paths.some(path => path.every(({op, args}) => contacts[op](args, values)));
        for (const {op, args} of rung.actions) {
          if (op === 'OTE') values[args[0]] = Number(power);
          else if (power) actions[op](args, values);
        }
      }
      const coils = graph.tracks.map(tag => values['MS_' + tag]).join('');
      assert.equal([values.MS_Step, values.MS_Age, coils].join(':'), expected[index], `${id} scan ${index + 1}`);
      count++;
    }
  }
  console.log(`PASS: Rockwell plan mapping, 11 export rejections, and ${count} offline plan observations.`);
}

function testProfile() {
  const bytes = Buffer.from('test bytes for the hash check');
  const pinned = {
    schema: 'rockwell-profile/v1',
    studio5000: {
      build: 'test IDE build',
      catalog: 'test IDE catalog',
      projectRevision: 'test project revision',
      program: 'test program',
      routine: 'test routine',
      blankSha256: createHash('sha256').update(bytes).digest('hex')
    }
  };
  const observed = clone(pinned);
  checkProfile('ide', pinned, observed, bytes);
  assert.throws(() => checkProfile('echo', pinned, observed, bytes), /Pinned profile requires echo.build/);
  delete observed.studio5000.projectRevision;
  assert.throws(() => checkProfile('ide', pinned, observed, bytes), /Observed profile requires studio5000.projectRevision/);
  observed.studio5000.projectRevision = 'different project revision';
  assert.throws(() => checkProfile('ide', pinned, observed, bytes), /studio5000.projectRevision: pinned/);
  observed.studio5000.projectRevision = pinned.studio5000.projectRevision;
  assert.throws(() => checkProfile('ide', pinned, observed, Buffer.alloc(0)), /Blank routine export file is empty/);
  assert.throws(() => checkProfile('ide', pinned, observed, Buffer.from('changed')), /Blank export SHA-256: pinned/);
  pinned.echo = {build: 'test Echo build', catalog: 'test Echo catalog', firmware: 'test firmware'};
  observed.echo = clone(pinned.echo);
  checkProfile('echo', pinned, observed, bytes);
  observed.echo.firmware = 'different firmware';
  assert.throws(() => checkProfile('echo', pinned, observed, bytes), /echo.firmware: pinned/);
  console.log('PASS: exact profile and baseline hash checks, with 6 prerequisite rejections (test metadata).');
}

function stubDriver() {
  let count;
  const calls = [];
  return {
    calls,
    async resetCase(id) {
      calls.push(id);
      count = 0;
      return {execution_count: count, Step: 0, Age: 0, PrevStart: 0, PrevAck: 0};
    },
    async runVector(id, scan, inputs) {
      calls.push([id, scan, inputs]);
      return {
        beforeCount: count,
        afterCount: ++count,
        inputs: {...inputs},
        state: {Step: -13, Age: 52},
        outputs: {LampA: 0, LampB: 1, UnusedLamp: 1}
      };
    }
  };
}

async function testCapture() {
  const driver = stubDriver();
  const lines = (await captureFixture(driver)).trimEnd().split('\n');
  assert.equal(lines[0], 'case,fixture_scan,execution_count,Start,Ack,Trip,Reset,Step,Age,LampA,LampB,UnusedLamp');
  // Intentionally different from acceptance values to prove CSV uses driver readbacks.
  assert.equal(lines[1], 'early-edge,1,1,1,0,0,0,-13,52,0,1,1');
  assert.equal(lines.at(-1), 'trip-reset-held-start,6,6,1,0,0,0,-13,52,0,1,1');
  assert.equal(lines.length, 28);
  assert.deepEqual(driver.calls.filter(call => typeof call === 'string'), cases.map(c => c.id));
  assert.deepEqual(driver.calls[2], ['early-edge', 2, {Start: 0, Ack: 1, Trip: 0, Reset: 0}]);
  assert.deepEqual(driver.calls.at(-5), ['trip-reset-held-start', 2, {Start: 0, Ack: 0, Trip: 1, Reset: 1}]);

  const reject = async (method, mutate, pattern) => {
    const bad = stubDriver();
    const original = bad[method];
    bad[method] = async (...args) => {
      const response = await original(...args);
      mutate(response);
      return response;
    };
    await assert.rejects(captureFixture(bad), pattern);
    assert.equal(bad.calls.length, method === 'resetCase' ? 1 : 2);
  };
  await reject('resetCase', snapshot => { snapshot.PrevAck = 1; }, /early-edge initialization: PrevAck/);
  await reject('runVector', obs => { obs.beforeCount = 1; }, /early-edge scan 1: beforeCount expected 0, read 1/);
  await reject('runVector', obs => { obs.afterCount = 0; }, /early-edge scan 1: afterCount expected 1, read 0/);
  await reject('runVector', obs => { obs.afterCount = 2; }, /early-edge scan 1: afterCount expected 1, read 2/);
  await reject('runVector', obs => { delete obs.inputs.Ack; }, /early-edge scan 1: sampled Ack/);
  await reject('runVector', obs => { obs.inputs.Start = 0; }, /early-edge scan 1: sampled Start/);
  await reject('runVector', obs => { obs.state.Age = 2147483648; }, /early-edge scan 1: Age requires a measured DINT/);
  await reject('runVector', obs => { obs.outputs.UnusedLamp = true; }, /early-edge scan 1: UnusedLamp requires a measured 0 or 1/);
  console.log('PASS: capture interface ordering, measured-value passthrough, and 8 malformed readback rejections (test driver).');
}

async function main() {
  testPlan();
  testProfile();
  await testCapture();
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
