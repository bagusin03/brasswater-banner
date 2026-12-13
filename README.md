# brasswater-banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bagusin03/brasswater-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bagusin03/brasswater-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Brasswater Banner** — turn-based tactics on the drowned clockwork isles. Five Lantern Wardens (Warden, Lancer, Mortar, Tidecaller, Scout) fight the Rust Choir across a 12×9 grid where kelp and ruins give cover, high ground adds accuracy, flanks and the Scout's Lantern Mark stack, powder barrels chain, and the Leviathan Engine paints burning crosses you must vacate. Every shot has a forecast that names each modifier, so a miss always has a reason in the Captain's Log.

- 6 campaign missions (rout, kelp ambush, shrine capture, boss hunt, 6-round survival with waves, Leviathan finale), stars and squad levels
- Seeded skirmish, daily seed and Endless Tide — same seed, same battle
- Enemy AI that seeks cover, focus-fires, heals/buffs its choir and telegraphs boss salvos; an Autopilot that commands your squad with the same tactician (it wins mission 1 on every tested seed: `node test/simulate.mjs`)
- Mouse and keyboard, undo move, overwatch, synthesised sound and harbour ambience, no assets and no network: plain static files under `game/`

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand in / verify the dossier exactly as the grader builds it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node test/simulate.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=0d6e5fs5&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
