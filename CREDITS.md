# Credits & Licenses / 致谢与许可

This project is an original work. No third-party code, shaders, textures, models, music or sound
samples are bundled or copied. The items below are either conceptual references or redistributable
fonts.

## Conceptual reference (no code or assets used)

- **greggman/cyber-web-city** — <https://github.com/greggman/cyber-web-city>
  - License: **MIT License**, Copyright (c) 2026 Gregg Tavares (`LICENSE.md` in that repository;
    also reported as SPDX `MIT` by the GitHub API and `"license": "MIT"` in `package.json`).
  - Ideas taken: tiered/setback megacity building massing; height fog matched to the horizon plus
    ray-sampled volumetric in-scattering for a rain-soaked neon night city.
  - We wrote our own WebGPU renderer, WGSL shaders, city generator, overlay and sound synthesiser
    from scratch (`src/shaders/scene.wgsl`, `src/shaders/post.wgsl`, `src/overlay.js`,
    `scripts/audio.mjs`). No code, shaders, assets, signs or layouts were copied.

## Fonts (SIL Open Font License 1.1)

The following fonts are redistributed unmodified as WOFF2 subsets from the `@fontsource` packages
(v6.0.0), with their license texts in `public/fonts/`:

- **Orbitron** — Copyright 2018 The Orbitron Project Authors — `public/fonts/OFL-Orbitron.txt`
- **Rajdhani** — Copyright 2014 The Rajdhani Project Authors — `public/fonts/OFL-Rajdhani.txt`
- **JetBrains Mono** — Copyright 2020 The JetBrains Mono Project Authors — `public/fonts/OFL-JetBrainsMono.txt`

Chinese text is rendered with the system font `Noto Sans CJK SC` (not bundled).

## Project license

MIT — see `LICENSE`.
