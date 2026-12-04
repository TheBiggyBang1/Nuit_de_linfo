# CHRONOS — The Museum of Humanity's Achievements

An immersive journey through twenty years of achievements and twenty years of possibilities, 2006 – 2046.
Built for La Nuit de l'Info 2026 with Vite, React, TypeScript, Three.js, React Three Fiber and GSAP ScrollTrigger.

No backend, no API key, no paid service. Everything (models, fonts, Draco decoder) is served from the project itself.

## Installation

Requires Node 20.19 or newer (tested with Node 22.20).

```powershell
npm install
```

```powershell
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server on http://localhost:5173 |
| `npm run build` | Type check, then production build in `dist/` |
| `npm run preview` | Serves `dist/` on http://localhost:4173 |
| `npm run typecheck` | TypeScript only |
| `npm run optimize:assets` | Rebuilds the light planet textures in `public/optimized` |

## The visit

1. **Opening**: the title over a rotating Earth, then *Begin the Journey*.
2. **Six exhibitions**: AI, Medicine, Space, Energy, Human Body, Environment. Each goes through the achievement, why it mattered, the crossing of time, a possible future, and how it could improve life.
3. **Finale**: back to Earth surrounded by the six achievements, then restart or revisit.

Scroll freely, or press play for the guided tour (about six and a half minutes). Documented history is always labelled *PAST* with a solid timeline. Speculation is always labelled *FUTURE* with a dashed timeline and a notice.

| Key | Action |
| --- | --- |
| `Space` | Play or pause the guided tour |
| `N` | Skip to the next passage |
| `←` `→` | Previous or next exhibition |
| `1` – `6` | Go to an exhibition |
| `M` / `C` / `F` / `R` | Sound / subtitles / fullscreen / restart |

URL options: `?mode=text` opens the 2D text version, `?quality=high|medium|low` fixes the rendering tier, `?debug` exposes `__chronos` (renderer statistics) and `__go(chapter, t)` (hold any moment, for example `__go(3, 0.7)`).

## Architecture

```
src/
  config/      content and data: chapters, narration, asset registry, world layout, quality tiers
  state/       journey.ts (per-frame values), store.ts (UI state, zustand)
  lib/         loading, camera path, scroll, narration, sound, procedural human, shaders
  hooks/       shared React and R3F hooks
  components/
    three/     canvas, camera, sky, light, water, cuts, post-processing
    ui/        top bar, film titles, subtitles, timeline, menu, text version
  scenes/      one file per hall (lazy loaded)
```

- **One canvas, one progress value.** The page is a tall scroll track. `lib/scroll.ts` is the only place that converts scroll to journey progress, and every animation is a function of that progress, so the journey plays in both directions and any moment can be opened directly.
- **Two kinds of state.** `journey.ts` is mutated every frame without re-rendering React. `store.ts` holds what the interface shows.
- **Halls and acts.** Every hall is its own world, and only the one being visited is drawn. A hall is split into acts, which are different places separated by cuts (`config/acts.ts`). A tunnel of light covers each cut (`lib/passage.ts`, `Passage.tsx`).
- **People.** `Visitor.tsx` dresses the male character: five outfits, three stances (`idle`, `look`, `turn`), cloth shaded over the suit. `Booster.tsx` is the Falcon 9 first stage with hinged legs; `LandingZone.tsx` flies it.
- **Webb.** `webb.glb` is NASA's model with the primary mirror rebuilt as eighteen curved segments (`node scripts/import-models.mjs <folder> webb`; the original in `assets/` is untouched and is the fallback). `Webb.tsx` gives it gold that reflects a generated sky and creased foil.
- **Camera.** Shots are data in `chapters.ts` (`actShots` where one beat crosses several places, as in Space); `cameraPath.ts` joins the shots of one act with a monotone cubic path. The picture is a wide-screen stage (`--bar-top`, `--bar-bottom` in `index.css`); controls and subtitles live in the bars.
- **Sky and light.** `config/skies.ts` describes each act: sky, sun, haze, stars, key and rim light. `lib/air.ts` shares that one atmosphere between the sky, the fog of every material, the water and the particles, so a new object sits in the scene's light without extra work.
- **Lights.** The number of lights never changes, so no shader is recompiled on arrival.
- **Adding a hall.** Add the entry in `config/chapters.ts`, an accent in `config/world.ts`, a sky per act in `config/skies.ts`, a scene in `scenes/`, and register it in `SCENES` (`components/three/Experience.tsx`) and in `EXHIBITION_PARAGRAPH` (`config/narration.ts`).

## Narration and audio

The museum speaks French. Its words come from `CHRONOS_narration_fr.txt`, imported as is and sliced by paragraph; the original English `CHRONOS_cinematic_narration.txt` is kept untouched. The two files have the same paragraphs and lines. Edit the TXT, never the code.

Nothing sounds before the visitor presses Begin. Everything then runs through one mix, `src/lib/sound.ts`:

- **Voice.** `public/audio/voice/<segment id>.mp3`. `src/config/voiceover.json` holds each length, which paces the subtitles and the camera. A missing line is read by the browser's French voice.
- **Score.** Two stems per hall on the same chords, `past` and `future`; the turn of time is a crossfade. The music drops under the voice, with a dip where consonants live.
- **Rooms and transitions.** Wind, engines, heartbeat, water; cuts, the riser before 2046, a chime per milestone.

To change the voice, record one WAV per segment id and run `python scripts/audio/voice.py <folder>`, which trims, equalises, levels and places every take. The current takes come from Kokoro-82M (`ff_siwis`, speed 0.92), run offline. To change the music, edit `scripts/audio/score.py` and run it: every sound is synthesised there, so there is nothing to license. Both need `numpy`, `scipy` and `soundfile`.

Segment ids: `prologue-01` to `prologue-06`; `<hall>-past`, `<hall>-future`, `<hall>-impact` for `ai`, `medicine`, `space`, `energy`, `body`, `environment`; `finale-01` to `finale-10`.

## Asset management

- Originals live in `assets/` and are **never modified**. A Vite plugin serves the folder in development and copies it to `dist/assets` at build time.
- `src/config/assets.ts` is the only place that knows file paths. Paths are written as on disk; spaces are encoded by `assetUrl`.
- `src/lib/assetLoader.ts` measures, centres, scales and caches every model, reports real byte progress, and releases halls left far behind on the lighter tiers.
- The two planets have lighter copies in `public/optimized`. If one is missing, the original is loaded. If a model cannot be loaded at all, a holographic marker takes its place and the visit continues.

- `assets/models/` holds nine web-ready GLB files made by `node scripts/import-models.mjs <downloads folder>` (needs Blender 4.5): welded, reduced to a triangle budget, WebP textures, Draco. Downloads are only read.
- Four of them (`male-character`, `liquid-heart`, `falcon-9`, `honey-locust-tree`) come from CGTrader, whose licence forbids redistributing extractable files, so git ignores them. `vite.config.ts` lists the files present at build time; where one is missing the museum falls back without any request: a plain figure, a plain booster, the silver birch, or nothing.

To add a model: drop the file in `assets/`, add a registry entry, list its id in the hall's `assets`, and use `<Model id="..." />`.

## Performance

Three tiers, detected at start, changeable in the menu, stepped down automatically if the frame rate drops.

| | High | Medium | Low |
| --- | --- | --- | --- |
| Shadows | 2048 | 1024 | off |
| Bloom and light shafts | yes, MSAA | yes | off |
| Water reflections | full size | 0.55 | sky only |
| Maximum pixel ratio | 1.75 | 1.3 | 1 |

Measured on an integrated Radeon 890M at 1440 × 810, pixel ratio 1.75, high tier: 60 to 137 fps across the journey, with a few longer frames (up to 300 ms) the first time some halls appear.

## Accessibility

Full keyboard control, visible focus, subtitles on by default, live announcements for screen readers, reduced motion (system setting or menu: no camera flight), and a complete text version. The text version also opens when WebGL is unavailable.

## Deployment

`npm run build` produces a static `dist/` folder (about 40 MB, models included) with relative URLs. Upload it to any static host: GitHub Pages, Netlify, Vercel, Render or a plain web server. No rewrite rule is needed. Serve `.wasm` as `application/wasm` and enable long caching on `/static`.

## Credits

- Earth, Mars, James Webb Space Telescope: NASA 3D models. Perseverance rover: NASA/JPL-Caltech.
- DNA: LucasPresoto, CC BY 4.0, distributed by AiZity (shown with an added highlight shader). Licence files are in `assets/dna-3d-model-gltf-1k`.
- Helical wind turbine: vinish.dev, CC BY 4.0. Silver birch (fallback): mint.gg, CC0.
- Under CC BY 4.0, from Sketchfab, simplified or compressed for the web: *Bubble Ship* by T-FLEX CAD ST (Free), *Astronaut* by aqsaaptechmsg, *Medical syringe* by Alexander Troianovskyi, *Robotic prosthetic arm* by Daz (Darren.Hogan), *Violet’s prosthetic arm* by drei_icari.
- Under CGTrader’s Royalty Free License: male character by Jaburudeen, heart by stolyarovalesya, Falcon 9 by Soleg, honey locust by xfrog.
- Fonts: Geologica, Newsreader and Martian Mono (SIL Open Font License).

The neural network, fusion reactor, habitat and cities are procedural and made for this project. Future scenarios are speculative.
