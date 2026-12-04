'use strict';

const fs = require('node:fs');
const {isDeepStrictEqual} = require('node:util');
const Motion = require('../../core');

const tagName = symbol => 'MS_' + symbol;
const operand = value => typeof value === 'string' ? tagName(value) : value;
const instruction = (op, ...args) => ({op, args});

function contact({left, cmp, right}) {
  if (typeof right === 'boolean') return instruction(right ? 'XIC' : 'XIO', tagName(left));
  return instruction(cmp === '=' ? 'EQ' : 'GE', tagName(left), right);
}

function action({tag, value}) {
  const dest = tagName(tag);
  if (typeof value === 'boolean') return instruction(value ? 'OTL' : 'OTU', dest);
  if (typeof value === 'object') return instruction('ADD', tagName(value.add), value.by, dest);
  return instruction('MOVE', operand(value), dest);
}

function planRung({src, branches, actions, coil}) {
  if (src === 'Sample edges') {
    return actions.map(({tag, value}) => ({
      source: src,
      paths: [[instruction('XIC', tagName(value))]],
      actions: [instruction('OTE', tagName(tag))]
    }));
  }

  return [{
    source: src,
    paths: branches.length ? branches.map(path => path.map(contact)) : [[instruction('AFI')]],
    actions: coil ? [instruction('OTE', tagName(actions[0].tag))] : actions.map(action)
  }];
}

function plan(bundle) {
  if (bundle?.schema !== 'neutral-rungs/v1' ||
      Object.keys(bundle).sort().join() !== 'graph,rungs,schema' || !Array.isArray(bundle.rungs)) {
    throw Error('Expected a neutral-rungs/v1 export with graph and ordered rungs');
  }

  const graph = Motion.validate(bundle.graph);
  const canonical = Motion.compile(graph);
  // Only compiler-produced programs are in scope. Reject extensions and manual rung edits.
  for (let i = 0; i < Math.max(canonical.length, bundle.rungs.length); i++) {
    if (!isDeepStrictEqual(canonical[i], bundle.rungs[i])) {
      throw Error(`Neutral rung ${i + 1} (${canonical[i]?.src ?? 'after end'}) differs from the compiler output`);
    }
  }

  const inputs = ['Start', 'Reset', 'Trip', ...graph.sensors];
  const tags = [
    ...inputs.map(symbol => [symbol, 'BOOL', 'input']),
    ...graph.tracks.map(symbol => [symbol, 'BOOL', 'output']),
    ...['Step', 'Age', 'NextStep', 'NextAge'].map(symbol => [symbol, 'DINT', 'state']),
    ['Advanced', 'BOOL', 'state'],
    ...['Start', ...graph.sensors].map(symbol => ['Prev' + symbol, 'BOOL', 'history'])
  ].map(([symbol, type, role]) => ({symbol, name: tagName(symbol), type, role, scope: 'program'}));

  return {
    schema: 'rockwell-ladder-plan/v1',
    status: 'unverified',
    profile: null,
    tags,
    rungs: bundle.rungs.flatMap(planRung)
  };
}

if (require.main === module) {
  try {
    const [path, ...extra] = process.argv.slice(2);
    if (extra.length) throw Error('Usage: node plan.js [motion-neutral-rungs.json]');
    const graph = require('../fixtures.json').graph;
    const bundle = path === undefined
      ? {schema: 'neutral-rungs/v1', graph, rungs: Motion.compile(graph)}
      : JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
    process.stdout.write(JSON.stringify(plan(bundle), null, 2) + '\n');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {plan};
