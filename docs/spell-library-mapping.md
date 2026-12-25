# Ink Grimoire Arena Spell Mapping

The battle layer keeps canon-derived research separate from public-facing game
names. `name` is the working library name, `publicName` is the replaceable
original alias, and `libraryComponents` is the mechanical recipe used by the UI.

Source metadata:

- `src/data/signs.json`, scraped from Telepedia's **Signs Explained**
- `src/data/sigils.json`, scraped from Telepedia's **Sigils Explained**
- `public/vectors/signs` and `public/vectors/sigils`, local traced references

| Working spell | Public alias | Library recipe | Formation logic |
| --- | --- | --- | --- |
| Flame Shot Seal | Cinder Lance | Fire + Column + Region | Fire supplies flame, Column projects it, and Region stabilizes the launch boundary. |
| Watershot Seal | Tideburst | Water + Column | Water supplies the pulse and Column projects it as a directed shot. |
| Rising Platform of Water | Springstep Dais | Water + Column + Levitation | Water forms the platform, Column establishes upward direction, and Levitation suspends it. |
| Wind Wall | Gale Ward | Wind + Column + Convergence | Wind moves air, Column raises the barrier, and Convergence holds the flow together. |
| Sand Cage | Dune Bind | Earth + Column + Crush (inverted) | Earth gathers sand, Column raises it, and inverted Crush temporarily reforms it into a cage. |
| Sylph Shoes Seal | Zephyr Treads | Wind Underfoot + Levitation + Convergence | Wind Underfoot supports the caster, Levitation lightens movement, and Convergence anchors the current. |
| Light Beam | Dawnline | Light + Column | Light supplies the medium and Column focuses it into a beam. |
| Pyreball Seal | Ember Comet | Fire + Levitation | Fire creates the burning mass and Levitation suspends it for launch. |

## Confidence Notes

- `src/data/demoSpells.test.ts` checks each recipe against both libraries'
  `spellsUsing` lists using the working name, not the alias. Only Crush lists
  `Sand Cage (Inverted)`; Earth and Column list `Sand Cage`.
- The test also checks the shipped SVGs. Region uses `Region_Sign_Demo.svg`
  instead of the suggested `Region.svg` in the sign library.
- The game assembles the source components inside an original ring layout. This
  preserves research traceability without coupling combat code to one final art
  treatment or public naming scheme.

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
