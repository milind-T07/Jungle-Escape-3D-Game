# JUNGLE ESCAPE 3D

A premium 3D endless temple runner built with **Vite**, **TypeScript**, **Three.js**, **MediaPipe Tasks Vision (`HandLandmarker`)**, and **Web Audio API**.

---

## Key Features

- **8 Dynamic Procedural Biomes**: *Ancient Jungle*, *Temple Ruins*, *River Bridges*, *Mountain Cliffs*, *Underground Temple*, *Dangerous Forest*, *Ancient Fire Temple*, and *Mysterious Night Jungle* with smooth atmospheric fog & lighting transitions.
- **Graphics Tiers & Post-Processing**: **Low**, **Medium**, **High**, and **Ultra** (`EffectComposer` + `UnrealBloomPass`), pooled particles (fireflies, falling leaves, dust bursts, coin sparks, speed lines, rain), animated water/lava/waterfalls, and dynamic shadows.
- **5 Playable Characters**: *Kael Mercer*, *Aria Vale*, *Tarek Ironcrest*, *Vaelen Stoneheart*, and *Nova-7* — unlockable with coins, featuring smooth blended sprint, jump, double-jump spin, slide, turning tilt, and stumble animations.
- **Distance-Based Difficulty Tiers (`0m` -> `10,000m+`)**:
  - `0–500 m`: Beginner
  - `500–1,500 m`: Explorer
  - `1,500–3,000 m`: Adventurer
  - `3,000–5,000 m`: Temple Master
  - `5,000–8,000 m`: Relic Hunter
  - `8,000–10,000 m`: Extreme
  - `10,000+ m`: Endless Extreme
- **14 Pooled Obstacle Types**: Rolling boulders, swinging logs, falling pillars, fire traps, broken bridges, road gaps, low hanging branches, moving temple walls, spinning stone traps, collapsing platforms, moving sentinels, surging river crossings, falling trees, and multi-lane temple walls.
- **Coins, Rare Gems, Ancient Artifacts & 6 Power-Ups**: Golden Coins, Emerald Gems (+5), Ancient Artifacts (+15), plus **Coin Magnet**, **Jade Shield**, **Spirit Boost**, **2x Coins**, **2x Score**, and **Revive Ankhs** (upgradable in the Temple Shop).
- **5 Game Modes**: *Classic*, *Extreme*, *Coin Rush*, *Survival*, and *Daily Challenge*.
- **3 Independent Control Modes**:
  1. **Keyboard** (`ArrowLeft`/`A`, `ArrowRight`/`D`, `ArrowUp`/`W`/`Space` + Double Jump, `ArrowDown`/`S`, `Esc`, `Enter`)
  2. **Mouse** (Click-and-drag gestures + on-screen `LEFT`, `RIGHT`, `JUMP`, `SLIDE` action buttons)
  3. **Individual Index Finger Controls (Webcam AI)** (MediaPipe 21-landmark tracking focusing on index fingertip `[8]` relative to palm/wrist anchor to compensate for hand drift, glowing fingertip dot & movement trail line, Start/Stop Camera, learned finger range calibration, sensitivity & cooldown sliders, hysteresis + neutral reset, and graceful fallback)
- **Full Progression & Web Audio**: Local Leaderboard, Statistics Dashboard, Shop, synthesized jungle music, thunder/rain/waterfall ambience, footsteps, and gameplay SFX saved in `localStorage`.

---

## Running the Game

> **Important:** Always run through **Vite** (`npm run dev`) or serve the compiled `dist/` folder — do **not** open the root `index.html` directly with VS Code Live Server (port 5500), because browsers cannot compile `src/main.ts` without Vite.

```bash
npm install
npm run dev
```
Open **`http://localhost:5173/`** in Chrome, Edge, or Firefox.

For a production build:
```bash
npm run typecheck
npm run build
npm run preview
```
