# Spell Forge: from the atelier to the arena

Spell Forge is an unofficial study of Kamome Shirahama's *Witch Hat Atelier*.
The [anime introduction](https://tongari-anime.com/) frames magic as a craft
Coco can learn by drawing. The game's combat, ink prices, damage and quality
grades are game rules. The independent wiki is a fan reference, not a
production model sheet. A vector match means a match to this project's trace.

## Reading a seal

- [Sigils](https://witchhatatelier.telepedia.net/wiki/Sigils_Explained) determine
  what magic acts on. Fire, Water, Earth and Wind are the primary set. A
  central sigil is common, not a universal requirement. These eight exercises
  use one each; its size relative to the ring matters in the story.
- [Signs](https://witchhatatelier.telepedia.net/wiki/Signs_Explained) shape
  behavior. Inversion is not a generic 180-degree operation. In the Workshop,
  inversion is a note, not an automatic transformation. Recipe layouts set
  each sign's facing explicitly relative to its position and source artwork.
- [Magic](https://witchhatatelier.telepedia.net/wiki/Magic): markings inside or
  connected to a boundary contribute. A gap can hold activation until the
  ring is closed. The Workshop estimates contact from visible stroke geometry.
  A circle alone is not evidence of any of the eight named spells.
- [Episode 2](https://witchhatatelier.telepedia.net/wiki/Episode_2) is the
  starting lesson: Agott diagnoses the unequal sign in Coco's water spell.
  The balance slider illustrates the direction, not a calibrated physics model.
  [Episode 3](https://witchhatatelier.telepedia.net/wiki/Episode_3) gives an
  example of a seal split between shoes. [Episode 6](https://witchhatatelier.telepedia.net/wiki/Episode_6)
  shows Agott practicing a light spell. Manga examples are labeled separately.

## Recipe audit

The scraped catalogs (`src/data/signs.json`, `sigils.json`) record
associations, not exact placements. Click through for the spell-specific
evidence. The exercise layouts are original reconstructions using the
existing Potrace vectors, not facsimiles of manga panels or anime frames.

| Study and source | Evidence used | Game interpretation |
| --- | --- | --- |
| [Flame Shot](https://witchhatatelier.telepedia.net/wiki/Flame_Shot_Seal) | Fire low, an extended Column, flanking groups of Region signs | Flanking dashes stand in for the groups. Fast aimed bolt. |
| [Watershot](https://witchhatatelier.telepedia.net/wiki/Watershot_Seal) | A balanced set of Columns over Water produces a vertical stream. | Four copies, with player aim and knockback in the duel. |
| [Rising Platform](https://witchhatatelier.telepedia.net/wiki/Rising_Platform_of_Water) | Outward Columns and horizontal Levitation lift the inscribed object. | A temporary surface the player can stand on. |
| [Wind Wall](https://witchhatatelier.telepedia.net/wiki/Wall_of_Wind) | Inverted Columns in front, Convergence behind. The extra arc is uncertain. | Omit the arc. A straight barrier instead of circular containment. |
| [Sand Cage](https://witchhatatelier.telepedia.net/wiki/Sand_Cage) | **Disputed:** the index labels Crush inverted. The spell entry describes Crushing and a second pair of inverted Columns. | Follow the latter. Omit unidentified marks. A slow and brief bind. |
| [Sylph Shoes](https://witchhatatelier.telepedia.net/wiki/Sylph_Shoes_Seal) | Wind Underfoot, alternating Levitation and Convergence, a ring across two soles. | Show both halves joined; speed and jump boost instead of flight. |
| [Light Beam](https://witchhatatelier.telepedia.net/wiki/Light_Beacon) | Light Beacon uses Columns surrounding Light. | An aimed damaging beam rather than illumination. |
| [Pyreball](https://witchhatatelier.telepedia.net/wiki/Pyreball_Seal) | Levitation suspends flame, used for heat. | A projectile with impact damage. |

## From library to ink

- All 60 records retain their original catalog identity. Two are text only.
  The Region image is an instructional plate, so it stays in the Library but
  is not a practice or recognition candidate. Both Repetition records point
  to identical artwork; a shape alone cannot determine which role is meant.
- `src/lib/sealLayout.ts` frames the visible ink of each demo mark.
  Lessons, formulas and grimoire previews use the traced SVGs from
  `public/vectors`. If a trace is replaced, remeasure the center and
  longer ink dimension on a 480-unit square. The standalone reference keeps
  its original facing. The seal rotates and repeats copies after placement.
- Lessons compare coverage of the guide and precision of the player's ink
  independently, without enforcing stroke order. The hidden-guide option
  tests recall. Binding still requires a single ring and the usual ink, and
  the ring alone determines combat strength. Direct Arena preparation
  remains a shorter, ring-only exercise.

## Power and saved pages

Preparation and combat use the same quality (0 to 1, rounded to three decimals)
and multiplier (`0.65 + 0.65 * quality`, rounded to three decimals). Expected
power is base power times that multiplier, rounded to two decimals. Damaging
spells use it before explosion falloff or trap timing. Utility spells retain a
power rating but deal zero damage.

The v1 save key and array format are unchanged. Loading keeps each valid page's
ID, spell ID, quality, timestamp and remaining uses, including zero. It skips
invalid or duplicate pages and rebuilds all other fields from current definitions.
The next save writes the repaired pages. If browser storage fails, the tab keeps
an in-memory snapshot; unsaved changes do not survive a reload.
