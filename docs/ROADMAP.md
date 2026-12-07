# Ashen Crown development checklist

## Implemented

- [x] Independent local project and package lock; no Skirmish imports or keys.
- [x] Fixed-step simulation, explicit command referee and a full-match replay.
- [x] Headless battle runner and reproducible regression tests.
- [x] Five kingdoms across 21 sites, an interactive political atlas, military conquest and peaceful accession.
- [x] Continuous army movement, selection boxes, attack-move, queued routes, rally points and control groups.
- [x] Stonebinders with siege damage, kiln crews with splash damage, fast-capturing lantern moths and a commander. Original articulated models and rendered portraits.
- [x] Simultaneous combat, wounded formations, keep defence, retreat healing and commander healing.
- [x] Shared economy, recruit queues, army caps, forge production bonus and commander recall.
- [x] Territorial-majority victory, keep destruction, time limit, defeat and restart.
- [x] Mills and quarries supply recruits, markets and foundries. Local diplomacy handles timber shipments and priced territorial transfers.
- [x] Local rival: recruitment counters, split pressure, defence, retreat, healing and visible target markers.
- [x] Editable conversation, finite truces, paid peace, promises, threats, trust and completed-match memory.
- [x] On-device Qwen2.5 7B for correspondence and 1.5B for strategic focus.
- [x] Schema-constrained proposals, stale-plan rejection, periodic strategy and accepted-action replay.
- [x] Five distinct kingdom benefits, capital development and replayable council choices to seek alliances or invest in industry.
- [x] State frames, player observations, tension phases and bounded event director.
- [x] Warned, contestable supply caches; validation, budget, cooldown, rejection logs and outcome windows.
- [x] Timber-framed village architecture, tiled roofs, planted fields, layered woodland, a flowing creek and a closer inspection camera.
- [x] Original procedural 3D battlefield: masonry, woodland, field camps, rocks, roads, ruins, banners, wind towers, smoke, sparks, firepots, instanced troops and bloom.
- [x] Procedural sound cues, ambient audio, mute, reduced motion and performance mode.
- [x] Seven hands-on battlefield lessons with protected practice and an explicit fresh battle start.
- [x] Compact HUD, minimap, tactical pause and keyboard guide.
- [x] Browser checks for desktop, short landscape and portrait controls.
- [x] Agent instructions, architecture map, test commands and continuation notes.

## Next: deepen the playable battle

- [ ] Human playtest: first order, losses understood, useful retreat, win/loss understood.
- [ ] Better squad steering in crowded formations; congestion metrics in the simulator.
- [ ] Hold-ground stance and guard/escort orders, with clear visual feedback.
- [ ] Siege equipment and a real choice between attacking the keep and holding a majority of capitals.
- [ ] Placeable fortifications and rebuildable economy, using the same deterministic commands.
- [ ] More authored terrain and an asymmetrical second map with measured route fairness.
- [ ] Camera framing, composition, effects and sound pass based on actual play.

## Next: richer character and world

- [x] Freeform letters, negotiable multi-clause drafts, signatures, timed obligations and conditional shipments.
- [x] Six named rulers with 3D portraits, private and public letters, local court treasuries, negotiated accession, and signed exchanges of living companies. Rulers assess battlefield strength, capital pressure and past dealings when bargaining.
- [x] Battlefield place inspection and visible company roles.
- [x] Each ruler remembers public orders, private correspondence and treaty outcomes across battles in the same browser. Relevant evidence informs letters, prices, accession and Veyra’s field plans.
- [ ] Explicit rumor verification.
- [ ] A player-visible control to clear royal memories.
- [ ] Neutral raiders and defended supply caravans; all spawns warned and killable.
- [ ] Weather with visible rules affecting both sides.
- [ ] Two or three concise encounters with actual tradeoffs.
- [ ] Champion identity, commander progression and limited active abilities.
- [ ] High-detail character and building assets, animation blending and spatial sound.

## Later, behind evidence gates

- [ ] Multiple credible scripted player personas and mirrored-map evaluations.
- [ ] Post-match fun/fair feedback and richer intervention outcome windows.
- [ ] Calibrated player model and cross-match balancing using human evidence.
- [ ] Profile the optional WebGPU worker on supported devices and compare it with llama.cpp.
- [ ] Learned intervention selection only after it beats the local policy with no fairness regression.
- [ ] Campaign and multiplayer only after authoritative simulation and desync tests are established.

Do not mark a category finished because its first example exists. The first cache does not complete the event catalogue; the local rival does not complete the API or learning work; procedural graphics do not complete the art direction.
