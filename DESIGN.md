# Dragon Egg — Design & Gameplay Foundation

## 1. Fantasy Theme
- **Premise**: You are the **Emberhatch Guardian**, a young winged dragon sworn to protect the last glowing **Dragon Egg** inside a volcanic caldera sanctum.
- **Tone**: Warm, heroic dark-fantasy arcade—high-stakes defense with clear silhouettes, glowing magic, and snappy feedback.
- **Faction Contrast**:
  - **Guardian & Egg**: Warm solar tones (gold, amber, ember orange, soft ivory).
  - **Invaders**: Cool/corrupted tones (goblin moss green, shadow-bat violet, imp crimson) for instant threat readability.

## 2. Visual Style
- **Art Direction**: Stylized 2D vector-and-glow aesthetic on a fixed `960×540` logical canvas scaling cleanly to 16:9 viewports.
- **Color Palette**:
  - Sky / Depth: Obsidian plum (`#140b1d`) → twilight magenta (`#2a132c`) → volcanic ember (`#4a1b1d`).
  - Warm Accents: Gold (`#ffd166`), flame orange (`#ff8c32`), magma core (`#ff5a1f`).
  - Support / Shield: Astral teal (`#72efdd`).
- **Feedback & Juice**: Radial glow auras, hit-flashes, animated wings, screen shake, ember particles, floating popups, and diegetic egg cracks below 75% and 40% HP.

## 3. Game Environment (Single-Screen Arena)
- **Foreground**: Solid volcanic stone floor lined with glowing lava fissures along the bottom edge.
- **Centerpiece**: The woven **Volcanic Nest** holding the Dragon Egg at bottom-center.
- **Midground Platforms**: Four symmetrical one-way stone ledges (two lower outer, two upper inner) for vertical mobility and aiming vantage points.
- **Background**: Layered volcanic ridge silhouettes, twinkling starfield, and a radial magma glow rising behind the nest.

## 4. Overall Gameplay Flow
1. **Start Screen**: Animated egg emblem, title, compact control guide, and `PLAY` button.
2. **Active Wave Loop**:
   - Enemies spawn from the edges and sky (**Goblins**, **Shadow Bats**, **Fire Imps**).
   - Move, double-flap across ledges, and breathe fire toward the cursor or facing direction.
   - Collect **Golden Embers** (heals egg + bonus score) and **Sun Crystals** (temporary shield + rapid fire).
   - Clear the wave kill target to heal the egg slightly and advance to the next, faster wave.
3. **Pause (`P`)**: Freezes simulation cleanly with resume option.
4. **Game Over (`R` / `PLAY AGAIN`)**: Egg shatter effect, `localStorage` high-score update, final stats summary, and instant replay.
