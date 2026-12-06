# The Five Kingdoms

The production build passed. The 25 simulation and presentation regressions cover the majority clock, named capital treaties, workshop annexation, treasury transfers, development, replayed rival investments, kingdom bonuses and movement between simulation ticks.

Across 1,000 seeded battles the scripted player won 191 and the rival won 809. The average battle lasted 127 seconds. The sweep checked positions, treasury balances, health, army caps and termination. It reported zero violations. The two policies have different command cadences. Difficulty for first-time players and pacing over repeated human matches still need direct playtesting.

Five browser scenarios passed on the final build. The alliance scenario claims Elderfen, buys timber from the rival before her second recruitment order, and develops a foundry. A later trade during an earlier run was correctly refused because the rival had already spent the timber.

A browser-exported replay recorded local model inference selecting peace in response to an indirect ceasefire request. The headless replay reproduced the journal without loading the model.

# Sunward Vale validation

The local llama.cpp path handled an indirect request for a ceasefire and a promise about South Shrine in browser playtests. Both changed simulation state. The desktop playthrough made zero external requests. One earlier run applied the South Shrine promise to North Shrine. Explicit place names now constrain both model candidates and referee validation.

The production build, 18 simulation tests and four browser scenarios passed. Across 1,000 seeded battles, the scripted player won 352 times and Veyra won 648 times. All battles ended and the runner reported zero invariant violations. The optional WebGPU worker compiled. Its device performance remains unmeasured.

# River-map build validation (5a898e6)

Verified locally on 2026-12-06. These are engineering results, not a human playtest or a performance certification.

| Gate                                    | Result                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Simulation regression tests             | 15 passing                                                                                      |
| TypeScript + production build           | Passing                                                                                         |
| Browser gameplay checks                 | 4 passing: controls/diplomacy/replay, landscape/end/restart, portrait, running combat/commander |
| Seeded battle sweep                     | 1,000 completed, zero checked invariant violations                                              |
| Browser-exported replay in headless CLI | Loaded and reproduced successfully                                                              |
| Visual review                           | Title, active battle, commander healing, 844×390 landscape, 390×844 portrait                    |

Final seeded sweep: 235 player-policy wins, 765 rival wins, no draws. Average battle 169.63 simulation seconds, 17.27 captures and 2.09 supply events. The player policy uses four command cadences; this result is not evidence that the game is balanced for humans. Broader personas and human calibration remain open.

Checked invariants: legal map positions, finite bounded health, nonnegative balances, army caps and completed matches. Dedicated regression tests additionally cover command ownership, malformed event locations, event budget, ceasefire/promise exploits, simultaneous damage and deterministic full-match reconstruction.

Two defects were found through this process and retained as regressions: sequential damage/movement gave initiative to array order; friendly separation could invalidate a riverbank route. These were fixed in the referee rather than masked in the renderer.

The production build has Vite's advisory about a JavaScript chunk over 500 kB (Three.js and postprocessing). It is approximately 164 kB gzipped. Asset streaming, device profiling and higher-detail art are future work. Performance mode disables bloom/shadows and reduces pixel density. No frame-rate claim has been made.

Run `npm run verify` to reproduce the gates. Browser output is in ignored `test-results/`; the local presentation image is in ignored `artifacts/ashen-crown-combat.png`. No API calls or API credentials are part of the game.
