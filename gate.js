/*
 * Fit-First decision logic, shared by the clickable prototype (index.html)
 * and the simulation (sim.cjs), so the demo and the test numbers always
 * come from the same code.
 *
 * SIMULATED: there is no computer-vision model. Scans are synthetic:
 * a true body measurement plus an error whose size depends on documented
 * ASSUMPTIONS (see ASSUMPTIONS below). The gate, routing, refusals and
 * consent tokens are real logic.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------
  // Assumptions. Every number here is an assumption, not a measurement.
  // The report's source ledger must list each one with its basis.
  // ---------------------------------------------------------------------
  const ASSUMPTIONS = {
    fitToleranceCm: 2.0,            // a fitted shirt fits if chest, waist, hip each within ±2 cm
    baseScanSigmaCm: 0.9,           // one scan, good conditions
    groupSigmaMultiplier: { near: 1.0, plus: 1.35, maternity: 1.3, seated: 2.4 },
    seatedPoseBiasCm: { mean: 1.6, sd: 0.8 },    // systematic waist/hip error when scanned seated
    looseClothing: { sigmaMultiplier: 1.5, biasMinCm: 1.0, biasMaxCm: 2.5 },
    contrastPenalty: 2.0,           // error multiplier = 1 + penalty * max(0, 0.8 - contrast)
    contrast: {
      goodLight: { min: 0.75, max: 1.0 },
      poorLight: { min: 0.35, max: 0.70 },
      skinDrop: { goodLight: { 'I-II': 0.0, 'III-IV': 0.03, 'V-VI': 0.08 },
                  poorLight: { 'I-II': 0.0, 'III-IV': 0.08, 'V-VI': 0.20 } }
    },
    seatedDetectorRecall: 0.97,     // v2 pose detector
    looseDetectorRecall: 0.85,      // v2 clothing detector
    disagreementZ: 3.0,             // scans disagree if a gap exceeds 3x the gap expected from the estimated error
    plusShapeCut: { chest: 115, waist: 105 }, // v2 widens uncertainty for bodies far from the fit model
    maternityDeclareRate: 0.7,
    rescanFixesPoorLight: 0.6,      // guided rescan gets the shopper into better light
    skipToTailorRate: 0.15,         // shoppers who choose the tailor instead of a rescan
    looseComplyRate: 0.7,           // shoppers who change clothes after a loose-clothing refusal
    tailorSigmaCm: { standing: 0.7, seated: 1.0 },
    patternRange: { chest: [82, 132], waist: [66, 126], hip: [86, 136] },
    costsEur: { tailorReview: 12, alteration: 10, remake: 38 },
    alterationLimitCm: 4.0          // misfits within this are fixed by the free alteration; worse ones are remade
  };

  const POPULATION = {
    group: { near: 0.55, plus: 0.25, maternity: 0.10, seated: 0.10 },
    skin: { 'I-II': 0.35, 'III-IV': 0.40, 'V-VI': 0.25 },
    poorLight: 0.30,
    loose: 0.15,
    body: { // true measurements in cm: [mean, sd]
      near: { chest: [98, 6], waist: [84, 7], hip: [100, 6] },
      plus: { chest: [120, 8], waist: [112, 9], hip: [124, 8] },
      maternity: { chest: [100, 6], waist: [102, 8], hip: [106, 6] },
      seated: { chest: [100, 9], waist: [92, 10], hip: [104, 9] }
    }
  };

  const MEASURES = ['chest', 'waist', 'hip'];

  // Gate policies. C_v2 (targeted rescan) is the design Fit-First adopts.
  // A, B and C_rescanAll share v2's scans and detectors so the comparison
  // isolates one decision: what to do with a low-confidence scan.
  const POLICIES = {
    V0_noGate:     { label: 'v0: no gate (cut everything)', scans: 1, smartUncertainty: false, detectors: false, lowConf: 'cut', threshold: 0 },
    V1_lightOnly:  { label: 'v1: lighting-only gate @0.85', scans: 1, smartUncertainty: false, detectors: false, lowConf: 'tailor', threshold: 0.85 },
    A_cutAnyway:   { label: 'A: cut low-confidence scans anyway', scans: 2, smartUncertainty: true, detectors: true, lowConf: 'cut', threshold: 0.95 },
    B_refuseRoute: { label: 'B: refuse and route to tailor', scans: 2, smartUncertainty: true, detectors: true, lowConf: 'tailor', threshold: 0.95 },
    C_rescanAll:   { label: 'C1: rescan everyone, then route', scans: 2, smartUncertainty: true, detectors: true, lowConf: 'rescan', targetedRescan: false, threshold: 0.95 },
    C_v2:          { label: 'C2 / v2: targeted rescan, then route (adopted)', scans: 2, smartUncertainty: true, detectors: true, lowConf: 'rescan', targetedRescan: true, threshold: 0.95 },
    C_v2_at085:    { label: 'v2 at 0.85 (cheaper threshold)', scans: 2, smartUncertainty: true, detectors: true, lowConf: 'rescan', targetedRescan: true, threshold: 0.85 },
    OFF:           { label: 'Safeguard removed (customer request)', scans: 2, smartUncertainty: true, detectors: false, lowConf: 'cut', threshold: 0 }
  };

  // Plain-language reasons shown to shoppers and logged on every order.
  const REASONS = {
    READY: 'Ready to cut: both scans agree and every measurement is within ±2 cm with high confidence.',
    LOW_CONTRAST: 'The image was too dim to read your outline clearly.',
    SHAPE_UNCERTAIN: 'Our scanner is less certain for your body shape, so a person should confirm.',
    SCANS_DISAGREE: 'Your two scans did not agree closely enough.',
    LOW_CONFIDENCE: 'We are not confident enough in these measurements to cut fabric.',
    SEATED: 'Seated scans always get a tailor check. Our scanner is not yet accurate enough for seated poses.',
    LOOSE: 'Loose clothing hides your shape. Please change into fitted clothes and scan again.',
    OUT_OF_RANGE: "This shirt's pattern does not come in your measurements yet. We will not stretch it and risk a poor fit.",
    SHOPPER_CHOSE_TAILOR: 'You chose a tailor check instead of a rescan.',
    TAILOR_MEASURED: 'Measured by a Fit-First tailor on a guided video call (not recorded).'
  };

  // ---------------------------------------------------------------------
  // Random numbers (seeded so every result can be reproduced)
  // ---------------------------------------------------------------------
  function makeRng(seed) {
    let a = seed >>> 0;
    const rng = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.normal = function (mean, sd) {
      const u = 1 - rng();
      const v = rng();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    rng.uniform = function (min, max) { return min + (max - min) * rng(); };
    rng.pick = function (weights) {
      let r = rng();
      const keys = Object.keys(weights);
      for (const k of keys) { r -= weights[k]; if (r < 0) return k; }
      return keys[keys.length - 1];
    };
    return rng;
  }

  function erf(x) {
    // Abramowitz-Stegun 7.1.26, max error 1.5e-7
    const s = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const pWithin = (tol, sigma) => erf(tol / (sigma * Math.SQRT2));
  const round1 = (x) => Math.round(x * 10) / 10;

  // ---------------------------------------------------------------------
  // Shoppers and scans
  // ---------------------------------------------------------------------
  function sampleShopper(rng, overrides) {
    const o = overrides || {};
    const group = o.group || rng.pick(POPULATION.group);
    const skin = o.skin || rng.pick(POPULATION.skin);
    const poorLight = o.poorLight !== undefined ? o.poorLight : rng() < POPULATION.poorLight;
    const loose = o.loose !== undefined ? o.loose : rng() < POPULATION.loose;
    const body = POPULATION.body[group];
    const trueM = o.trueM || {};
    const t = {};
    for (const m of MEASURES) t[m] = trueM[m] !== undefined ? trueM[m] : rng.normal(body[m][0], body[m][1]);
    const maternityDeclared = group === 'maternity' && (o.maternityDeclared !== undefined ? o.maternityDeclared : rng() < ASSUMPTIONS.maternityDeclareRate);
    return { group, skin, poorLight, loose, maternityDeclared, trueM: t, scanMode: group === 'seated' ? 'seated' : 'standing' };
  }

  function contrastFor(rng, skin, poorLight) {
    const c = ASSUMPTIONS.contrast;
    const range = poorLight ? c.poorLight : c.goodLight;
    const drop = (poorLight ? c.skinDrop.poorLight : c.skinDrop.goodLight)[skin];
    return Math.max(0.05, rng.uniform(range.min, range.max) - drop);
  }

  // The true error size of one scan. The scanner does not know this value;
  // it can only estimate it from what it can observe (see estimatedSigma).
  function trueSigma(shopper, contrast, loose) {
    const A = ASSUMPTIONS;
    let s = A.baseScanSigmaCm * A.groupSigmaMultiplier[shopper.group];
    s *= 1 + A.contrastPenalty * Math.max(0, 0.8 - contrast);
    if (loose) s *= A.looseClothing.sigmaMultiplier;
    return s;
  }

  // One capture session: `count` scans under the same conditions.
  // Systematic biases (seated pose, loose clothing) are shared by both scans;
  // random error is independent per scan.
  function captureSession(rng, shopper, policy, conditions) {
    const A = ASSUMPTIONS;
    const poorLight = conditions.poorLight;
    const loose = conditions.loose;
    const contrast = contrastFor(rng, shopper.skin, poorLight);
    const sigma = trueSigma(shopper, contrast, loose);
    const bias = { chest: 0, waist: 0, hip: 0 };
    if (shopper.group === 'seated') {
      const sign = rng() < 0.5 ? -1 : 1;
      bias.waist += sign * rng.normal(A.seatedPoseBiasCm.mean, A.seatedPoseBiasCm.sd);
      bias.hip += sign * rng.normal(A.seatedPoseBiasCm.mean, A.seatedPoseBiasCm.sd);
    }
    if (loose) for (const m of MEASURES) bias[m] += rng.uniform(A.looseClothing.biasMinCm, A.looseClothing.biasMaxCm);
    const scans = [];
    for (let i = 0; i < policy.scans; i++) {
      const est = {};
      for (const m of MEASURES) est[m] = shopper.trueM[m] + bias[m] + rng.normal(0, sigma);
      scans.push(est);
    }
    const avg = {};
    for (const m of MEASURES) avg[m] = scans.reduce((s, x) => s + x[m], 0) / scans.length;
    const maxGap = scans.length > 1 ? Math.max(...MEASURES.map((m) => Math.abs(scans[0][m] - scans[1][m]))) : 0;
    return {
      scans, avg, maxGap, contrast, poorLight, loose,
      seatedDetected: policy.detectors && shopper.group === 'seated' && rng() < A.seatedDetectorRecall,
      looseDetected: policy.detectors && loose && rng() < A.looseDetectorRecall
    };
  }

  // What the scanner believes its error is. v1 sees only lighting (contrast).
  // v2 also widens uncertainty for bodies far from the fit model and for
  // self-declared maternity. Neither version ever labels skin tone.
  function estimatedSigma(policy, shopper, session) {
    const A = ASSUMPTIONS;
    let s = A.baseScanSigmaCm * (1 + A.contrastPenalty * Math.max(0, 0.8 - session.contrast));
    const flags = [];
    if (session.contrast < 0.6) flags.push('LOW_CONTRAST');
    if (policy.smartUncertainty) {
      if (session.avg.chest > A.plusShapeCut.chest || session.avg.waist > A.plusShapeCut.waist) {
        s *= A.groupSigmaMultiplier.plus; flags.push('SHAPE_UNCERTAIN');
      }
      if (shopper.maternityDeclared) { s *= A.groupSigmaMultiplier.maternity; flags.push('SHAPE_UNCERTAIN'); }
    }
    return { sigma: s / Math.sqrt(session.scans.length), flags };
  }

  function confidence(sigmaAvg) {
    const p = pWithin(ASSUMPTIONS.fitToleranceCm, sigmaAvg);
    return p * p * p;
  }

  function inPatternRange(m) {
    const r = ASSUMPTIONS.patternRange;
    return MEASURES.every((k) => m[k] >= r[k][0] && m[k] <= r[k][1]);
  }

  function evaluate(policy, shopper, session) {
    const est = estimatedSigma(policy, shopper, session);
    const conf = confidence(est.sigma);
    // Expected gap between two scans is sqrt(2) x the single-scan error.
    const singleSigma = est.sigma * Math.sqrt(session.scans.length);
    const disagree = policy.scans > 1 && policy.threshold > 0 && session.maxGap > ASSUMPTIONS.disagreementZ * Math.SQRT2 * singleSigma;
    let reason = 'READY';
    if (disagree) reason = 'SCANS_DISAGREE';
    else if (conf < policy.threshold) reason = est.flags.includes('SHAPE_UNCERTAIN') ? 'SHAPE_UNCERTAIN' : (est.flags.includes('LOW_CONTRAST') ? 'LOW_CONTRAST' : 'LOW_CONFIDENCE');
    // A rescan can fix lighting or a bad capture. It cannot change body shape.
    const rescanCanHelp = reason !== 'SHAPE_UNCERTAIN';
    return { confidence: conf, sigmaEst: est.sigma, ready: reason === 'READY', reason, rescanCanHelp };
  }

  // ---------------------------------------------------------------------
  // One order through the full pipeline. Returns a trace the UI can show
  // step by step and the simulation can count.
  // choices: { skipRescan: bool, changeClothes: bool } (UI passes these;
  //          the simulation draws them from ASSUMPTIONS)
  // ---------------------------------------------------------------------
  function runOrder(rng, shopper, policyKey, choices) {
    const A = ASSUMPTIONS;
    const policy = POLICIES[policyKey];
    const ch = choices || {};
    const steps = [];
    const r = { policy: policyKey, group: shopper.group, skin: shopper.skin, poorLight: shopper.poorLight, loose: shopper.loose,
      steps, outcome: null, route: null, reason: null, cutMeasures: null, fit: null, silentMisfit: false,
      lowConfFirst: false, rescanned: false, rescanReady: false, skipped: false, tailor: false,
      abandoned: false, refusedRange: false, worstErrorCm: null, costEur: 0, confidence: null };
    let conditions = { poorLight: shopper.poorLight, loose: shopper.loose };

    let session = captureSession(rng, shopper, policy, conditions);
    steps.push({ step: 'scan', n: policy.scans, contrast: round1(session.contrast * 100) / 100, avg: roundM(session.avg) });

    if (policy.detectors && session.seatedDetected) {
      steps.push({ step: 'gate', decision: 'tailor', reason: 'SEATED' });
      return finishTailor(rng, shopper, r, 'SEATED');
    }
    if (policy.detectors && session.looseDetected) {
      steps.push({ step: 'gate', decision: 'refuse', reason: 'LOOSE' });
      const comply = ch.changeClothes !== undefined ? ch.changeClothes : rng() < A.looseComplyRate;
      if (!comply) { r.outcome = 'abandoned'; r.abandoned = true; r.reason = 'LOOSE'; return r; }
      steps.push({ step: 'shopper', action: 'changed into fitted clothes and rescanned' });
      conditions = { poorLight: conditions.poorLight, loose: false };
      session = captureSession(rng, shopper, policy, conditions);
      steps.push({ step: 'scan', n: policy.scans, contrast: round1(session.contrast * 100) / 100, avg: roundM(session.avg) });
    }
    if (!inPatternRange(session.avg)) {
      steps.push({ step: 'gate', decision: 'refuse', reason: 'OUT_OF_RANGE' });
      r.outcome = 'refused'; r.refusedRange = true; r.reason = 'OUT_OF_RANGE'; return r;
    }

    let ev = evaluate(policy, shopper, session);
    r.confidence = ev.confidence;
    steps.push({ step: 'gate', decision: ev.ready ? 'auto-cut' : 'low-confidence', reason: ev.reason, confidence: round3(ev.confidence) });
    if (ev.ready || policy.lowConf === 'cut') return finishAuto(shopper, r, session.avg, ev.reason);

    r.lowConfFirst = true;
    if (policy.lowConf === 'tailor') return finishTailor(rng, shopper, r, ev.reason);

    // Targeted rescan: when the cause is body shape, a rescan only adds delay.
    if (policy.targetedRescan && !ev.rescanCanHelp) {
      steps.push({ step: 'gate', decision: 'tailor', reason: ev.reason, note: 'rescan would not help' });
      return finishTailor(rng, shopper, r, ev.reason);
    }
    // Option C: offer one guided rescan, or the shopper can go straight to a tailor.
    const skip = ch.skipRescan !== undefined ? ch.skipRescan : rng() < A.skipToTailorRate;
    if (skip) { r.skipped = true; steps.push({ step: 'shopper', action: 'chose a tailor instead of a rescan' }); return finishTailor(rng, shopper, r, 'SHOPPER_CHOSE_TAILOR'); }
    r.rescanned = true;
    if (conditions.poorLight && rng() < A.rescanFixesPoorLight) {
      conditions = { poorLight: false, loose: conditions.loose };
      steps.push({ step: 'shopper', action: 'guided rescan: moved to better light' });
    } else steps.push({ step: 'shopper', action: 'guided rescan' });
    session = captureSession(rng, shopper, policy, conditions);
    steps.push({ step: 'scan', n: policy.scans, contrast: round1(session.contrast * 100) / 100, avg: roundM(session.avg) });
    if (!inPatternRange(session.avg)) {
      steps.push({ step: 'gate', decision: 'refuse', reason: 'OUT_OF_RANGE' });
      r.outcome = 'refused'; r.refusedRange = true; r.reason = 'OUT_OF_RANGE'; return r;
    }
    ev = evaluate(policy, shopper, session);
    r.confidence = ev.confidence;
    steps.push({ step: 'gate', decision: ev.ready ? 'auto-cut' : 'tailor', reason: ev.reason, confidence: round3(ev.confidence) });
    if (ev.ready) { r.rescanReady = true; return finishAuto(shopper, r, session.avg, ev.reason); }
    return finishTailor(rng, shopper, r, ev.reason);
  }

  function finishAuto(shopper, r, measures, reason) {
    r.route = 'auto'; r.reason = reason;
    return cut(shopper, r, measures);
  }

  function finishTailor(rng, shopper, r, reason) {
    const A = ASSUMPTIONS;
    r.route = 'tailor'; r.tailor = true; r.reason = reason;
    r.costEur += A.costsEur.tailorReview;
    const sd = shopper.scanMode === 'seated' ? A.tailorSigmaCm.seated : A.tailorSigmaCm.standing;
    const m = {};
    for (const k of MEASURES) m[k] = shopper.trueM[k] + rng.normal(0, sd);
    r.steps.push({ step: 'tailor', avg: roundM(m) });
    if (!inPatternRange(m)) {
      r.steps.push({ step: 'tailor', decision: 'refuse', reason: 'OUT_OF_RANGE' });
      r.outcome = 'refused'; r.refusedRange = true; r.reason = 'OUT_OF_RANGE'; return r;
    }
    return cut(shopper, r, m);
  }

  function cut(shopper, r, measures) {
    const A = ASSUMPTIONS;
    r.outcome = 'cut';
    r.cutMeasures = roundM(measures);
    const worst = Math.max(...MEASURES.map((k) => Math.abs(measures[k] - shopper.trueM[k])));
    r.worstErrorCm = round1(worst);
    r.fit = worst <= A.fitToleranceCm;
    r.silentMisfit = r.route === 'auto' && !r.fit;
    if (!r.fit) r.costEur += worst <= A.alterationLimitCm ? A.costsEur.alteration : A.costsEur.remake;
    r.steps.push({ step: 'outcome', fit: r.fit, worstErrorCm: r.worstErrorCm });
    return r;
  }

  function roundM(m) { const o = {}; for (const k of MEASURES) o[k] = round1(m[k]); return o; }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  // ---------------------------------------------------------------------
  // Fit Passport consent tokens (real logic, in-memory store)
  // ---------------------------------------------------------------------
  const GARMENT_FIELDS = ['chest', 'waist', 'hip', 'shoulder', 'sleeve', 'inseam', 'length'];

  function createTokenStore() {
    const tokens = {};
    let n = 0;
    return {
      issue({ brand, orderId, fields, measures, ageYears, consent, days }) {
        if (!consent) return { ok: false, reason: 'No consent given' };
        if (ageYears !== undefined && ageYears < 18) return { ok: false, reason: 'Under 18: guardian flow required' };
        const bad = fields.filter((f) => !GARMENT_FIELDS.includes(f));
        if (bad.length) return { ok: false, reason: 'Refused: ' + bad.join(', ') + ' is not a garment measurement' };
        const id = 'FP-' + (++n).toString().padStart(4, '0');
        const expires = new Date(Date.now() + (days || 30) * 864e5).toISOString().slice(0, 10);
        tokens[id] = { id, brand, orderId, fields, measures, used: false, revoked: false, expires };
        return { ok: true, token: tokens[id] };
      },
      redeem(id, { brand, orderId, fields }) {
        const t = tokens[id];
        if (!t) return { ok: false, reason: 'Unknown token' };
        if (t.revoked) return { ok: false, reason: 'Refused: revoked by user' };
        if (t.used) return { ok: false, reason: 'Refused: already used' };
        if (t.brand !== brand || t.orderId !== orderId) return { ok: false, reason: 'Refused: wrong brand or order' };
        const asked = fields || t.fields;
        const bad = asked.filter((f) => !GARMENT_FIELDS.includes(f));
        if (bad.length) return { ok: false, reason: 'Refused: ' + bad.join(', ') + ' is not a garment measurement' };
        const extra = asked.filter((f) => !t.fields.includes(f));
        if (extra.length) return { ok: false, reason: 'Refused: ' + extra.join(', ') + ' not covered by this token' };
        t.used = true;
        const out = {};
        for (const f of t.fields) out[f] = Math.round(t.measures[f] * 2) / 2; // rounded to 0.5 cm
        return { ok: true, measures: out };
      },
      revoke(id) {
        const t = tokens[id];
        if (!t) return { ok: false, reason: 'Unknown token' };
        if (t.used) return { ok: false, reason: 'Already redeemed; ask the brand to delete it' };
        t.revoked = true; return { ok: true };
      },
      all() { return Object.values(tokens); }
    };
  }

  // ---------------------------------------------------------------------
  // Population runs (used by sim.cjs and the in-browser dashboard, so both
  // report identical numbers for the same seed)
  // ---------------------------------------------------------------------
  function emptyTally() {
    return { orders: 0, refusedRange: 0, abandoned: 0, cut: 0, fit: 0, auto: 0, autoMisfit: 0,
      tailor: 0, lowConfFirst: 0, rescanned: 0, rescanReady: 0, skipped: 0, cost: 0 };
  }
  function addToTally(t, r) {
    t.orders++;
    if (r.refusedRange) t.refusedRange++;
    if (r.abandoned) t.abandoned++;
    if (r.outcome === 'cut') { t.cut++; if (r.fit) t.fit++; }
    if (r.route === 'auto') t.auto++;
    if (r.silentMisfit) t.autoMisfit++;
    if (r.tailor) t.tailor++;
    if (r.lowConfFirst) t.lowConfFirst++;
    if (r.rescanned) t.rescanned++;
    if (r.rescanReady) t.rescanReady++;
    if (r.skipped) t.skipped++;
    t.cost += r.costEur;
  }
  function simulatePopulation(policyKey, seed, n) {
    const rng = makeRng(seed);
    const shopperRng = makeRng(seed ^ 0x5eed); // same shoppers for every policy
    const all = emptyTally(), byGroup = {}, bySkinLight = {}, byLoose = { loose: emptyTally(), fitted: emptyTally() };
    for (let i = 0; i < n; i++) {
      const s = sampleShopper(shopperRng);
      const r = runOrder(rng, s, policyKey);
      addToTally(all, r);
      addToTally(byGroup[s.group] = byGroup[s.group] || emptyTally(), r);
      const sk = s.skin + (s.poorLight ? ' poor light' : ' good light');
      addToTally(bySkinLight[sk] = bySkinLight[sk] || emptyTally(), r);
      addToTally(byLoose[s.loose ? 'loose' : 'fitted'], r);
    }
    return { all, byGroup, bySkinLight, byLoose };
  }

  const api = { ASSUMPTIONS, POPULATION, POLICIES, REASONS, MEASURES, makeRng, sampleShopper, runOrder, confidence, createTokenStore, inPatternRange, emptyTally, addToTally, simulatePopulation };
  root.FitFirst = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
