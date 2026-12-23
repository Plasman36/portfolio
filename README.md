# Joshua Cai: factory line portfolio

A 3D-first portfolio. The camera rides a conveyor through a robotics factory, and each station builds one section of the resume: the name gets welded at intake, the toolkit loads into a tool wall, the gunner drone is assembled and tested, the robotic hand comes together out of particles, two bots train against each other, and a crate ships out at the dock.

Everything on screen is generated in code. There are no downloaded models, textures, photos or sound files: geometry is built procedurally with three.js, and every sound is synthesized with the Web Audio API.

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

The build lands in `dist/` as plain static files with relative paths, so it can be hosted from any static host or sub-folder.

## Deploy

The site is published with GitHub Pages. Every push to `main` runs `.github/workflows/pages.yml`, which builds the site and publishes `dist/`. Nothing else needs to be uploaded by hand.

## Change the words

All copy lives in `src/content.js`: the text for every station, how long each station scrolls for (`len`), and when each block of text shows (`at`).

`SITE.phone` is empty, so the contact block shows only the email address. Fill it in to show a phone number too.

## How it is put together

| Path | What it holds |
| --- | --- |
| `index.html` | The page shell: start screen, top bar, the canvas |
| `src/main.js` | Boot sequence, render loop, quality scaling |
| `src/content.js` | Every word on the site, plus pacing |
| `src/core/` | Renderer and post-processing, scroll, camera rig, audio engine |
| `src/world/` | The hall, the conveyor, lights, particles, materials, the robot arm |
| `src/world/stations/` | One file per station |
| `src/ui/` | The text overlay and its styles |

Each station is a pure function of its scroll position, so scrolling backwards runs the factory in reverse.

The camera path is a list of shots per station (`shots()` in each station file). A shot with `dwell` holds its framing while the matching text is on screen, then moves on. `w` is how many metres must fit across the frame, `wp` is the same for phones, and `cx` is where the subject sits across the line so tall screens can centre on it.

## Fallbacks

- **Reduced motion.** The system setting is respected: the camera moves in calm steps with no shake, parallax or lens effects. A visitor can opt in or out with the link on the start screen and in the top bar.
- **Plain view.** `?plain=1` (also linked in the top bar, and used automatically if WebGL 2 is missing) shows the whole resume as ordinary text.
- **Phones.** The layout stacks the text under the scene and reframes every shot for a tall screen.
- **Slow machines.** Quality is picked from the GPU at start, and resolution steps down if the frame rate drops.

## URL switches

Handy when testing or linking to a section.

| Switch | Effect |
| --- | --- |
| `?p=4.3` | Skip the intro and land at a spot on the line. The whole number is the station (0 to 6), the fraction is progress through it |
| `?q=high`, `?q=mid`, `?q=low` | Pin the quality tier |
| `?dpr=1` | Pin the pixel ratio |
| `?motion=full`, `?motion=reduce` | Override the system motion setting |
| `?plain=1` | Text-only version |

## Design notes

Graphite neutrals with one accent (safety orange), sharp corners throughout, a single dark theme because the scene is a night shift. Type is Archivo (expanded) for display, Geist for body and Geist Mono for labels, all self-hosted. Icons are Phosphor.

The Duck Game project is shown as an abstract arena with two box-shaped bots and a neural lattice. It does not reproduce any of the original game's characters or art.
