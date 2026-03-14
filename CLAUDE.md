# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Voxel Forge is a browser-based 3D voxel game (Minecraft-like) written as a static site with no build step. The UI is in Simplified Chinese. The entire game is three files at the repo root: `index.html`, `game.js`, `styles.css`.

## Running Locally

- Open `index.html` directly in Chrome/Edge, or serve with `python -m http.server 8000`
- No package manager, bundler, compiler, or test framework exists
- Three.js 0.160.1 is loaded from CDN (jsdelivr)

## Testing

Manual only. After changes, verify: WASD movement, Space/Shift jump/sprint, block placement (right-click) and removal (left-click), entity spawning and combat, HUD updates, and the start-panel → pointer-lock flow. Include repro steps in PRs for non-trivial gameplay changes.

## Architecture

All game logic lives in a single IIFE in `game.js` (~1600 lines). Key architectural patterns:

- **World storage**: Flat `Map` with `"x|y|z"` string keys. Access via `getBlock`/`setBlock`/`isSolid`. World is 48×48×21 blocks.
- **Rendering**: Three.js `InstancedMesh` per block type. `rebuildWorld()` does a full rebuild on any block change (not incremental).
- **Procedural textures**: Block textures generated at runtime on 16×16 Canvas elements, converted to `THREE.CanvasTexture`.
- **Terrain generation**: Custom value noise / FBM for heightmaps, moisture-based biome selection, tree spawning with spacing constraints.
- **Entity system**: Data-driven via `ENTITY_TYPES` config object. Monsters (slime, golem) and pets (fox, sheep) share structure, diverge by `kind` and AI update functions.
- **Physics**: Axis-separated AABB collision against the voxel grid (x → z → y).
- **Entity models**: Assembled from `THREE.Mesh` boxes in a `THREE.Group` with procedural animation.

**Boot sequence** (`boot()`): `createMaterials` → `setupToolbar` → `generateTerrain` → `rebuildWorld` → `populateEntities` → `respawn` → `syncCamera` → `initializeEvents` → `updateStatus` → `animate`.

**Game loop** (`animate()`): delta capping → player physics → timer decrements → entity AI/physics/animation → sun rotation → camera sync → raycast targeting → HUD render → Three.js render.

## Coding Style

- 2-space indentation in HTML, CSS, JS; semicolons in JS
- `camelCase` for variables/functions, `UPPER_SNAKE_CASE` for gameplay constants, `kebab-case` for DOM IDs/classes
- Keep code inside the existing IIFE; do not add frameworks or bundlers
- Preserve Chinese UI text unless explicitly localizing
- ES5-compatible style (no arrow functions, no class syntax, no modules)

## Commit Style

Short imperative subjects, specific and descriptive (e.g., `refine toolbar feedback`, `balance golem attack range`). One focused change per commit. PRs should summarize player-facing impact and include manual test steps.
