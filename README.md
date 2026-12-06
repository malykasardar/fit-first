# Fit-First prototype

Simulated prototype for the MAI 105 final project. All scans and outcomes are simulated from the assumptions in `gate.js`.

| File | What it is |
|---|---|
| `gate.js` | The decision logic: confidence gate, targeted rescan, tailor routing, refusals, consent tokens, population runs. Shared by the app and the simulation. |
| `index.html` | Clickable prototype: shopper order flow, tailor queue, fairness dashboard, "remove the safeguard" comparison, brand portal, what-is-real table. Open it in a browser (keep `gate.js` beside it). |
| `photo-check.js` | Photo check (beta): runs Google's MediaPipe pose model on the device. Real checks for person found, whole body in frame, seated pose and image contrast. Centimetre measurements stay simulated. |
| `vendor/` | MediaPipe Tasks Vision 0.10.14 runtime and the pose_landmarker_lite model, shipped beside the page. |
| `start-local.bat` | Double-click to serve the prototype at http://localhost:8000 (needs Python). Use this for the live camera. |
| `sim.cjs` | Test harness. Run `node sim.cjs` to regenerate `results/results.md` and `results/results.json` (seed 20261205, 20,000 shoppers per policy). |

The dashboard in `index.html` runs the same function with the same seed, so its numbers match `results/results.md`.
