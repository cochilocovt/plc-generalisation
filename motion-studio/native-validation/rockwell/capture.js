'use strict';

const {cases, graph} = require('../fixtures.json');

const inputTags = {S: 'Start', A: 'Ack', T: 'Trip', R: 'Reset'};
const inputsInOrder = Object.values(inputTags);
const header = ['case', 'fixture_scan', 'execution_count', ...inputsInOrder, 'Step', 'Age', ...graph.tracks];
const zeroState = ['Step', 'Age', 'PrevStart', ...graph.sensors.map(sensor => 'Prev' + sensor)];
const isBit = value => value === 0 || value === 1;
const isDint = value => Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;

// The workstation driver owns staging, execution isolation and the raw observation log.
// This module only consumes fixture inputs and independently recorded observations.
async function captureFixture(driver) {
  const rows = [header];
  for (const {id, inputs} of cases) {
    const initial = await driver.resetCase(id);
    for (const key of ['execution_count', ...zeroState]) {
      if (initial?.[key] !== 0) throw Error(`${id} initialization: ${key} expected 0, read ${initial?.[key]}`);
    }

    for (const [index, bits] of inputs.entries()) {
      const scan = index + 1;
      const location = `${id} scan ${scan}`;
      const vector = Object.freeze(Object.fromEntries(
        Object.entries(inputTags).map(([letter, tag]) => [tag, Number(bits.includes(letter))])
      ));
      const observation = await driver.runVector(id, scan, vector);
      for (const [key, expected] of [['beforeCount', index], ['afterCount', scan]]) {
        if (observation?.[key] !== expected) {
          throw Error(`${location}: ${key} expected ${expected}, read ${observation?.[key]}`);
        }
      }

      for (const tag of inputsInOrder) {
        const value = observation.inputs?.[tag];
        if (value !== vector[tag]) throw Error(`${location}: sampled ${tag} expected ${vector[tag]}, read ${value}`);
      }
      const state = ['Step', 'Age'].map(tag => {
        const value = observation.state?.[tag];
        if (!isDint(value)) throw Error(`${location}: ${tag} requires a measured DINT`);
        return value;
      });
      const outputs = graph.tracks.map(tag => {
        const value = observation.outputs?.[tag];
        if (!isBit(value)) throw Error(`${location}: ${tag} requires a measured 0 or 1`);
        return value;
      });
      rows.push([id, scan, observation.afterCount, ...inputsInOrder.map(tag => observation.inputs[tag]), ...state, ...outputs]);
    }
  }
  return rows.map(row => row.join(',')).join('\n') + '\n';
}

module.exports = {captureFixture};
