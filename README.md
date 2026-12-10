# G0535: Granary Anemometer

A 2D HTML5 Canvas industrial-agrarian puzzle platformer built with vanilla JavaScript (ES Modules), CSS3, and procedural Web Audio. Play as a grain-elevator wind technician calibrating interconnected cup-rotor anemometers across terraced silos while managing a strict move budget and avoiding clogged auger hoppers.

## Features

- **Pure 2D HTML5 Canvas Rendering**: Multi-layer parallax granary interiors, grain silos, connecting pipes, volumetric lighting, pooled 2D VFX (grain bursts, steam, sparks, wind streaks, landing dust), and animated technician sprites.
- **Interconnected Anemometer Puzzles**: Rotate 3-cup wind rotors in `45°` increments to equalize wind-speed gauges across all towers (`LOW`, `HIGH`, `OK`) within `±0.2 m/s` of the sector target. Upstream rotor adjustments shift coupled downstream towers.
- **Strict Move Budget & Exact-Match Refunds**: Meaningful actions consume moves; achieving a one-time exact match (`±0.05 m/s`) on a tower refunds `+2` moves.
- **Mechanical Obstacles & Controls**: Static, moving, and periodic clogged auger hoppers (`IDLE → WARNING → ACTIVE`), patrolling rotary blades, moving shuttle gantries, vertical lifts, steel ladders, breaker switches, and elevator controls.
- **Two Complete Playable Levels**:
  - **Level 1 – The Calibration Room**: Hazard-free tutorial introducing movement, jumping, rotor calibration, interconnected gauges, and move refunds.
  - **Level 2 – The High-Pressure Finale**: Five interconnected towers, narrow catwalks, moving/periodic auger hoppers, and a strict `38`-move budget.
- **Persistent Progression & Procedural Audio**: `localStorage`-backed level unlocks, best completion stats, independent SFX/Music volume sliders, mute toggle, and responsive desktop/mobile touch controls.

## Controls

| Action | Desktop | Mobile / Touch |
| --- | --- | --- |
| Move Left / Right | `A` / `D` or `←` / `→` | On-screen `←` / `→` buttons |
| Jump | `Space` (or `W` / `↑`) | On-screen `JUMP` button |
| Climb Ladders | `W` / `S` or `↑` / `↓` | — |
| Adjust Rotor / Flip Switch / Lift | `E` or Left Click | Tap gauge / switch on canvas |
| Puzzle Hint | `H` or HUD `Hint` button | HUD `Hint` button |
| Pause / Resume | `P` or `Esc` | HUD `Pause` button |
| Restart Level (Confirm) | `R` | HUD `Restart` button |

## Project Structure

```text
g0535-granary-anemometer/
├── index.html
├── style.css
├── README.md
└── src/
    ├── main.js
    ├── engine/
    │   ├── audio.js
    │   ├── camera.js
    │   ├── collision.js
    │   ├── gameLoop.js
    │   ├── input.js
    │   ├── physics.js
    │   └── vfx.js
    ├── entities/
    │   ├── anemometer.js
    │   ├── interactable.js
    │   ├── obstacle.js
    │   └── player.js
    ├── levels/
    │   ├── environmentRenderer.js
    │   ├── levelData.js
    │   └── levelManager.js
    ├── state/
    │   ├── gameState.js
    │   └── progressionStore.js
    └── ui/
        └── uiManager.js
```

## Running Locally

Because the game uses native ES Modules (`<script type="module">`), serve the directory over HTTP rather than opening `index.html` directly via `file://`:

```powershell
npx --yes serve .
```

Or with Python:

```powershell
python -m http.server 8080
```

Then open the displayed `http://localhost:...` URL in a desktop or mobile browser.
