# PASAR MALAM GP

**Drift to light your lantern boost — 8 karts, 3 laps, chili / satay / es-teh items.**

An original night-market kart racer. You drive a delivery kart through a
glowing Indonesian pasar malam (night market): the circuit threads between
sate, kopi, jamu and gorengan stalls strung with coloured bulbs, under a
red start banner. Seven rival stall-keepers race you over 3 laps.

## The mechanic

Your kart carries two paper lanterns on rear poles. **Hold Shift (or Space)
while steering to drift** — the longer the slide, the brighter and bigger
the lanterns glow. Release the drift and the stored light fires as a boost
burst. Drift well and the whole kart is readable at a glance: dim lanterns,
no boost; twin amber suns, boost ready.

## Items (drive through the glowing crates)

- **Cabai (chili)** — instant fiery boost.
- **Sate (satay skewer)** — slows the rival ahead of you; they spin with stars.
- **Es teh (iced tea)** — a shield bubble that drinks one satay hit.

Karts further back draw chili more often, so comebacks are always on.

## Controls

| Input | Action |
|---|---|
| W / ↑ | Drive |
| S / ↓ | Brake / reverse |
| A D / ← → | Steer (or hold mouse and move) |
| Shift / Space + steer | Drift — charges the lanterns |
| Click / E | Use item |
| P | Pause |
| R | Restart |

## Play

Static files, no build step, no network. Serve `game/` with any static
server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Demo scenes: `#shot=grid`, `#shot=drift`, `#shot=item`, `#shot=finish` pose
exact race moments; `#simtest` fast-forwards a full autopilot race and
reports the finish order.

## Layout

- `game/index.html` — page shell
- `game/src/track.js` — circuit spline, stalls, string lights, item rows
- `game/src/karts.js` — drivers, drift/lantern physics, items, AI, laps
- `game/src/render.js` — night-market art, karts, HUD, screens
- `game/src/main.js` — input, state machine, sound, demo scenes
- `main.ts` — hand-in: copies `game/` + `screenshots/` out, writes `dossier.json`
- `vendor/makefun-game.ts` — kit library, unchanged

MIT licensed. All art is drawn in code; all sound is synthesized.
