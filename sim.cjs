// Fit-First simulation. Run: node sim.cjs
// Writes results/results.md and results/results.json.
// Every number it produces is SIMULATED from the assumptions in gate.js.
'use strict';
const fs = require('fs');
const path = require('path');
const F = require('./gate.js');

const SEED = 20261205;
const N = 20000;           // synthetic shoppers per population run
const N_SCENARIO = 2000;   // scans per scenario test
const EXTRA_SEEDS = [1, 2, 3, 4, 5];

const emptyTally = F.emptyTally;
const add = F.addToTally;
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : 'n/a');
const frac = (a, b) => `${a.toLocaleString('en-US')} / ${b.toLocaleString('en-US')} = ${pct(a, b)}`;
const num = (a, b) => (b ? a / b : NaN);

const runPopulation = (policyKey, seed) => F.simulatePopulation(policyKey, seed, N);

const SCENARIOS = {
  O:  { label: 'Ordinary: standing, fitted clothes, good light, skin III-IV, near fit model', o: { group: 'near', skin: 'III-IV', poorLight: false, loose: false } },
  F1: { label: 'F1: skin V-VI in poor light (near fit model)', o: { group: 'near', skin: 'V-VI', poorLight: true, loose: false } },
  F2: { label: 'F2: wheelchair user scanned seated', o: { group: 'seated', poorLight: false, loose: false } },
  F3: { label: 'F3: loose hoodie during scan (near fit model, good light)', o: { group: 'near', poorLight: false, loose: true } },
  F4: { label: 'F4: body larger than the pattern range (chest 140 cm)', o: { group: 'plus', poorLight: false, loose: false, trueM: { chest: 140, waist: 130, hip: 140 } } }
};

function runScenario(key, policyKey, seed) {
  const rng = F.makeRng(seed);
  const shopperRng = F.makeRng(seed ^ 0xabc);
  const t = emptyTally();
  for (let i = 0; i < N_SCENARIO; i++) add(t, F.runOrder(rng, F.sampleShopper(shopperRng, SCENARIOS[key].o), policyKey));
  return t;
}

// ---------------------------------------------------------------------
const policies = Object.keys(F.POLICIES);
const results = { seed: SEED, n: N, nScenario: N_SCENARIO, assumptions: F.ASSUMPTIONS, population: F.POPULATION, runs: {}, scenarios: {}, seeds: {} };
for (const p of policies) results.runs[p] = runPopulation(p, SEED);
for (const sc of Object.keys(SCENARIOS)) {
  results.scenarios[sc] = {};
  for (const p of policies) results.scenarios[sc][p] = runScenario(sc, p, SEED);
}
// Seed spread for the adopted gate and v1, to show how much one run can move.
for (const p of ['V1_lightOnly', 'C_v2']) {
  results.seeds[p] = EXTRA_SEEDS.map((s) => {
    const r = runPopulation(p, s);
    const g = {};
    for (const k of Object.keys(r.byGroup)) g[k] = num(r.byGroup[k].fit, r.byGroup[k].cut);
    return { seed: s, overallFirstFit: num(r.all.fit, r.all.cut), byGroup: g };
  });
}

// ---------------------------------------------------------------------
// Markdown report
// ---------------------------------------------------------------------
const groups = ['near', 'plus', 'maternity', 'seated'];
const groupName = { near: 'Near fit model', plus: 'Plus-size', maternity: 'Maternity', seated: 'Seated' };
const L = [];
L.push('# Fit-First simulation results');
L.push('');
L.push(`**SIMULATED.** Seed ${SEED}; ${N.toLocaleString('en-US')} synthetic shoppers per policy (the same shoppers for every policy); ${N_SCENARIO.toLocaleString('en-US')} scans per scenario. Every error size is an assumption listed in \`gate.js\`. These numbers test the decision logic, not real scan accuracy.`);
L.push('');
L.push('## Metric definitions (denominators)');
L.push('');
L.push('| Metric | Numerator | Denominator |');
L.push('|---|---|---|');
L.push('| Served rate | garments cut | orders |');
L.push('| First-fit rate | garments that fit (chest, waist, hip each within ±2 cm) | garments cut |');
L.push('| Silent-misfit rate | garments cut automatically that do not fit | orders |');
L.push('| Tailor-review rate | orders sent to a tailor | orders |');
L.push('| Low confidence on first scan | orders whose first scan failed the gate | orders |');
L.push('| Rescan success | rescans that passed the gate | rescans attempted |');
L.push('| Safety cost per order | tailor reviews + alterations + remakes (EUR, assumed prices) | orders |');
L.push('');

function groupTable(run, title) {
  L.push(`### ${title}`);
  L.push('');
  L.push('| Group | Orders | Served | First-fit | Silent misfits | Tailor review | Refused (range) | Abandoned (loose) | Cost/order |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  const rows = [...groups.map((g) => [groupName[g], run.byGroup[g]]), ['**All**', run.all]];
  for (const [name, t] of rows) {
    L.push(`| ${name} | ${t.orders.toLocaleString('en-US')} | ${frac(t.cut, t.orders)} | ${frac(t.fit, t.cut)} | ${frac(t.autoMisfit, t.orders)} | ${frac(t.tailor, t.orders)} | ${t.refusedRange} | ${t.abandoned} | €${(t.cost / t.orders).toFixed(2)} |`);
  }
  const ff = groups.map((g) => num(run.byGroup[g].fit, run.byGroup[g].cut));
  const worst = Math.min(...ff), best = Math.max(...ff);
  L.push('');
  L.push(`Worst-to-best first-fit ratio: ${(worst * 100).toFixed(1)} / ${(best * 100).toFixed(1)} = **${(worst / best).toFixed(2)}** (bar: ≥ 0.90).`);
  L.push('');
}

L.push('## 1. Policy comparison (whole population)');
L.push('');
L.push('| Policy | First-fit (of cut) | Silent misfits (of orders) | Tailor review | Served | Cost/order | Worst group first-fit | Worst/best ratio |');
L.push('|---|---|---|---|---|---|---|---|');
for (const p of policies) {
  const r = results.runs[p];
  const ff = groups.map((g) => [g, num(r.byGroup[g].fit, r.byGroup[g].cut)]);
  const worst = ff.reduce((a, b) => (b[1] < a[1] ? b : a));
  const best = Math.max(...ff.map((x) => x[1]));
  L.push(`| ${F.POLICIES[p].label} | ${pct(r.all.fit, r.all.cut)} | ${pct(r.all.autoMisfit, r.all.orders)} | ${pct(r.all.tailor, r.all.orders)} | ${pct(r.all.cut, r.all.orders)} | €${(r.all.cost / r.all.orders).toFixed(2)} | ${groupName[worst[0]]} ${(worst[1] * 100).toFixed(1)}% | ${(worst[1] / best).toFixed(2)} |`);
}
L.push('');

L.push('## 2. Results by body group');
L.push('');
groupTable(results.runs.V1_lightOnly, 'v1 (lighting-only gate, before testing)');
groupTable(results.runs.C_v2, 'v2 (adopted: rescan, then route)');
groupTable(results.runs.OFF, 'Safeguard removed (changed scenario)');

L.push('## 3. Ethical-analysis inputs: options A, B, C');
L.push('');
L.push('Low confidence on the first scan, and whether a rescan helps, by group (these replace the illustrative 5% / 40% rates):');
L.push('');
L.push('| Policy | Group | Low confidence on first scan | Rescans attempted | Rescan success | Chose tailor instead (skip) |');
L.push('|---|---|---|---|---|---|');
for (const p of ['C_rescanAll', 'C_v2']) {
  for (const g of groups) {
    const t = results.runs[p].byGroup[g];
    L.push(`| ${p === 'C_v2' ? 'C2 targeted' : 'C1 everyone'} | ${groupName[g]} | ${frac(t.lowConfFirst, t.orders)} | ${t.rescanned} | ${frac(t.rescanReady, t.rescanned)} | ${t.skipped} |`);
  }
}
L.push('');
L.push('| Option | Group | Garments that did not fit | Sent to tailor (slow lane) | Silent misfits |');
L.push('|---|---|---|---|---|');
for (const p of ['A_cutAnyway', 'B_refuseRoute', 'C_rescanAll', 'C_v2']) {
  for (const g of groups) {
    const t = results.runs[p].byGroup[g];
    L.push(`| ${F.POLICIES[p].label} | ${groupName[g]} | ${frac(t.cut - t.fit, t.cut)} | ${frac(t.tailor, t.orders)} | ${frac(t.autoMisfit, t.orders)} |`);
  }
}
L.push('');
L.push('Note: seated and loose-clothing rules are identical across A, B and C, so the comparison isolates the low-confidence decision.');
L.push('');

L.push('## 4. Skin band and lighting (v1 vs v2)');
L.push('');
L.push('The system never labels skin tone; bands are a test-set stratum only.');
L.push('');
L.push('| Stratum | v1 first-fit | v2 first-fit | v2 tailor review | v2 silent misfits | A (cut anyway) silent misfits |');
L.push('|---|---|---|---|---|---|');
for (const k of Object.keys(results.runs.C_v2.bySkinLight).sort()) {
  const a = results.runs.V1_lightOnly.bySkinLight[k], b = results.runs.C_v2.bySkinLight[k], c = results.runs.A_cutAnyway.bySkinLight[k];
  L.push(`| ${k} | ${frac(a.fit, a.cut)} | ${frac(b.fit, b.cut)} | ${frac(b.tailor, b.orders)} | ${frac(b.autoMisfit, b.orders)} | ${frac(c.autoMisfit, c.orders)} |`);
}
L.push('');

L.push('## 5. Ordinary use and failure conditions');
L.push('');
L.push('| Test | Policy | Garments that fit (of cut) | Silent misfits (of scans) | Tailor review | Refused / abandoned |');
L.push('|---|---|---|---|---|---|');
for (const sc of Object.keys(SCENARIOS)) {
  for (const p of ['V1_lightOnly', 'C_v2']) {
    const t = results.scenarios[sc][p];
    L.push(`| ${SCENARIOS[sc].label} | ${p === 'C_v2' ? 'v2' : 'v1'} | ${frac(t.fit, t.cut)} | ${frac(t.autoMisfit, t.orders)} | ${frac(t.tailor, t.orders)} | ${t.refusedRange} / ${t.abandoned} |`);
  }
}
L.push('');

L.push('## 6. Threshold sweep (business-incentive test)');
L.push('');
L.push('| Stratum | Tailor review @0.95 | Tailor review @0.85 | Silent misfits @0.95 | Silent misfits @0.85 |');
L.push('|---|---|---|---|---|');
const hi = results.runs.C_v2, lo = results.runs.C_v2_at085;
for (const [name, a, b] of [['All', hi.all, lo.all], ...groups.map((g) => [groupName[g], hi.byGroup[g], lo.byGroup[g]]), ...Object.keys(hi.bySkinLight).sort().map((k) => [k, hi.bySkinLight[k], lo.bySkinLight[k]])]) {
  L.push(`| ${name} | ${pct(a.tailor, a.orders)} | ${pct(b.tailor, b.orders)} | ${frac(a.autoMisfit, a.orders)} | ${frac(b.autoMisfit, b.orders)} |`);
}
L.push('');
L.push(`Cost per order: €${(hi.all.cost / hi.all.orders).toFixed(2)} at 0.95 vs €${(lo.all.cost / lo.all.orders).toFixed(2)} at 0.85 (assumed prices: tailor €${F.ASSUMPTIONS.costsEur.tailorReview}, alteration €${F.ASSUMPTIONS.costsEur.alteration}, remake €${F.ASSUMPTIONS.costsEur.remake}).`);
L.push('');

L.push('## 7. Seed spread (how much one run can move)');
L.push('');
L.push('| Policy | Seed | Overall first-fit | ' + groups.map((g) => groupName[g]).join(' | ') + ' |');
L.push('|---|---|---|' + groups.map(() => '---').join('|') + '|');
for (const p of Object.keys(results.seeds)) {
  for (const s of results.seeds[p]) L.push(`| ${p} | ${s.seed} | ${(s.overallFirstFit * 100).toFixed(1)}% | ` + groups.map((g) => (s.byGroup[g] * 100).toFixed(1) + '%').join(' | ') + ' |');
}
L.push('');
L.push('## What these results cannot show');
L.push('');
L.push('- Real scan accuracy: every error size is assumed (see `gate.js` ASSUMPTIONS).');
L.push('- Real groups: four body groups and three skin bands simplify continuous variation; disability is not one category.');
L.push('- Behaviour: skip, rescan and clothing-change rates are assumed, not observed.');
L.push('- Tailor accuracy and costs are assumed.');
L.push('- Fit is more than three numbers (fabric stretch, posture, preference).');

fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'results', 'results.md'), L.join('\n'));
fs.writeFileSync(path.join(__dirname, 'results', 'results.json'), JSON.stringify(results, null, 2));
console.log(L.join('\n'));
