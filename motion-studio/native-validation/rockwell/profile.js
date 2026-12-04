'use strict';

const fs = require('node:fs');
const {createHash} = require('node:crypto');

const ideFields = ['build', 'catalog', 'projectRevision', 'program', 'routine', 'blankSha256'];
const echoFields = ['build', 'catalog', 'firmware'];

function checkSection(expected, observed, section, fields) {
  for (const [label, profile] of [['Pinned', expected], ['Observed', observed]]) {
    if (profile?.schema !== 'rockwell-profile/v1') throw Error(`${label} profile requires rockwell-profile/v1`);
    for (const field of fields) {
      const value = profile[section]?.[field];
      if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
        throw Error(`${label} profile requires ${section}.${field}`);
      }
    }
  }
  for (const field of fields) {
    if (expected[section][field] !== observed[section][field]) {
      throw Error(`${section}.${field}: pinned ${expected[section][field]}, observed ${observed[section][field]}`);
    }
  }
}

function checkProfile(mode, expected, observed, blankBytes) {
  if (mode !== 'ide' && mode !== 'echo') throw Error('Profile mode must be ide or echo');
  checkSection(expected, observed, 'studio5000', ideFields);
  const {blankSha256} = expected.studio5000;
  if (!/^[a-f0-9]{64}$/.test(blankSha256)) throw Error('studio5000.blankSha256 requires lowercase SHA-256 hex');
  if (!blankBytes.length) throw Error('Blank routine export file is empty');
  const actual = createHash('sha256').update(blankBytes).digest('hex');
  if (actual !== blankSha256) throw Error(`Blank export SHA-256: pinned ${blankSha256}, read ${actual}`);
  if (mode === 'echo') checkSection(expected, observed, 'echo', echoFields);
}

if (require.main === module) {
  try {
    const [mode, pinnedPath, observedPath, blankPath, ...extra] = process.argv.slice(2);
    if (!blankPath || extra.length) throw Error('Usage: node profile.js <ide|echo> pinned.json observed.json blank.L5X');
    const readJson = path => JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
    checkProfile(mode, readJson(pinnedPath), readJson(observedPath), fs.readFileSync(blankPath));
    console.log(`MATCH: ${mode} profile fields and blank file hash. Workstation verification is separate.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {checkProfile};
