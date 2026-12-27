# Spell Forge

[Play Spell Forge](https://witch-hat-tool.vercel.app/) · [Watch the 49-second playthrough and browse screenshots](https://witch-hat-tool.vercel.app/demo)

An interactive study of drawing as a game mechanic. Explore a symbol, sketch it on a canvas, then prepare a limited-ink spellbook and fight a real-time duel. Built with Next.js, React, TypeScript and Canvas 2D.

![Spell Forge symbol library](docs/library.webp)

## Try it in a minute

1. **Library** (`/`): Open Fire. Save the symbol or select **Open in Workshop** to practice the mark. Press `/` to search by symbol, effect or spell.
2. **Workshop** (`/draw`): Draw over the guide. Live matches compare your strokes with the library. End practice to compose your own seals using circles and nested symbols.
3. **Preparation** (`/prepare`): Pick Flame Shot Seal, trace one complete outer ring, then bind the page. Try adding Watershot and Light Beam before entering. Only the ring is scored here. Removing a page refunds its ink.
4. **Arena** (`/arena`): Aim at the rival and click to cast. Save a movement or defense page for an incoming attack. When pages run dry, you can finish the duel with basic ink flicks.

![Drawing workshop, with an active tracing guide](docs/workshop.webp)

![Ink Grimoire Arena in play](docs/arena.webp)

| Action | Desktop | Touch |
| --- | --- | --- |
| Move / jump | A / D and W or Space | Arrow buttons |
| Change page | Q / E or select a page | Tap a page or chevron |
| Cast | Click on the stage or press F | Tap a target or Cast |
| Basic ink flick | Right click or hold G | Hold Ink |
| Pause / resume | P, Escape or pause button | Pause button |

## Engineering notes

- **One library, two ways to draw.** The workshop compares freehand strokes with local vector references. In the arena, the selected recipe sets the effect and ring coverage, closure and shape determine its power. The [recipe map](docs/spell-library-mapping.md) connects the eight spells to their component marks.
- **Tradeoffs with 100 ink.** Multiple inexpensive pages let players miss a few shots. Stronger pages cost more and usually have fewer uses. Spell casting has no cooldown.
- **Game loop.** [Combat simulation](src/components/arenaCombat.ts) and [canvas rendering](src/components/arenaArt.ts) are separate. The game freezes when the tab loses focus. Replaying a duel restores charges.
- **Local state.** Bookmarks and prepared pages live in browser storage. No account or API keys required. With storage blocked, changes are temporary.

## Run locally

Use Node.js 22.12+ and npm. Fonts and artwork are served locally.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For production, run `npm run build` followed by `npm start`.

```sh
npm run lint
npm run test:coverage
npx playwright install chromium
npm run test:e2e
```

The browser tests start a local development server on port 3100 by default. Set `BASE_URL` to test a running build instead. Coverage thresholds apply to the shared libraries and spell data. Browser checks exercise the rendered UI and canvas.

## Credits

Unofficial fan project inspired by Kamome Shirahama's *Witch Hat Atelier*. The local reference collection draws on [Signs Explained](https://witchhatatelier.telepedia.net/wiki/Signs_Explained) and [Sigils Explained](https://witchhatatelier.telepedia.net/wiki/Sigils_Explained) from the community wiki. It contains 35 signs and 25 sigils; Guidance and Calling have text entries only. Interpretations may be incomplete. The [academy illustration](docs/artwork.md) was generated for this project.
