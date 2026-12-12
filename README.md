# ninth-lantern-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/dengjunqian2/ninth-lantern-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/dengjunqian2/ninth-lantern-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**The Ninth Lantern** — a lantern-keeper maze game. Light every brazier, read the map that fills in as you explore, and reach the glowing, clearly marked EXIT gate before your lantern oil dies. Every run is timed and counted (steps, cells, score, par, stars).

Entered in the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

## What's inside

- **Campaign**: 24 levels across 4 chapters (Ember Halls, Flooded Vaults, Thorn Gardens, Starless Deep), each with its own palette, generator mix, par time, stars and best times.
- **6 modes**: Campaign, Endless (seeded, shareable seed codes), Time Trial (countdown + sand clocks), Fog Run (tiny lantern radius), Treasure Hunt (every gem unlocks the gate), Ghost Race (race the pale keeper on the minimap).
- **7 maze generators**: Recursive Backtracker, Prim's Frontier, Kruskal Forest, Wilson's Loop-Erased Walk, Aldous-Broder Wander, Braided Loops, Recursive Division — with a "Watch it carve" gallery animating six of them side by side.
- **Mechanics**: fog of war with a filling minimap and full-map overlay, lantern oil that shrinks your light, dash stamina, coloured keys and doors (a door never seals its own key), braziers that refill oil and set your respawn, gems, spike and mud traps, paired portals, patrolling wardens with vision cones, click-to-walk A* pathfinding, compass needle to the exit.
- **Presentation**: 6 live-switchable themes plus a colourblind palette, beveled stone walls, lantern glow, ember particles, exit beacon, procedural WebAudio (no audio files), 19 achievements, lifetime stats, settings — all canvas-drawn, no assets, no network.

## Controls

WASD / arrow keys move · Shift dash · click a cell to walk there · touch swipe or on-screen pad · M full map · P pause · R restart · Space interact.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly in desktop Chrome — it plays offline from static files.

Hand-in check:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
