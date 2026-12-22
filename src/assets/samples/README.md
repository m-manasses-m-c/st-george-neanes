# Instrument samples

Each folder has recorded notes, named by MIDI note number. The app corrects
their tuning, evens their level and loops the sustained ones while loading (see
`src/services/audio/Samples.ts`).

## Choir

Choir samples derived from VocalSet (Wilkins, Seetharaman, Wahl, Pardo 2018),
CC BY 4.0, https://doi.org/10.5281/zenodo.1442513 - by way of
[epic-choir](https://github.com/thepok/epic-choir) v1.0 by thepok, also licensed
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No endorsement
by the VocalSet authors is implied.

One recording every two semitones (46 to 78), from the strong "ah" notes: bass
for 46, tenors up to 66, tenors blending into altos up to 72, altos with some
sopranos up to 76 and sopranos for 78. They were trimmed, retuned, blended and
compressed for this app.

## Other instruments

Recorded notes from the FluidR3 GM soundfont by Frank Wen, licensed under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), as rendered by
[midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts).

One recording every three semitones (36 to 93).

| Folder  | Source instrument     |
| ------- | --------------------- |
| piano   | acoustic_grand_piano  |
| organ   | church_organ          |
| strings | string_ensemble_1     |
| plucked | acoustic_guitar_nylon |
| flute   | flute                 |
