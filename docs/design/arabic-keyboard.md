# Arabic keyboard: brief

Shown under the answer field on type-in-Arabic steps, so a learner who reads Arabic but has never set up an Arabic keyboard can still answer.

Take
- Platform tap sizes: keys at least 44 px tall (Apple HIG 44 pt, Material 48 dp). Width shares the row, which at 320 px is about 36 px with 8 keys.
- Rows of 8 in alphabetical order, read right to left (ا ب ت ث ج ح خ د first), because a learner finds letters by the alphabet, not by a QWERTY-style layout. Phone layouts (Gboard, iOS) use 11 keys a row, which falls well under 44 px.
- One row of extras, as Duolingo does for accented letters: أ إ آ ؤ ئ ة ى, plus the Iraqi letters چ and گ.
- Bottom row: a wide delete key and a wide space bar, labelled in words.
- Keys use the app's tokens: surface fill, hairline border, radius `--r-s`, 6 px gaps (`--s-1`). When pressed, a key scales to 0.95 (transform only).
- The field gets `inputmode="none"` while the app keyboard is on, so the phone keyboard doesn't cover it. A link under the keyboard switches to the phone's keyboard, and the choice is remembered in Settings.

Don't copy
- The Gboard and iOS key artwork or layouts.

Source
- Apple HIG, layout and touch targets: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Material 3, touch targets: https://m3.material.io/foundations/designing/structure
- Duolingo, special-character buttons on typing exercises (seen in the app).
