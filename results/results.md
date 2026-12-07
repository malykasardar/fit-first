# Fit-First simulation results

**SIMULATED.** Seed 20261205; 20,000 synthetic shoppers per policy (the same shoppers for every policy); 2,000 scans per scenario. Every error size is an assumption listed in `gate.js`. These numbers test the decision logic, not real scan accuracy.

## Metric definitions (denominators)

| Metric | Numerator | Denominator |
|---|---|---|
| Served rate | garments cut | orders |
| First-fit rate | garments that fit (chest, waist, hip each within ±2 cm) | garments cut |
| Silent-misfit rate | garments cut automatically that do not fit | orders |
| Tailor-review rate | orders sent to a tailor | orders |
| Low confidence on first scan | orders whose first scan failed the gate | orders |
| Rescan success | rescans that passed the gate | rescans attempted |
| Safety cost per order | tailor reviews + alterations + remakes (USD, assumed prices) | orders |

## 1. Policy comparison (whole population)

| Policy | First-fit (of cut) | Silent misfits (of orders) | Tailor review | Served | Cost/order | Worst group first-fit | Worst/best ratio |
|---|---|---|---|---|---|---|---|
| v0: no gate (cut everything) | 58.6% | 38.6% | 0.0% | 93.3% | $6.57 | Seated 11.8% | 0.17 |
| v1: lighting-only gate @0.85 | 78.8% | 19.0% | 32.7% | 93.0% | $7.03 | Seated 40.8% | 0.47 |
| A: cut low-confidence scans anyway | 87.8% | 9.8% | 9.6% | 90.5% | $2.39 | Plus-size 80.8% | 0.88 |
| B: refuse and route to tailor | 96.8% | 1.2% | 49.9% | 90.3% | $6.29 | Seated 86.5% | 0.88 |
| C1: rescan everyone, then route | 96.5% | 1.6% | 39.4% | 90.0% | $5.06 | Seated 86.9% | 0.88 |
| C2 / v2: targeted rescan, then route (adopted) | 96.3% | 1.6% | 40.8% | 90.2% | $5.25 | Seated 86.2% | 0.88 |
| v2 at 0.85 (cheaper threshold) | 94.6% | 3.5% | 23.9% | 90.6% | $3.41 | Seated 85.7% | 0.89 |
| Safeguard removed (customer request) | 73.3% | 24.9% | 0.0% | 93.6% | $3.82 | Seated 18.8% | 0.23 |

## 2. Results by body group

### v1 (lighting-only gate, before testing)

| Group | Orders | Served | First-fit | Silent misfits | Tailor review | Refused (range) | Abandoned (loose) | Cost/order |
|---|---|---|---|---|---|---|---|---|
| Near fit model | 11,101 | 10,840 / 11,101 = 97.6% | 9,428 / 10,840 = 87.0% | 1,366 / 11,101 = 12.3% | 3,802 / 11,101 = 34.2% | 261 | 0 | $5.83 |
| Plus-size | 4,898 | 3,878 / 4,898 = 79.2% | 2,915 / 3,878 = 75.2% | 942 / 4,898 = 19.2% | 1,357 / 4,898 = 27.7% | 1020 | 0 | $5.83 |
| Maternity | 2,022 | 2,014 / 2,022 = 99.6% | 1,545 / 2,014 = 76.7% | 460 / 2,022 = 22.7% | 725 / 2,022 = 35.9% | 8 | 0 | $7.47 |
| Seated | 1,979 | 1,860 / 1,979 = 94.0% | 758 / 1,860 = 40.8% | 1,030 / 1,979 = 52.0% | 653 / 1,979 = 33.0% | 119 | 0 | $16.35 |
| **All** | 20,000 | 18,592 / 20,000 = 93.0% | 14,646 / 18,592 = 78.8% | 3,798 / 20,000 = 19.0% | 6,537 / 20,000 = 32.7% | 1408 | 0 | $7.03 |

Worst-to-best first-fit ratio: 40.8 / 87.0 = **0.47** (bar: ≥ 0.90).

### v2 (adopted: rescan, then route)

| Group | Orders | Served | First-fit | Silent misfits | Tailor review | Refused (range) | Abandoned (loose) | Cost/order |
|---|---|---|---|---|---|---|---|---|
| Near fit model | 11,101 | 10,457 / 11,101 = 94.2% | 10,204 / 10,457 = 97.6% | 236 / 11,101 = 2.1% | 1,401 / 11,101 = 12.6% | 249 | 395 | $1.77 |
| Plus-size | 4,898 | 3,757 / 4,898 = 76.7% | 3,675 / 3,757 = 97.8% | 26 / 4,898 = 0.5% | 3,598 / 4,898 = 73.5% | 974 | 167 | $8.98 |
| Maternity | 2,022 | 1,932 / 2,022 = 95.5% | 1,868 / 1,932 = 96.7% | 43 / 2,022 = 2.1% | 1,214 / 2,022 = 60.0% | 4 | 86 | $7.55 |
| Seated | 1,979 | 1,897 / 1,979 = 95.9% | 1,636 / 1,897 = 86.2% | 23 / 1,979 = 1.2% | 1,945 / 1,979 = 98.3% | 80 | 2 | $13.17 |
| **All** | 20,000 | 18,043 / 20,000 = 90.2% | 17,383 / 18,043 = 96.3% | 328 / 20,000 = 1.6% | 8,158 / 20,000 = 40.8% | 1307 | 650 | $5.25 |

Worst-to-best first-fit ratio: 86.2 / 97.8 = **0.88** (bar: ≥ 0.90).

### Safeguard removed (changed scenario)

| Group | Orders | Served | First-fit | Silent misfits | Tailor review | Refused (range) | Abandoned (loose) | Cost/order |
|---|---|---|---|---|---|---|---|---|
| Near fit model | 11,101 | 10,872 / 11,101 = 97.9% | 8,978 / 10,872 = 82.6% | 1,894 / 11,101 = 17.1% | 0 / 11,101 = 0.0% | 229 | 0 | $2.14 |
| Plus-size | 4,898 | 3,940 / 4,898 = 80.4% | 2,881 / 3,940 = 73.1% | 1,059 / 4,898 = 21.6% | 0 / 4,898 = 0.0% | 958 | 0 | $2.99 |
| Maternity | 2,022 | 2,018 / 2,022 = 99.8% | 1,510 / 2,018 = 74.8% | 508 / 2,022 = 25.1% | 0 / 2,022 = 0.0% | 4 | 0 | $3.59 |
| Seated | 1,979 | 1,882 / 1,979 = 95.1% | 354 / 1,882 = 18.8% | 1,528 / 1,979 = 77.2% | 0 / 1,979 = 0.0% | 97 | 0 | $15.59 |
| **All** | 20,000 | 18,712 / 20,000 = 93.6% | 13,723 / 18,712 = 73.3% | 4,989 / 20,000 = 24.9% | 0 / 20,000 = 0.0% | 1288 | 0 | $3.82 |

Worst-to-best first-fit ratio: 18.8 / 82.6 = **0.23** (bar: ≥ 0.90).

## 3. Ethical-analysis inputs: options A, B, C

Low confidence on the first scan, and whether a rescan helps, by group (these replace the illustrative 5% / 40% rates):

| Policy | Group | Low confidence on first scan | Rescans attempted | Rescan success | Chose tailor instead (skip) |
|---|---|---|---|---|---|
| C1 everyone | Near fit model | 3,053 / 11,101 = 27.5% | 2594 | 1,603 / 2,594 = 61.8% | 459 |
| C1 everyone | Plus-size | 3,639 / 4,898 = 74.3% | 3083 | 67 / 3,083 = 2.2% | 556 |
| C1 everyone | Maternity | 1,259 / 2,022 = 62.3% | 1054 | 267 / 1,054 = 25.3% | 205 |
| C1 everyone | Seated | 31 / 1,979 = 1.6% | 27 | 9 / 27 = 33.3% | 4 |
| C2 targeted | Near fit model | 3,105 / 11,101 = 28.0% | 2612 | 1,685 / 2,612 = 64.5% | 449 |
| C2 targeted | Plus-size | 3,643 / 4,898 = 74.4% | 110 | 43 / 110 = 39.1% | 20 |
| C2 targeted | Maternity | 1,283 / 2,022 = 63.5% | 106 | 69 / 106 = 65.1% | 17 |
| C2 targeted | Seated | 44 / 1,979 = 2.2% | 36 | 14 / 36 = 38.9% | 3 |

| Option | Group | Garments that did not fit | Sent to tailor (slow lane) | Silent misfits |
|---|---|---|---|---|
| A: cut low-confidence scans anyway | Near fit model | 817 / 10,433 = 7.8% | 0 / 11,101 = 0.0% | 817 / 11,101 = 7.4% |
| A: cut low-confidence scans anyway | Plus-size | 739 / 3,841 = 19.2% | 0 / 4,898 = 0.0% | 739 / 4,898 = 15.1% |
| A: cut low-confidence scans anyway | Maternity | 363 / 1,931 = 18.8% | 0 / 2,022 = 0.0% | 363 / 2,022 = 18.0% |
| A: cut low-confidence scans anyway | Seated | 283 / 1,897 = 14.9% | 1,920 / 1,979 = 97.0% | 44 / 1,979 = 2.2% |
| B: refuse and route to tailor | Near fit model | 195 / 10,471 = 1.9% | 3,098 / 11,101 = 27.9% | 157 / 11,101 = 1.4% |
| B: refuse and route to tailor | Plus-size | 53 / 3,748 = 1.4% | 3,647 / 4,898 = 74.5% | 15 / 4,898 = 0.3% |
| B: refuse and route to tailor | Maternity | 65 / 1,937 = 3.4% | 1,275 / 2,022 = 63.1% | 51 / 2,022 = 2.5% |
| B: refuse and route to tailor | Seated | 256 / 1,894 = 13.5% | 1,956 / 1,979 = 98.8% | 12 / 1,979 = 0.6% |
| C1: rescan everyone, then route | Near fit model | 255 / 10,451 = 2.4% | 1,439 / 11,101 = 13.0% | 236 / 11,101 = 2.1% |
| C1: rescan everyone, then route | Plus-size | 60 / 3,707 = 1.6% | 3,499 / 4,898 = 71.4% | 20 / 4,898 = 0.4% |
| C1: rescan everyone, then route | Maternity | 60 / 1,945 = 3.1% | 991 / 2,022 = 49.0% | 50 / 2,022 = 2.5% |
| C1: rescan everyone, then route | Seated | 248 / 1,892 = 13.1% | 1,953 / 1,979 = 98.7% | 22 / 1,979 = 1.1% |
| C2 / v2: targeted rescan, then route (adopted) | Near fit model | 253 / 10,457 = 2.4% | 1,401 / 11,101 = 12.6% | 236 / 11,101 = 2.1% |
| C2 / v2: targeted rescan, then route (adopted) | Plus-size | 82 / 3,757 = 2.2% | 3,598 / 4,898 = 73.5% | 26 / 4,898 = 0.5% |
| C2 / v2: targeted rescan, then route (adopted) | Maternity | 64 / 1,932 = 3.3% | 1,214 / 2,022 = 60.0% | 43 / 2,022 = 2.1% |
| C2 / v2: targeted rescan, then route (adopted) | Seated | 261 / 1,897 = 13.8% | 1,945 / 1,979 = 98.3% | 23 / 1,979 = 1.2% |

Note: seated and loose-clothing rules are identical across A, B and C, so the comparison isolates the low-confidence decision.

## 4. Skin band and lighting (v1 vs v2)

The system never labels skin tone; bands are a test-set stratum only.

| Stratum | v1 first-fit | v2 first-fit | v2 tailor review | v2 silent misfits | A (cut anyway) silent misfits |
|---|---|---|---|---|---|
| I-II good light | 3,176 / 4,627 = 68.6% | 4,309 / 4,472 = 96.4% | 1,586 / 4,975 = 31.9% | 83 / 4,975 = 1.7% | 193 / 4,975 = 3.9% |
| I-II poor light | 1,978 / 2,025 = 97.7% | 1,915 / 1,979 = 96.8% | 1,256 / 2,201 = 57.1% | 30 / 2,201 = 1.4% | 409 / 2,201 = 18.6% |
| III-IV good light | 3,572 / 5,127 = 69.7% | 4,764 / 4,956 = 96.1% | 1,791 / 5,476 = 32.7% | 104 / 5,476 = 1.9% | 212 / 5,476 = 3.9% |
| III-IV poor light | 2,158 / 2,201 = 98.0% | 2,099 / 2,160 = 97.2% | 1,484 / 2,395 = 62.0% | 16 / 2,395 = 0.7% | 535 / 2,395 = 22.3% |
| V-VI good light | 2,435 / 3,248 = 75.0% | 3,008 / 3,135 = 95.9% | 1,131 / 3,470 = 32.6% | 76 / 3,470 = 2.2% | 155 / 3,470 = 4.5% |
| V-VI poor light | 1,327 / 1,364 = 97.3% | 1,288 / 1,341 = 96.0% | 910 / 1,483 = 61.4% | 19 / 1,483 = 1.3% | 459 / 1,483 = 31.0% |

## 5. Ordinary use and failure conditions

| Test | Policy | Garments that fit (of cut) | Silent misfits (of scans) | Tailor review | Refused / abandoned |
|---|---|---|---|---|---|
| Ordinary: standing, fitted clothes, good light, skin III-IV, near fit model | v1 | 1,787 / 1,965 = 90.9% | 178 / 2,000 = 8.9% | 41 / 2,000 = 2.0% | 35 / 0 |
| Ordinary: standing, fitted clothes, good light, skin III-IV, near fit model | v2 | 1,958 / 1,971 = 99.3% | 13 / 2,000 = 0.7% | 5 / 2,000 = 0.3% | 29 / 0 |
| F1: skin V-VI in poor light (near fit model) | v1 | 1,936 / 1,958 = 98.9% | 0 / 2,000 = 0.0% | 1,968 / 2,000 = 98.4% | 42 / 0 |
| F1: skin V-VI in poor light (near fit model) | v2 | 1,934 / 1,960 = 98.7% | 12 / 2,000 = 0.6% | 926 / 2,000 = 46.3% | 40 / 0 |
| F2: wheelchair user scanned seated | v1 | 389 / 1,874 = 20.8% | 1,472 / 2,000 = 73.6% | 114 / 2,000 = 5.7% | 126 / 0 |
| F2: wheelchair user scanned seated | v2 | 1,609 / 1,886 = 85.3% | 28 / 2,000 = 1.4% | 1,953 / 2,000 = 97.7% | 114 / 0 |
| F3: loose hoodie during scan (near fit model, good light) | v1 | 449 / 1,977 = 22.7% | 1,525 / 2,000 = 76.3% | 119 / 2,000 = 6.0% | 23 / 0 |
| F3: loose hoodie during scan (near fit model, good light) | v2 | 1,212 / 1,454 = 83.4% | 242 / 2,000 = 12.1% | 15 / 2,000 = 0.8% | 23 / 523 |
| F4: body larger than the pattern range (chest 140 cm) | v1 | 0 / 0 = n/a | 0 / 2,000 = 0.0% | 0 / 2,000 = 0.0% | 2000 / 0 |
| F4: body larger than the pattern range (chest 140 cm) | v2 | 0 / 0 = n/a | 0 / 2,000 = 0.0% | 0 / 2,000 = 0.0% | 2000 / 0 |

## 6. Threshold sweep (business-incentive test)

| Stratum | Tailor review @0.95 | Tailor review @0.85 | Silent misfits @0.95 | Silent misfits @0.85 |
|---|---|---|---|---|
| All | 40.8% | 23.9% | 328 / 20,000 = 1.6% | 700 / 20,000 = 3.5% |
| Near fit model | 12.6% | 7.2% | 236 / 11,101 = 2.1% | 345 / 11,101 = 3.1% |
| Plus-size | 73.5% | 24.3% | 26 / 4,898 = 0.5% | 250 / 4,898 = 5.1% |
| Maternity | 60.0% | 42.2% | 43 / 2,022 = 2.1% | 78 / 2,022 = 3.9% |
| Seated | 98.3% | 97.9% | 23 / 1,979 = 1.2% | 27 / 1,979 = 1.4% |
| I-II good light | 31.9% | 12.1% | 83 / 4,975 = 1.7% | 166 / 4,975 = 3.3% |
| I-II poor light | 57.1% | 42.5% | 30 / 2,201 = 1.4% | 94 / 2,201 = 4.3% |
| III-IV good light | 32.7% | 12.5% | 104 / 5,476 = 1.9% | 199 / 5,476 = 3.6% |
| III-IV poor light | 62.0% | 49.8% | 16 / 2,395 = 0.7% | 74 / 2,395 = 3.1% |
| V-VI good light | 32.6% | 13.5% | 76 / 3,470 = 2.2% | 148 / 3,470 = 4.3% |
| V-VI poor light | 61.4% | 60.4% | 19 / 1,483 = 1.3% | 19 / 1,483 = 1.3% |

Cost per order: $5.25 at 0.95 vs $3.41 at 0.85 (assumed prices: tailor $12, alteration $10, remake $38).

## 7. Seed spread (how much one run can move)

| Policy | Seed | Overall first-fit | Near fit model | Plus-size | Maternity | Seated |
|---|---|---|---|---|---|---|
| V1_lightOnly | 1 | 78.5% | 86.2% | 75.9% | 76.8% | 40.2% |
| V1_lightOnly | 2 | 78.7% | 86.6% | 76.1% | 77.3% | 39.6% |
| V1_lightOnly | 3 | 79.0% | 86.9% | 76.2% | 77.8% | 41.1% |
| V1_lightOnly | 4 | 78.4% | 86.1% | 75.7% | 77.1% | 41.1% |
| V1_lightOnly | 5 | 78.9% | 87.1% | 76.4% | 76.7% | 40.2% |
| C_v2 | 1 | 96.4% | 97.5% | 98.1% | 96.9% | 85.6% |
| C_v2 | 2 | 96.6% | 97.6% | 98.7% | 96.6% | 86.9% |
| C_v2 | 3 | 96.4% | 97.8% | 98.3% | 96.3% | 85.8% |
| C_v2 | 4 | 96.1% | 97.2% | 98.3% | 97.0% | 84.5% |
| C_v2 | 5 | 96.5% | 97.4% | 98.8% | 96.7% | 86.4% |

## What these results cannot show

- Real scan accuracy: every error size is assumed (see `gate.js` ASSUMPTIONS).
- Real groups: four body groups and three skin bands simplify continuous variation; disability is not one category.
- Behaviour: skip, rescan and clothing-change rates are assumed, not observed.
- Tailor accuracy and costs are assumed.
- Fit is more than three numbers (fabric stretch, posture, preference).