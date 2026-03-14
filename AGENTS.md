# Repository Guidelines

## Project Structure & Module Organization
This repository is a small static browser game with no build pipeline. `index.html` boots the canvas, HUD, and start panel, and loads Three.js from a CDN. `game.js` contains all gameplay code, including world generation, input handling, rendering, entities, and HUD state. `styles.css` owns the full visual layer for the page and in-game UI. `README.md` is a minimal project note. There is no `src/`, `tests/`, or asset folder yet, so keep related changes close to the file they affect.

## Build, Test, and Development Commands
There is no compile step.

- `python -m http.server 8000` runs the project locally at `http://localhost:8000/index.html`; use this when debugging browser caching, input, or pointer-lock behavior.
- Open `index.html` directly in Chrome or Edge for a quick smoke test.
- `rg "function|const|let" game.js` is useful for navigating the single-file game logic during edits.

## Coding Style & Naming Conventions
Match the existing style: 2-space indentation in HTML, CSS, and JavaScript; semicolons in JS; and descriptive, compact functions. Use `camelCase` for variables and functions, `UPPER_SNAKE_CASE` for gameplay constants such as world limits or physics values, and `kebab-case` for DOM IDs/classes. Keep browser code inside the existing top-level IIFE in `game.js`; avoid adding frameworks or bundlers unless the project is intentionally reorganized. Preserve the current Chinese-facing UI copy unless the change is explicitly about localization.

## Testing Guidelines
There is no automated test suite yet, so manual verification is required. Test movement (`W`, `A`, `S`, `D`, `Space`, `Shift`), block placement/removal, entity spawning and combat, HUD updates, and the start-panel to pointer-lock flow. For non-trivial gameplay changes, include short repro steps in your pull request. If automated tests are added later, introduce a dedicated `tests/` directory rather than mixing test files into the root.

## Commit & Pull Request Guidelines
The current history uses very short imperative subjects (`add`). Keep the imperative style, but make subjects specific, for example `refine toolbar feedback` or `balance golem attack range`. Prefer one focused change per commit. Pull requests should summarize player-facing impact, list manual test steps, link related issues, and include screenshots or short clips for UI or visual changes.
