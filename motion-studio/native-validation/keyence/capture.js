'use strict';

const fs = require('node:fs');
const net = require('node:net');
const {graph, cases} = require('../fixtures.json');
const {plan} = require('./plan');
const {compile} = require('../../core');

const inputs = {S: 'Start', A: 'Ack', T: 'Trip', R: 'Reset'};
const signals = [...Object.values(inputs), ...graph.tracks];
const fixturePlan = plan({schema: 'neutral-rungs/v1', graph, rungs: compile(graph)});
const device = Object.fromEntries(fixturePlan.tags.map(tag => [tag.symbol, tag.device]));
const vectors = cases.flatMap(c => c.inputs.map((bits, i) => ({id: c.id, scan: i + 1, bits})));
const first = vectors.flatMap(({scan}, i) => scan === 1 ? [i] : []);

const ranges = {step: 300, age: 330, io: 360, after: 390, before: 420, initial: 450};
const observedWordCount = name => name === 'initial' ? first.length * 3 : vectors.length;
const select = indexes => indexes.map((index, i) => `${i ? 'OR' : 'LD'}=.S DM200 +${index}`);
const always = 'LD CR2002';

// Capture-only wrapper. The candidate list is embedded byte-for-byte between staging and sampling.
function captureList() {
  const lines = [`LD>=.S DM200 +${vectors.length}`, 'CJ #1'];
  for (const tag of ['Step', 'Age']) lines.push(...select(first), `MOV.S +0 ${device[tag]}`);
  for (const tag of ['PrevStart', 'PrevAck']) lines.push(...select(first), `RES ${device[tag]}`);
  lines.push(...select(first), 'MOV.S +0 DM201');
  first.forEach((index, i) => {
    const base = ranges.initial + 3 * i;
    lines.push(...select([index]), `MOV.S ${device.Step} DM${base}`,
      ...select([index]), `MOV.S ${device.Age} DM${base + 1}`,
      ...select([index]), `MOV MR100 DM${base + 2}`);
  });
  for (const [letter, tag] of Object.entries(inputs)) {
    const active = vectors.flatMap(({bits}, i) => bits.includes(letter) ? [i] : []);
    lines.push(...select(active), `OUT ${device[tag]}`);
  }
  lines.push(always, 'MOV.S DM200 Z1',
    always, `MOV.S DM201 DM${ranges.before}:Z1`,
    always, 'INC DM201',
    always, 'INC DM202');
  const sample = [
    always, `MOV.S ${device.Step} DM${ranges.step}:Z1`,
    always, `MOV.S ${device.Age} DM${ranges.age}:Z1`,
    always, `MOV MR100 DM${ranges.io}:Z1`,
    always, `MOV.S DM201 DM${ranges.after}:Z1`,
    always, 'INC DM200',
    'LABEL #1'
  ];
  return lines.join('\r\n') + '\r\n' + fixturePlan.text + sample.join('\r\n') + '\r\n';
}

const bit = (word, symbol) => (word >>> (Number(device[symbol].slice(2)) % 100)) & 1;
const word = value => Number.isInteger(value) && value >= -32768 && value <= 65535;
const signed = value => value > 32767 ? value - 65536 : value;

function decode(raw) {
  for (const name of Object.keys(ranges)) {
    const count = observedWordCount(name);
    if (!Array.isArray(raw?.[name]) || raw[name].length !== count || !raw[name].every(word)) {
      throw Error(`Capture requires ${count} observed words for ${name}`);
    }
  }
  if (raw.cursor !== vectors.length || raw.calls !== vectors.length) {
    throw Error(`End of run: expected cursor and invocation count ${vectors.length}, read ${raw.cursor} and ${raw.calls}`);
  }
  for (const [i, c] of cases.entries()) {
    const [step, age, relays] = raw.initial.slice(3 * i, 3 * i + 3);
    if (step || age || bit(relays, 'PrevStart') || bit(relays, 'PrevAck')) {
      throw Error(`${c.id} initialization: read Step=${step} Age=${age} PrevStart=${bit(relays, 'PrevStart')} PrevAck=${bit(relays, 'PrevAck')}`);
    }
  }
  const rows = [['case', 'fixture_scan', 'execution_count', ...Object.values(inputs), 'Step', 'Age', ...graph.tracks]];
  for (const [i, {id, scan}] of vectors.entries()) {
    const before = raw.before[i];
    const after = raw.after[i];
    if (before !== scan - 1 || after !== scan) {
      throw Error(`${id} scan ${scan}: expected invocation count ${scan - 1}→${scan}, read ${before}→${after}`);
    }
    const [start, ack, trip, reset, lampA, lampB, unusedLamp] = signals.map(symbol => bit(raw.io[i], symbol));
    rows.push([id, scan, after, start, ack, trip, reset, signed(raw.step[i]), signed(raw.age[i]), lampA, lampB, unusedLamp]);
  }
  return rows.map(row => row.join(',')).join('\n') + '\n';
}

const hostLink = {host: '127.0.0.1', port: 8501};
const replyTimeoutMs = 3000;

async function readWords(socket, replies, address, count) {
  const device = `DM${address}.U`;
  const expectedLength = count * 6 + 1; // Five digits per word, spaces, and CRLF.
  const timeout = setTimeout(() => socket.destroy(Error(`Timed out reading ${device}`)), replyTimeoutMs);
  try {
    socket.write(`RDS ${device} ${count}\r`, 'ascii');
    let reply = '';
    while (reply.length <= expectedLength && !reply.includes('\n')) {
      const {value, done} = await replies.next();
      if (done) throw Error(`Connection closed before the reply for ${device}`);
      reply += value;
    }
    if (reply.length !== expectedLength || !/^[0-9]{5}( [0-9]{5})*\r\n$/.test(reply)) {
      throw Error(`Expected ${count} unsigned words for ${device}`);
    }
    const values = reply.slice(0, -2).split(' ').map(Number);
    if (values.some(value => value > 65535)) throw Error(`Unsigned word out of range for ${device}`);
    return values;
  } finally {
    clearTimeout(timeout);
  }
}

async function capture() {
  const socket = net.createConnection(hostLink);
  socket.setEncoding('latin1');
  const replies = socket[Symbol.asyncIterator]();
  try {
    const counts = await readWords(socket, replies, 200, 3);
    const [cursor, finalCaseCount, calls] = counts;
    const expected = [vectors.length, cases.at(-1).inputs.length, vectors.length];
    if (counts.some((value, index) => value !== expected[index])) {
      throw Error(`Expected completed MotionStudioCapture counters DM200–DM202 [${expected.join(', ')}], read [${counts.join(', ')}]. Run the synthetic simulator fixture to completion and pause it.`);
    }
    const observed = {cursor, calls, finalCaseCount};
    for (const [name, address] of Object.entries(ranges)) {
      observed[name] = await readWords(socket, replies, address, observedWordCount(name));
    }
    const finalCounts = await readWords(socket, replies, 200, 3);
    if (finalCounts.some((value, index) => value !== counts[index])) {
      throw Error('MotionStudioCapture counters changed during readback. Pause the completed fixture and retry.');
    }
    decode(observed); // Reuse the initialization and per-scan readback checks.
    return observed;
  } catch (error) {
    throw Error(`Host Link ${hostLink.host}:${hostLink.port}: ${error.message}`, {cause: error});
  } finally {
    socket.destroy();
  }
}

async function main() {
  const [command, path, ...extra] = process.argv.slice(2);
  if (command === 'list' && !path) process.stdout.write(captureList());
  else if (command === 'capture' && path === undefined) {
    process.stdout.write(JSON.stringify(await capture(), null, 2) + '\n');
  } else if (command === 'decode' && path && !extra.length) {
    process.stdout.write(decode(JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))));
  } else throw Error('Usage: node capture.js list | capture | decode observed-words.json');
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {captureList, capture, decode};
