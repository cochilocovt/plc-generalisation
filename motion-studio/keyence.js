/* KEYENCE List Editor adapter for ordered Motion Studio rungs. */
(function (root) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const Motion = inNode ? require('./core') : root.Motion;

  function equalRung(expected, actual) {
    if (Object.is(expected, actual)) return true;
    if (!expected || !actual || typeof expected !== 'object' || typeof actual !== 'object') return false;
    if (Object.getPrototypeOf(expected) !== Object.getPrototypeOf(actual)) return false;
    if (Array.isArray(expected) && expected.length !== actual.length) return false;
    const ownEnumerableKeys = value => Reflect.ownKeys(value).filter(key => Object.prototype.propertyIsEnumerable.call(value, key));
    const keys = ownEnumerableKeys(expected);
    return keys.length === ownEnumerableKeys(actual).length &&
      keys.every(key => Object.prototype.propertyIsEnumerable.call(actual, key) && equalRung(expected[key], actual[key]));
  }

  function plan(bundle) {
    if (bundle?.schema !== 'neutral-rungs/v1' || Object.keys(bundle).sort().join() !== 'graph,rungs,schema' || !Array.isArray(bundle.rungs))
      throw Error('Expected a neutral-rungs/v1 export with graph and ordered rungs');
    const graph = Motion.validate(bundle.graph);
    const canonical = Motion.compile(graph);
    for (let i = 0; i < Math.max(canonical.length, bundle.rungs.length); i++)
      if (!equalRung(canonical[i], bundle.rungs[i])) throw Error(`Neutral rung ${i + 1} (${canonical[i]?.src ?? 'after end'}) differs from the compiler output`);

    const bits = [
      ...['Start', 'Reset', 'Trip', ...graph.sensors].map(symbol => [symbol, 'input']),
      ...graph.tracks.map(symbol => [symbol, 'output']),
      ['Advanced', 'state'],
      ...['Start', ...graph.sensors].map(symbol => ['Prev' + symbol, 'history'])
    ];
    const tags = [
      ...bits.map(([symbol, role], i) => ({symbol, device: `MR${(Math.floor(i / 16) + 1) * 100 + i % 16}`, type: 'BOOL', role})),
      ...['Step', 'Age', 'NextStep', 'NextAge'].map((symbol, i) => ({symbol, device: `DM${i}`, type: 'signed16', role: 'state'}))
    ];
    const devices = Object.fromEntries(tags.map(t => [t.symbol, t.device]));
    const dev = name => { if (!devices[name]) throw Error(`Unmapped symbol: ${name}`); return devices[name]; };
    const value = x => typeof x === 'number' ? (x >= 0 ? '+' : '') + x : dev(x);
    const guard = path => path.length ? path.map((c, i) => {
      const prefix = i ? 'AND' : 'LD';
      if (typeof c.right === 'boolean') return `${c.right ? prefix : (i ? 'ANB' : 'LDB')} ${dev(c.left)}`;
      return `${prefix}${c.cmp === '=' ? '=' : '>='}.S ${dev(c.left)} ${value(c.right)}`;
    }) : ['LD CR2002'];
    const lines = [];
    for (const rung of canonical) {
      if (rung.src === 'Sample edges') {
        for (const a of rung.actions) lines.push(`LD ${dev(a.value)}`, `OUT ${dev(a.tag)}`);
      } else if (rung.coil) {
        if (!rung.branches.length) {
          // Complementary contacts generate a false condition without relying on an assumed system relay.
          lines.push(`LD ${dev(rung.actions[0].tag)}`, `ANB ${dev(rung.actions[0].tag)}`);
        } else {
          rung.branches.forEach((path, i) => {
            if (path.length !== 1 || path[0].left !== 'Step' || path[0].cmp !== '=') throw Error('Unsupported output branch');
            lines.push(`${i ? 'OR' : 'LD'}=.S ${dev(path[0].left)} ${value(path[0].right)}`);
          });
        }
        lines.push(`OUT ${dev(rung.actions[0].tag)}`);
      } else {
        if (rung.branches.length !== 1) throw Error(`Unsupported branches: ${rung.src}`);
        for (const a of rung.actions) {
          lines.push(...guard(rung.branches[0]));
          if (typeof a.value === 'boolean') lines.push(`${a.value ? 'SET' : 'RES'} ${dev(a.tag)}`);
          else if (typeof a.value === 'object') {
            if (a.value.by !== 1) throw Error('Unsupported increment');
            lines.push(`MOV.S ${dev(a.value.add)} ${dev(a.tag)}`, ...guard(rung.branches[0]), `INC ${dev(a.tag)}`);
          }
          else lines.push(`MOV.S ${value(a.value)} ${dev(a.tag)}`);
        }
      }
    }
    return {schema: 'keyence-list-plan/v1', status: 'unverified', profile: 'KV-8000 / KV STUDIO 12.41 (provisional)', tags, text: lines.join('\r\n') + '\r\n'};
  }

  if (inNode) module.exports = {plan};
  else root.MotionKeyence = {plan};
})(globalThis);
