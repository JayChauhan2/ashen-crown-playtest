# Ashen Crown

The Five Kingdoms is a daytime fantasy RTS about building a realm while a rival ruler does the same. Its 21 sites include five capitals, two home keeps and workshops that produce gold, timber and stone.

Open the letter panel and choose **All rulers** to ask who has something to offer. Choose a ruler to negotiate privately. For example, write “I offer 120 gold for one of your Lantern moth companies” to Queen Ilyen of Elderfen. Read the draft, send a revision or type **sign**. Companies arrive at the receiving keep with their current health. Regional rulers also negotiate over joining your realm. **View ruler** opens a rotatable 3D portrait.

The rulers remember your public battlefield orders, signed deals, and the letters you send them. Private letters stay with their recipient. Ask “What did I tell you about the lighthouse?” or “Why do you distrust me?” Memories carry into later battles in the same browser. Practice uses a separate, temporary history.

## Playtest with your agent

Give your agent this instruction:

> Clone this repository, follow the playtest setup in AGENTS.md, start the game with both local models, and open it for me.

From a checkout, run these commands in order:

```sh
npm ci
npm run play
```

Use Node.js 22.12 or newer, npm, curl, tar and a browser with WebGL2 and graphics acceleration. The launcher selects a pinned llama.cpp build for Apple Silicon or Intel Macs, Ubuntu or Windows (x64 and ARM64). The first launch downloads roughly 5.4 GiB of Qwen weights plus the runtime, verifies their checksums, and loads both models. Allow at least 8 GB of free disk space. The game and both models run on your machine. No API key is needed.

Open **http://127.0.0.1:5180** when the server is ready. Choose **Learn to play**. Keep the launcher running during the playtest. Ctrl+C stops it. If those ports are busy, set the environment variable `ASHEN_PORT` to a free base port such as 5190. The two model servers use the next two ports.

Take a capital with a company, or open **Kingdom atlas** and offer an independent, undefended capital 150 gold and 20 timber. Its neutral workshops join you. Occupied workshops can be fought over separately. Invest 25 timber and 15 stone in a market for gold or a foundry for stone. Hold three kingdoms simultaneously for 45 seconds or destroy the enemy keep to win.

Capital ownership also changes army capabilities. Elderfen speeds up travel, Glasscourt widens firepot blasts, Redreach strengthens sieges, Saltmere improves recovery and Highmere speeds up recruitment. The atlas shows each benefit before you choose where to go.

Stonebinders break gates and build field camps. Kiln crews fire explosive pots into packed companies. Lantern moths fly between capitals and claim them at twice the usual speed. The portraits are renders of the same articulated models used on the field.

Choose **Learn to play** on the title screen for seven short lessons on the battlefield. Practice has live orders, income and letters. Both armies hold fire until you choose **Start fresh battle**, which resets the realm for a normal match. **Enter the realm** goes straight to battle.

## Controls

| Action                              | Control                                           |
| ----------------------------------- | ------------------------------------------------- |
| Select                              | Click a squad, drag a selection box, Shift to add |
| Move / attack                       | Right-click ground / enemy                        |
| Attack along a route                | A, then click                                     |
| Queue destinations                  | Shift + right-click                               |
| Select army / commander             | Tab / C                                           |
| Recruit Stonebinders / kiln crews / lantern moths | Q / W / E                                         |
| Commander healing                   | F (35-second cooldown)                            |
| Set recruit rally point             | R, then click                                     |
| Camera                              | Arrow keys, middle-drag, wheel; H returns home    |
| Control groups                      | Ctrl/Cmd + 1–4 to save; 1–4 to recall             |
| Tactical pause                      | Space; orders still work                          |

Touch: tap a squad, then tap its destination. Desktop is the primary play target; landscape and portrait controls are checked in browser tests.

Click the little **i** over a place to see who owns it and what it does. Open **Queen Veyra** to send a letter. Describe the deal in your own words. Read who owes what in the returned draft, write back to change it, then type **sign** or **decline**. Signing can exchange goods and territory, move or recruit companies, fund construction or limit attacks, claims, recruitment and building. Clauses can start later, shipments can repeat, and a clause can depend on its signer holding a particular site when it comes due. The referee checks the terms again when you sign. Active obligations appear under **Signed terms**. Use tactical pause to negotiate without losing battlefield time.

Stonebinders can raise a capturable field camp on open ground for 55 gold. It heals nearby friendly squads out of combat and counts toward forge production.

## Development

```sh
npm run check                 # simulation tests + typecheck + production build
npm run simulate -- 1000      # seeded automated battles + invariant checks
npm run test:browser          # real browser controls, chat, layout, combat
npm run replay -- battle.json # reproduce an exported match without rendering
npm run format               # format the source
npm run verify               # run all of the above verification gates
```

Install the browser once with `npx playwright install chromium`. Save replays from the tactical pause bar or the result screen. Replay files include the private letters that shaped the rulers’ decisions, including letters from earlier battles. No files or assets are imported from Skirmish.

Start agent work with **[AGENTS.md](AGENTS.md)** and **[docs/SESSION.md](docs/SESSION.md)**. **[The roadmap](docs/ROADMAP.md)** separates implemented systems from future work. This is a playable foundation for a larger RTS, not a completed commercial game or evidence that human players experience flow.
