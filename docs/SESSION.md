# Continue here

This is **Ashen Crown**, a separate dark-fantasy RTS.

User instruction: build the ambitious new game locally first. Preserve Skirmish. Work autonomously on a structure that supports agent development and repeatable testing. Do not require the user to find all the broken interactions. Keep inference on device.

Read `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`, and `docs/ROADMAP.md`. Check git status before editing.

## Current game

The current battle is The Five Kingdoms. Players can conquer capitals, secure alliances, build markets or foundries and negotiate for timber or territory. Each kingdom grants a different benefit to its owner. Losing the majority resets the victory timer. Army rendering interpolates poses between referee ticks. The company dock uses portraits baked from the battlefield models. All gameplay runs through a deterministic referee outside the renderer. Three.js builds the settlements and terrain locally. The repository includes the surface textures and their credits in public/materials.

Run `npm run play`, open `http://127.0.0.1:5180`. This is its own port and repository. `npm run check`, `npm run simulate -- 1000`, `npm run test:browser`, and `npm run replay -- path.json` are the verification tools.

The DEV-only `window.__ASHEN__` exposes snapshots, real commands, stepping, selection, camera focus/projection, replay export and render diagnostics. It is deliberately available for automation, not a second rules path. Production builds omit it.

## Important fixes already made

- Canonicalize positions in command/event records; never retain references to a building queue in an event.
- Resolve damage together from positions at tick start. Sequential movement/damage created side advantage.
- Local Qwen2.5 7B reads correspondence and proposes compound treaties. Qwen2.5 1.5B periodically chooses a tactical focus. Accepted choices enter the replay journal. The referee supplies exact treaty terms.
- The Five Kingdoms writes replay format 5, including the initial royal memories needed to reproduce a battle. Format 4 runs with its original tactics and prices. Format 3 loads with its original letter-pricing rules. Build f63e17d runs format 2. Check out 5a898e6 separately to play river-map recordings.
- A ceasefire cannot be chained for free indefinitely. There is a 45-second post-agreement cooldown. A new agreement cannot erase an existing promise.
- The dead commander is recruitable through Recall Commander.
- Tactical pause does not block orders. Opening help pauses the fight.
- Keep simulation time separate from particles, audio and wall clocks. Replay does not perform network calls.

## Preferences

Dark fantasy; intentional visuals; compact readable HUD; ordinary English; short chat and offers. Distinguish implemented work from future work. Keep changes modular, exercise the game yourself and commit finished changes locally. Do not claim the game has a trained model or that automated battles prove it is fun.
