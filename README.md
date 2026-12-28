# The Trust Path: Genesis to the Fall

A 3D Bible game for the browser, built with Three.js. Players walk through Genesis 1 to 3 in nine scenes laid out as a 3×3 grid:

| | 1 | 2 | 3 |
|---|---|---|---|
| **Creation** (Genesis 1) | Light & Separation | Land, Plants & Stars | Creatures & Humanity |
| **Garden of Eden** (Genesis 2) | The Garden Is Planted | The Animals & Eve | The Two Trees |
| **The Fall** (Genesis 3) | The Serpent's Question | The Choice at the Tree | Consequences & Promise |

In every scene the same question is asked in a new way: **will I trust God's word, or my own understanding?**

- **Jump to choose.** Each question has two to four floating answer platforms. Stand on the one you believe. A word that holds lifts you to the next terrace. One that does not gives way beneath you.
- **Shoot to read.** Glowing orbs drift overhead carrying a claim or a temptation. Shoot one and the Bible verse that speaks to it opens ("It is written").
- **The Trust meter** runs from *Trust self* to *Trust God*. Only your first step on each question moves it.
- **One to six players.** *Together* shares one path and one meter. *Friendly race* gives everyone their own and compares scores at the end.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start
```

Open <http://localhost:3000>. Players on the same Wi-Fi can join at `http://<your computer's IP>:3000`. Everyone who types the same room code lands in the same room.

To play alone you do not need the server at all: serve the `public` folder with any static web server.

| Address option | What it does |
|---|---|
| `?room=EDEN` | Opens the "Walk together" panel with the code filled in. Handy for a shared link. |
| `?server=https://my-server.example` | Uses a multiplayer server at another address (for when the game files are hosted somewhere else). |

To put the server online, deploy this folder to any host that runs Node (set `PORT` if the host asks for it).

## Controls

| | Phone or tablet | Computer |
|---|---|---|
| Move | Left stick | W A S D or arrow keys |
| Look | Drag the view | Mouse (click the view first) |
| Jump | Arrow button | Space |
| Shoot | Tap an orb, or the star button | Click, or F |
| Map, verses, menu | Buttons at the top | M, J, Esc |
| Chat (multiplayer) | Speech button | T or Enter |

Jumps are forgiving on purpose: if you are heading for a platform and would just miss it, the game eases your landing onto it.

## How the code is organised

```
server.js                    Express + Socket.io server: rooms, shared state, positions, chat
public/
  index.html, css/style.css  The page and every overlay (meter, cards, map, menu, summary)
  vendor/                    Three.js r170, so the game works with no internet
  js/
    main.js                  Start here: title screen, saving, keyboard shortcuts
    config.js                Every tuning number (speed, jump, sizes, camera)
    content/
      scenes.js              ★ All nine scenes: questions, answers, orbs, narration
      verses.js              Verse text (generated; do not edit by hand)
    shared/rules.js          ★ Scoring and unlocking. Runs in the browser AND on the server
    net/session.js           Solo or online behind one interface
    game/
      game.js                The frame loop; mirrors shared state onto the screen
      level.js               Where terraces, platforms and stairs go
      environments.js        ★ How each scene looks and what happens in it
      station.js             Answer platforms          bots.js    Shootable orbs
      portal.js              Doors between scenes      avatars.js Players
      props.js               Trees, animals, figures, all built from simple shapes
    engine/                  Input, physics, camera, particles, text labels, sound
    ui/hud.js                Everything drawn in HTML
tools/
  build-verses.mjs           Pulls verse text from a Bible text file into verses.js
  make-hosted.mjs            Makes a copy that loads Three.js from a CDN
  test-rules.mjs             Checks the content and the scoring (npm test)
```

The files marked ★ are the ones you will edit to add content.

### One rule keeps multiplayer simple

The world on screen only ever mirrors a small `progress` object (which answers were tried, which orbs were shot, the Trust score, the furthest scene). A player acts, the rules in `shared/rules.js` update `progress`, and the game shows whatever is new. Alone, those rules run in the browser. Online, the server runs the same file and sends the result to everyone. That is why late joiners and revisited scenes always look right.

## Adding content

### Change or add a question

Open `public/js/content/scenes.js`. Each scene has one or more `stations`; a station is one question:

```js
{
  id: "s2q1", weight: 8,                    // how far the first answer moves the Trust meter
  prompt: "…the question…",
  choices: [                                // 2 to 4; exactly one has correct: true
    { id: "a", short: "On the sign", text: "The full answer.", correct: true,
      verse: "Genesis 1:29", feedback: "Shown with the verse after the step." },
    …
  ],
  bots: [                                   // the orbs that float above this question
    { id: "s2b1", label: "DRY LAND", kind: "word", verse: "Genesis 1:9", note: "A line of reflection." },
    { id: "s2b9", label: "A TEMPTATION", kind: "whisper", verse: "Psalm 84:11",
      compare: "Genesis 2:16-17", compareLabel: "What God had said", note: "…" },
  ],
  requireBots: true,                        // optional: platforms appear only after every whisper is shot
}
```

Keep all the `weight` values adding up to 100. Then run `npm test`, which checks the weights, the ids and that every verse has text.

### Add or change a verse

Verses are written as plain references (`"Proverbs 3:5-6"`). The text is never typed by hand: `tools/build-verses.mjs` copies it from a Bible text file.

```bash
mkdir data
curl -o data/vref.txt        https://raw.githubusercontent.com/BibleNLP/ebible/main/metadata/vref.txt
curl -o data/eng-engwebu.txt https://raw.githubusercontent.com/BibleNLP/ebible/main/corpus/eng-engwebu.txt
npm run verses
```

If a book is not yet listed in the `BOOKS` table at the top of that script, add it. Long verses can be shortened in its `EXCERPTS` table; cuts are always marked with an ellipsis.

**Translation.** The game ships with the World English Bible Updated (WEBU), a modern-English translation in the public domain. To use another translation, point the script at its text file and change `TRANSLATION` at the top. Check the copyright terms of any translation you swap in.

### Add a scene

1. Add the scene to `SCENES` in `scenes.js` with its `row`, `col`, questions and orbs.
2. Add `ENV[id]` in `game/environments.js`: island colours, a starting sky, and a `build(e)` function that places trees and props. The comment at the top of that file lists the toolbox (`e.put`, `e.beat`, `e.atmos`, …). Copy the scene closest to what you want.
3. Run `npm run verses` and `npm test`.

The layout (terraces, platforms, stairs, portals) is generated from the number of questions, so there is no level to build by hand.

### Change the scoring

Edit `applyAnswer()` in `public/js/shared/rules.js`. Because the server imports the same file, both sides stay in step.

### Add a new shared action

Write an `apply…()` function in `rules.js`, add a `Room` method that calls it, add a `socket.on(…)` in `server.js` that calls the method and then `sendProgress()`, and add a matching method to `Session` in `net/session.js`.

## Notes

- **Movement and looking** use the browser's Pointer Lock API (what Three.js's `PointerLockControls` wraps) with a third-person camera, plus touch controls. Where a browser refuses pointer lock, the game falls back to hold-and-drag.
- **Sound** is synthesised in the browser, so there are no audio files. The music moves from stillness through peace and Eden to unease, the Fall, and hope.
- **Saving.** A solo journey is saved in the browser's local storage on that device.
- **Chat** is text only.
- **Three.js** is © its authors, MIT licence (see `public/vendor/three.LICENSE.txt`).
- **Scripture** quotations are from the World English Bible, which is in the public domain. "World English Bible" is a trademark of eBible.org.
# trustgod
