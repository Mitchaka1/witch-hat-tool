# Spell Forge

[Play Spell Forge](https://witch-hat-tool.vercel.app/) · [Watch the 49-second playthrough and browse screenshots](https://witch-hat-tool.vercel.app/demo)

[Open the Field Journal](https://witch-hat-tool.vercel.app/journal) · [Watch the drawing GIFs](https://witch-hat-tool.vercel.app/review.html)

An unofficial, playable study of drawn magic in Kamome Shirahama's *Witch Hat Atelier*. Follow Coco's water lesson, practice a traced symbol, then prepare a limited-ink spellbook for a real-time duel. Built with Next.js, React, TypeScript and Canvas 2D.

![Spell Forge symbol library](docs/library.webp)

## Try it in a minute

New to the show? The **Field Journal** (`/journal`) introduces the anime and links to [Crunchyroll](https://www.crunchyroll.com/series/GT00258001/witch-hat-atelier). Open episode notes only when you're ready, or solve one of eight missing-sigil puzzles to start a lesson. Completing its ring earns a stamp. Only binding the page spends ink.

1. **Lessons** (`/study`): Trace Water and Column, then close the ring in one stroke. Assist can place each mark or finish a ring at 60% quality. Export the finished seal for free, or bind a Watershot page for 10 ink.
2. **Library** (`/`): Open Fire. Copy its link, save it or select **Open in Workshop**. Story examples are collapsed. Press `/` to search by symbol, effect or spell.
3. **Workshop** (`/draw`): Draw over a guide or compose a custom seal. Choose **Export** for a named parchment card or transparent ink PNG. Custom art stays separate from the eight playable Arena recipes.
4. **Preparation** (`/prepare`): Add Flame Shot and Light Beam before entering. Only the ring is scored here. Removing a page refunds its ink.
5. **Arena** (`/arena`): Aim at the rival and click to cast. Save a movement or defense page for an incoming attack. When pages run dry, you can finish the duel with basic ink flicks.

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

- **One library, three ways to draw.** The Workshop ranks freehand shapes against traced vectors. Lessons check how much of a specific guide you covered and how closely you followed it. Arena preparation checks the outer ring. The [recipe map](docs/spell-library-mapping.md) connects all eight spells to their sources and identifies interpretations.
- **Tradeoffs with 100 ink.** Multiple inexpensive pages let players miss a few shots. Stronger pages cost more and usually have fewer uses. Spell casting has no cooldown.
- **Game loop.** [Combat simulation](src/components/arenaCombat.ts) and [canvas rendering](src/components/arenaArt.ts) are separate. The game freezes when the tab loses focus. Replaying a duel restores charges.
- **Local state.** Bookmarks, stamps, completed lesson steps, prepared pages and Workshop drafts use browser storage. Each practice URL has a separate draft. Large drawings or blocked storage can prevent saving. Export keeps a PNG, not editable layers. Sharing uses the device share sheet when available; the app never posts your artwork.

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

With Chromium and FFmpeg installed, run `node tests/record-gifs.mjs http://localhost:3000` against the running app. Append one or more of `journal watershot fire duel` to rerun specific clips. Review the GIFs and exported card in `test-results/gif-review/` before replacing the corresponding files in `public/review/`.

## Credits

Unofficial fan project inspired by Kamome Shirahama's *Witch Hat Atelier*. The local reference collection draws on [Signs Explained](https://witchhatatelier.telepedia.net/wiki/Signs_Explained) and [Sigils Explained](https://witchhatatelier.telepedia.net/wiki/Sigils_Explained) from the community wiki. It contains 35 signs and 25 sigils; Guidance and Calling have text entries only. Interpretations may be incomplete. The [academy illustration](docs/artwork.md) was generated for this project.
