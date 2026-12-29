# ember-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/2380802067-glitch/ember-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/2380802067-glitch/ember-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Ember Ice — Curling Clash** is an original top-down curling game: you skip Ember (orange handles) against Teal's AI skip over 4, 8 or 10 ends, eight stones a side per end, alternating deliveries with hammer throwing last. Aim with the mouse, set curl with Q/E, hold and release to throw on a sweeping power meter (the white tick is draw weight), then sweep your sliding stone — hold the mouse or Space, or scrub the mouse — to polish the ice ahead of it, cutting friction and straightening its line while a glossy brush trail and two animated sweepers work in front of the granite. The physics is a real simulation: ice friction, handle curl that bites as the stone slows, elastic stone-on-stone collisions for takeouts, hit-and-rolls and freezes, hog-line and back-line removals, classic one-team-scores counting, hammer passing to the team that did not score, blank ends keeping hammer, and an extra end when the match is tied. Teal's skip reads the house and simulates candidate draws, guards, freezes, peels and takeouts before calling its shot, then executes with human-scale error. The sheet is painted from above with pebbled, scratched ice, the full house, hog/back/tee lines, free-guard-zone shading and the hack; the end, hammer and score stay on screen beside a per-end scoreboard, stone pips, a power meter, curl selector and sweep meter. Sound is synthesised WebAudio — slide rumble, granite clack, brush swish — with no audio files. No dependencies, no network, no external assets: plain ES modules split one job per file, a pure deterministic world simulation (seeded RNG, `?seed=` and `?shot=start|play|sweep|end` scenes), verified headlessly.

## Controls

- **Mouse** aim · **hold + release** charge power and deliver · **hold / scrub** while sliding to sweep
- **Q / E** curl left / right · **← →** fine aim · **↑ ↓** set power · **Space** charge / sweep
- **1 / 2 / 3** 4, 8 or 10 ends on the title screen · **P** pause · **H** help · **M** mute · **R** restart

## Run it

```sh
node serve.ts # then open http://localhost:8080 — or simply open game/index.html
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=50qck2hy&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
