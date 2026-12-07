# Simulation first

The old game's central maintenance problem was that rules, rendering, UI and AI were entangled. Ashen Crown starts with a single independent referee and explicit command boundaries.

```text
Mouse / keyboard / chat                  Local rival policy
            |                                  |
            +------------ Command -------------+
                              |
                        command(state)
                              |
                   fixed step: 100 milliseconds
                              |
      movement -> simultaneous damage -> economy / captures
                              |
       state frame -> player observations -> event director
                              |
                   state + journal + events
                         /          \
                 Three.js + HUD    headless evaluation / replay
```

## Ownership of systems

| Location                  | Owns                                                                  | Must not do                                |
| ------------------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| `src/sim/engine.ts`       | Commands, fixed tick, combat, production, capture, result, replay     | DOM, model calls, wall clock               |
| `src/sim/path.ts`         | Movement routes and valley bounds                             | Read rendered terrain                      |
| `src/sim/data.ts`         | Prices, caps, units, map bounds                                       | Duplicate balance constants in UI          |
| `src/sim/diplomacy.ts`    | Bounded agreements, expiry, costs, betrayal, local interpretation     | Invent troop changes in prose              |
| `src/sim/intelligence.ts` | State frames, transparent player observations, tension                | Claim to infer subjective boredom reliably |
| `src/sim/director.ts`     | Catalogue parameters, validation, budget, scheduling, outcome windows | Change combat stats or grant ownership     |
| `src/ai/rival.ts`         | Legal tactical proposals, counter recruitment, target selection       | Spend or deal damage directly              |
| `src/view/`               | Terrain, models, instancing, particles, audio, labels                 | Mutate game state                          |
| `src/ui/hud.ts`           | Player-facing information and commands                                | Reimplement simulation rules               |
| `src/main.ts`             | Input, animation loop, pause, lifecycle                               | Become a second game engine                |

## Adapting the Runtime Intelligence plan

Source read: `Downloads/Skirmish Runtime Intelligence Implementation Plan (1).pdf`. This is a new real-time game, so the plan's turn-based rules were not copied literally.

- **Two decision systems, one referee:** Veyra plays the match; a separate director creates contestable supply opportunities. The command validator and event validator are authoritative.
- **State frame:** every five simulation seconds, record power on both sides, holdings, income, score, contested sites, tension, target tension and pacing phase.
- **Player model:** derive aggression, command variety, repetition, spending, diplomacy frequency and confidence from the recent command journal. These are transparent proxies. They do not establish the player's psychological state.
- **Pacing:** opening, build, clash, breather, climax. Supply opportunities require a lull relative to the current target tension; no event interrupts an agreement.
- **Fairness:** announced 18 seconds in advance, reachable frontier locations, at least 18 units from a keep, no repeated location, no overlapping event, 70-second cooldown and three-event budget. Both armies can claim the same reward under identical rules.
- **Outcomes:** record pre-event tension and the change 30 seconds after arrival, along with execution/rejection reasons. Deterministic selection has propensity 1. This is logging, not a learned reward model.
- **Chat consequences:** resource transfers, finite ceasefires, shrine promises, trust damage, tactical responses, local rivalry memory after completed matches.

The first catalogue has one executable opportunity. Raiders, weather, neutral encounters, price governors and learned selectors are future work. Neither a heuristic classifier nor a seed sweep is presented as trained intelligence.

## Determinism and replay

The seed, initial profile inputs, external command tick/order and simulation options reproduce a match. Production, combat, diplomacy and event effects all advance through `step()`. Render frame timing only decides how many fixed ticks to request. Hidden tabs pause the game. Visual randomness never enters the referee.

Damage in a tick resolves simultaneously from a shared position snapshot. This prevents array insertion order from granting first-strike advantage.

## Local inference

The simulation advances at 10 Hz. Strategic reviews run on local Qwen2.5 1.5B via port 5181, or optionally in the WebGPU worker. Correspondence uses Qwen2.5 7B on port 5182. The letter writer receives the recent exchange, holdings, trust, signed agreements and current draft. Each proposed clause names its acting ruler, game operation, target, amount and timetable. A second local reading can repair a draft that fails validation. The referee validates the combined obligations, previews their immediate effects at signature, and checks later deliveries at their due ticks. Model outages return a courier failure. The journal records the actual wording and terms so replays need no model.

## Royal memory

Accepted commands and observed outcomes append to a common match record with explicit audiences. All rulers see field orders and territorial events. Only the parties see a private letter or treaty. Each ruler updates a separate opinion, including standing, attack districts, diplomacy, recruitment and construction. A public letter can address a threat to one ruler. A written promise and an actual delivery are separate observations.

Local correspondence classifies a letter’s tone and recipient. These readings enter the command journal for deterministic replay. Private factual recall selects a passage from the player’s original letters. Other answers receive a small relevance-ranked selection of past words and observed deeds. Public council prompts receive public evidence. Prices and accession use the court’s own standing, and Veyra’s tactical planner uses the player’s order history for recruitment and targeting.

IndexedDB appends campaign observations in the same browser. Practice neither imports nor writes campaign memory. An exported version 5 replay includes the starting history, including past private letters, so it can reproduce each ruler’s decisions. A replay loaded on another machine needs neither local storage nor a model call.

## Validation boundaries

Unit tests cover complete replay, equal combat, routing, caps, costs, captures, training, healing, agreements, exploit prevention, event fairness and match termination. Browser tests exercise the real controls, editable drafts, acceptance, downloads, small layouts and combat presentation. Seeded bot matches check termination, positions, finite health, budgets and caps.

The current simulation sweep varies seed and command cadence. It is not a calibrated collection of human personas; win rates from it are engineering signals, not a claim of human balance. Human playtesting must establish readability, pacing and enjoyment.
