# Ashen Crown

An independent, local-first dark fantasy RTS. Do not edit or import from Skirmish.

## When asked to set up a playtest

1. Work from the repository root. Check Node.js (22.12+), npm, curl and tar. Use a current desktop browser with WebGL2. Model loading also needs several GB of available memory.
2. Run `npm ci`, then `npm run play` in a long-lived terminal. Let first-time downloads and model loading finish. Everything installs inside this checkout. No credentials or paid inference service are required.
3. Verify the game at `http://127.0.0.1:5180/` and both model health endpoints at ports 5181 and 5182 (`/health`). Open the game in the player's browser and point them to **Learn to play**. Leave the process running.
4. If a port is occupied, use three consecutive free ports by setting `ASHEN_PORT` before launch. On Linux a runtime loader error can identify a missing system library. On Windows use the bundled curl.exe and tar.exe on PATH. Download or checksum failures can be retried with `npm run play`. A successful build or a standalone Vite server alone does not verify diplomacy.

## Architecture

- `src/sim`: authoritative fixed-step game rules. No DOM, renderer, fetch, wall clocks or Math.random. All gameplay randomness uses match state.
- `src/ai`: local rival policy and a provider interface. A provider proposes; simulation validates. No API keys in browser code.
- `src/view`: disposable Three.js presentation. It reads game state, never changes combat/economy.
- `src/ui`: concise player-facing UI. Commands go through the same referee as AI.
- `src/main.ts`: frame/input orchestration, not game rules.

## Working loop

1. Read `docs/SESSION.md`, `docs/ROADMAP.md`, and git status.
2. Make one complete, testable feature. Update the roadmap honestly.
3. Run relevant simulation tests; `npm run build` must pass.
4. Gameplay/rendering changes require browser playtesting and screenshot inspection.
5. Balance changes require `npm run simulate -- 100` and inspect outcomes. Never confuse bots with human fun measurements.
6. Commit completed work locally. No remote publication without instruction.

Preserve deterministic replay. Events must be announced, contestable and bounded. Never grant a hidden combat advantage to the AI. Keep UI compact and readable; explain an action in ordinary English. Every displayed ability must work. Do not claim local heuristics are an LLM, learning model, or trained RL policy.
