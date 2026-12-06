/*
 * Fit-First photo check (beta). Runs Google's MediaPipe pose model on the
 * shopper's own device: the photo is never uploaded.
 *
 * REAL: person found, whole body in frame, standing vs seated pose, image
 * contrast. These feed the gate as conditions.
 * NOT REAL: centimetre measurements. Those stay simulated (gate.js).
 * The contrast score and seated rule are uncalibrated heuristics.
 */
(function (root) {
  'use strict';

  const L = { nose: 0, lShoulder: 11, rShoulder: 12, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28 };
  const REQUIRED = [L.nose, L.lShoulder, L.rShoulder, L.lHip, L.rHip, L.lKnee, L.rKnee, L.lAnkle, L.rAnkle];
  const SKELETON = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
  const BARS = { visibility: 0.5, contrast: 0.6, seatedHipAngle: 135 };

  let landmarker = null, loading = null;

  function load() {
    if (landmarker) return Promise.resolve(landmarker);
    if (loading) return loading;
    const base = document.baseURI;
    loading = (async () => {
      const vision = await import(new URL('vendor/vision_bundle.mjs', base).href);
      const fileset = await vision.FilesetResolver.forVisionTasks(new URL('vendor/wasm', base).href);
      // The model ships as base64 text because artifact hosting does not serve .task files.
      const b64 = await (await fetch(new URL('vendor/pose_landmarker_lite.b64.txt', base).href)).text();
      const bin = atob(b64.trim());
      const model = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) model[i] = bin.charCodeAt(i);
      const opts = (delegate) => ({
        baseOptions: { modelAssetBuffer: model, delegate },
        runningMode: 'IMAGE', numPoses: 1, outputSegmentationMasks: true
      });
      try { landmarker = await vision.PoseLandmarker.createFromOptions(fileset, opts('GPU')); }
      catch (e) { landmarker = await vision.PoseLandmarker.createFromOptions(fileset, opts('CPU')); }
      return landmarker;
    })();
    loading.catch(() => { loading = null; });
    return loading;
  }

  function angle(a, b, c) {
    const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y];
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
    return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
  }

  // Contrast between the body and its background, from the segmentation mask.
  function contrastFromMask(canvas, mask) {
    const w = mask.width, h = mask.height;
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const m = mask.getAsFloat32Array();
    let sum = 0, sum2 = 0, inS = 0, inN = 0, outS = 0, outN = 0;
    for (let i = 0; i < w * h; i++) {
      const y = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
      sum += y; sum2 += y * y;
      if (m[i] > 0.5) { inS += y; inN++; } else { outS += y; outN++; }
    }
    const n = w * h, mean = sum / n, rms = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    const sep = inN && outN ? Math.abs(inS / inN - outS / outN) : 0;
    let score = 0.6 * Math.min(1, rms / 0.2) + 0.4 * Math.min(1, sep / 0.2);
    if (mean < 0.2) score *= mean / 0.2;     // too dark
    if (mean > 0.92) score *= 0.7;           // blown out
    return { score: Math.max(0, Math.min(1, score)), brightness: mean, rms, separation: sep, bodyShare: inN / n };
  }

  // Analyse an image already drawn on `canvas`. Returns the checks and a decision.
  async function analyze(canvas) {
    const lm = await load();
    const res = lm.detect(canvas);
    const pose = res.landmarks && res.landmarks[0];
    const mask = res.segmentationMasks && res.segmentationMasks[0];
    const out = { personFound: !!pose, landmarks: pose || null, fullBody: false, missing: [], seated: false, hipAngle: null, kneeAngle: null, contrast: null, decision: null, reason: null };
    if (mask) { out.contrast = contrastFromMask(canvas, mask); mask.close(); }
    if (!pose) { out.decision = 'retake'; out.reason = 'NO_PERSON'; return out; }
    const vis = (i) => (pose[i].visibility ?? 1);
    const inFrame = (i) => pose[i].x >= 0 && pose[i].x <= 1 && pose[i].y >= 0 && pose[i].y <= 1;
    out.missing = REQUIRED.filter((i) => vis(i) < BARS.visibility || !inFrame(i));
    out.fullBody = out.missing.length === 0;
    const hipL = angle(pose[L.lShoulder], pose[L.lHip], pose[L.lKnee]), hipR = angle(pose[L.rShoulder], pose[L.rHip], pose[L.rKnee]);
    out.hipAngle = (hipL + hipR) / 2;
    if (vis(L.lAnkle) >= BARS.visibility && vis(L.rAnkle) >= BARS.visibility)
      out.kneeAngle = (angle(pose[L.lHip], pose[L.lKnee], pose[L.lAnkle]) + angle(pose[L.rHip], pose[L.rKnee], pose[L.rAnkle])) / 2;
    // Only judge seated when the knees are actually visible; hidden knees are guesses.
    const kneesSeen = vis(L.lKnee) >= BARS.visibility && vis(L.rKnee) >= BARS.visibility && inFrame(L.lKnee) && inFrame(L.rKnee);
    out.seated = kneesSeen && out.hipAngle < BARS.seatedHipAngle;
    // Order matters: a seated shopper may legitimately not show their ankles.
    if (out.seated) { out.decision = 'tailor'; out.reason = 'SEATED'; }
    else if (!out.fullBody) { out.decision = 'retake'; out.reason = 'NOT_FULL_BODY'; }
    else if (out.contrast && out.contrast.score < BARS.contrast) { out.decision = 'low-contrast'; out.reason = 'LOW_CONTRAST'; }
    else { out.decision = 'pass'; out.reason = 'PHOTO_OK'; }
    return out;
  }

  function drawOverlay(canvas, landmarks, colors) {
    if (!landmarks) return;
    const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    const lw = Math.max(2, Math.round(w / 160));
    ctx.lineWidth = lw; ctx.strokeStyle = colors.line; ctx.lineCap = 'round';
    for (const [a, b] of SKELETON) {
      const p = landmarks[a], q = landmarks[b];
      if ((p.visibility ?? 1) < 0.3 || (q.visibility ?? 1) < 0.3) continue;
      ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h); ctx.stroke();
    }
    ctx.fillStyle = colors.point;
    for (const i of REQUIRED) { const p = landmarks[i]; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, lw * 1.6, 0, Math.PI * 2); ctx.fill(); }
  }

  root.PhotoCheck = { load, analyze, drawOverlay, BARS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
