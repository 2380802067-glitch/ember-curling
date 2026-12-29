# Ember Ice — Curling Clash

An original top-down curling game for keyboard and mouse. You are **Ember**
(orange handles); **Teal** is an AI skip that reads the house, simulates
candidate shots, and calls draws, guards, freezes, peels and takeouts.

## The match

- Choose 4, 8 or 10 ends on the title screen (keys 1/2/3, or click for 8).
- Each end, both teams throw 8 stones, alternating. The team with **hammer**
  throws last; hammer passes to the team that did not score, and a blank end
  keeps it where it is. A tied match goes to an extra end.
- Scoring is classic curling: only one team scores per end — the side with
  the stone closest to the button counts every stone nearer than the
  opponent's best. The end, hammer and score are always on screen, with a
  per-end scoreboard and remaining-stone pips.

## Delivering a stone

1. **Aim** with the mouse (arrow keys fine-tune). A dotted preview shows the
   first part of the line, curl included, then fades.
2. **Curl** with Q (left), E (right) or the on-screen buttons. Curl is real
   physics: lateral drift that bites harder as the stone slows.
3. **Power**: hold the mouse or Space and the meter sweeps; release to
   deliver. The white tick marks draw weight to the button; guard weight is
   below it, takeout weight well above.
4. **Sweep** while your stone slides: hold mouse/Space or scrub the mouse.
   Sweeping polishes the ice ahead of the stone — less friction, straighter
   line — leaving a glossy brush trail with two animated sweepers.

## Physics and rules

- Ice friction, handle curl, spin decay and elastic stone-on-stone
  collisions, so guards, freezes, hit-and-rolls and takeouts all emerge from
  the simulation rather than scripted outcomes.
- A delivered stone stopping short of the far hog line, or through the back
  line, is removed. Stones leaving the sheet sideways are out of play.
  (Simplification: free-guard-zone removal is not enforced — guards stand.)
- Teal's skip evaluates simulated outcomes of its candidate shots, seasons
  them with match strategy (guard with hammer early, take out when behind),
  and executes with human-scale error.

## Presentation

- The sheet seen from above: pebbled, scratched ice, house rings, hog/back/
  tee lines, free-guard-zone shading, the hack, granite stones with team
  handles, shadows and a brush trail.
- Synthesised WebAudio: slide rumble that follows stone speed, granite
  clack scaled by impact, brush swish, charge ticks and score chimes. M mutes.
- P pause, H help overlay, R restart. Seeded RNG throughout: `?seed=` picks
  a reproducible match, `?shot=start|play|sweep|end&seed=1` shows the
  deterministic screenshot scenes.

## Running it

Static files under `game/`, no build step, no network, no external assets.
Open `game/index.html` in desktop Chrome, or `node serve.ts` and visit
http://localhost:8080.
