# Joshua Cai: portfolio islands

A 3D portfolio made of nine floating islands, seen from above at a fixed angle. Scrolling flies from one to the next, and each island rises from below the screen in chunks as you reach it. Every island has its own theme and its own small creature, which joins the group following the mouse. The creatures stay on solid ground: they get as close to the mouse as the island allows, and cross to the next island over the stepping stones. On the last island they all sit down around a campfire instead. Text lies flat on the ground, and the creatures walk around it.

| Island | Theme | Creature |
| --- | --- | --- |
| Home | Tropical beach, with the photo carousel | Crab |
| DISC Alloys | Volcanic forge | Ember |
| Bionic Hand | Circuit board | Hopping hand |
| Duck Game AI | Castle and sparring ring | Duck |
| Ascension Robotics | Moon base with the gunner drone | Mini drone |
| Experience | Cherry blossom valley, twice as long as the others and scrolled through | Frog |
| Projects | Harbour with a round canal, where every project has its own raft | Turtle |
| Skills | Farm, where crop rows are the skill bars | Bee |
| Contact | Snowy post office with a campfire | Penguin |

Every model is built in code, block by block, and every sound is synthesized with the Web Audio API. The only pictures are the carousel photos and the island bar icons.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173.

For a production build:

```
npm run build
npm run preview
```

The build lands in `dist/` as plain static files with relative paths, so any static host or sub-folder works.

## Deploy

Every push to `main` runs `.github/workflows/pages.yml`, which builds the site and publishes it with GitHub Pages.

## Change the content

All text lives in `src/content.js`.

- **Skill levels:** `SKILLS[].items[].level`, from 0 to 10. The current numbers are starting guesses.
- **Carousel photos:** put pictures in `public/gallery/` and set `src` in `GALLERY`, for example `'./gallery/drone.jpg'`. The five there now are pictures of the models on the site. Pictures are cropped to 4:3.
- **Projects:** each entry in `parts` of the `projects` island is a raft in the harbour. Add an entry and the rafts make room for it. `scene` picks the model on the raft, one of those in `src/islands/scenes.js`; without it the raft carries a crate. `link` adds a button.
- **Resume:** "View resume" opens a page built from the same text. To use a PDF instead, put it in `public/` and set `SITE.resumeFile`, for example `'./resume.pdf'`.

## How it is put together

| Path | What it holds |
| --- | --- |
| `index.html`, `src/main.js` | Page shell, loading, layout, render loop |
| `resume.html`, `src/resume.js` | The text version, also used when WebGL is not available |
| `src/content.js` | Every word on the site |
| `src/islands/` | One file per island: ground shape, props, what reacts to the mouse |
| `src/voxel/` | Turns blocks into meshes, plus the block lettering and shared props |
| `src/world/` | Island terrain and fly-in, creatures, carousel, particles |
| `src/core/` | Renderer, shaders and camera, scroll, pointer, audio |
| `src/ui/` | Text panels, island bar, resume and their styles |
| `tools/font.mjs` | Makes Blocks, the site's own pixel font, from the same letters as the 3D titles. Run `node tools/font.mjs` after changing one |

## How it stays fast

three.js supplies the scene graph and the maths. The drawing is done by a small WebGL 2 renderer in `src/core/` that only knows about blocks:

- An island is one draw call (`batch.js`). Moving parts read their position from a small texture, so animating them does not add calls.
- The camera never turns, so faces that point away from it are never built.
- Shadows use a simplified copy of each model with neighbouring faces merged.
- Only the island in view is built before the page appears. `src/main.js` builds the rest in short turns between frames, nearest first, so an island's `build` is a generator that calls `yield` between steps.

## Accessibility and fallbacks

- With the system reduced-motion setting on, islands appear in place instead of flying in, the view never shakes and the carousel does not turn by itself. Small movements such as water and propellers keep going. A button at the top right switches between the two modes.
- Island bar, tabs, carousel, resume and links all work from the keyboard.
- Phones get their own arrangement of every island, with the text underneath.
- Resolution steps down by itself when a device is slow.

## Address switches for testing

| Switch | Effect |
| --- | --- |
| `#skills` | Start at an island, by its `id` in `src/content.js` |
| `?p=4` | Start at an island by number, counting from 0 |
| `?q=high`, `?q=mid` | Pin the quality level |
| `?dpr=1` | Pin the pixel ratio |
| `?motion=full`, `?motion=reduce` | Override the system motion setting |
