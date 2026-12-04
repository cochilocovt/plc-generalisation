'use strict';

const fs = require('node:fs');
const Motion = require('../../core');
const {plan} = require('../../keyence');

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

function fromGraph(source) {
  const graph = Motion.validate(source);
  return {schema: 'neutral-rungs/v1', graph, rungs: Motion.compile(graph)};
}

if (require.main === module) {
  try {
    const [path, graphPath, ...extra] = process.argv.slice(2);
    let bundle;
    if (path === undefined) {
      bundle = fromGraph(require('../fixtures.json').graph);
    } else if (path === '--graph' && graphPath && !extra.length) {
      const stat = fs.statSync(graphPath);
      if (!stat.isFile()) throw Error('Expected an exported Motion Studio graph file');
      if (stat.size > 50000) throw Error('Graph file exceeds the 50 KB import limit');
      bundle = fromGraph(readJson(graphPath));
    } else if (path !== '--graph' && graphPath === undefined) {
      bundle = readJson(path);
    } else {
      throw Error('Usage: node plan.js [motion-neutral-rungs.json | --graph motion-graph.json]');
    }
    process.stdout.write(plan(bundle).text);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = {plan};
