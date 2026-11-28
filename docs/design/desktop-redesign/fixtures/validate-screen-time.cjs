'use strict';

// Review-only integer timelines. No operating-system or browser access.
const fs = require('node:fs');
const { isDeepStrictEqual } = require('node:util');
const path = require('node:path');
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'screen-time.json'), 'utf8')).cases;
let failures = 0;

function evaluate(test, read) {
  const state = { apps: false, sites: false, idle: false, lock: false, sleep: false };
  const grants = new Set();
  const revoked = new Set();
  let appTicks = new Set();
  let siteTicks = [];
  const events = test.events || [];
  for (let t = 0; t <= read.at; t++) {
    for (const [at, kind, value] of events) {
      if (at !== t) continue;
      if (kind === 'grant') { grants.add(value); revoked.delete(value); }
      else if (kind === 'revoke') { grants.delete(value); revoked.add(value); }
      else if (kind === 'delete') {
        if (value === 'all' || value === 'apps') appTicks.clear();
        if (value === 'all' || value === 'sites') siteTicks = [];
      } else state[kind] = value;
    }
    if (test.retention !== undefined) {
      appTicks = new Set([...appTicks].filter(tick => tick >= t - test.retention));
      siteTicks = siteTicks.filter(entry => entry.tick >= t - test.retention);
    }
    if (t === read.at || state.idle || state.lock || state.sleep) continue;
    if (state.apps && (test.app || []).some(([start, end]) => start <= t && t < end)) appTicks.add(t);
    if (state.sites) {
      for (const [start, end, host] of test.site || []) {
        if (start <= t && t < end && grants.has(host)) siteTicks.push({ tick: t, host });
      }
    }
  }
  const selected = read.host ? siteTicks.filter(entry => entry.host === read.host) : siteTicks;
  const siteTimes = new Set(selected.map(entry => entry.tick));
  const allTimes = new Set([...appTicks, ...siteTicks.map(entry => entry.tick)]);
  const appState = !state.apps ? 'off' : appTicks.size ? 'populated' : 'empty';
  const siteState = !state.sites ? 'off' : read.host && revoked.has(read.host) ? 'revoked' : siteTimes.size ? 'populated' : 'empty';
  return [appState, siteState, appTicks.size, siteTimes.size, allTimes.size];
}

for (const test of cases) {
  for (const read of test.reads) {
    const observed = evaluate(test, read);
    const ok = isDeepStrictEqual(observed, read.expect);
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${test.name} at ${read.at}${read.host ? ` host=${read.host}` : ''}: expected ${JSON.stringify(read.expect)} observed ${JSON.stringify(observed)}`);
  }
}
console.log(`${cases.length} matrix cases; ${failures} mismatches`);
if (failures) process.exitCode = 1;
