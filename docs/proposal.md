# Proposal: unit 1 and lesson format

Decisions so far: Baghdadi (Muslim Baghdadi) is the standard. Words show Arabic and Arabizi together by default, with English below. A native speaker will check later, so v1 ships with "check" flags and no audio.

## Name ideas

| Name | Why |
|---|---|
| **Istikan** (recommended) | The small Iraqi tea glass. Cosy, fits the notebook look, unmistakably Iraqi, no clash with other apps. |
| Gilit | Arabic name for the Baghdadi dialect group (from *gilit*, "I said"). Accurate, short, a bit insider. |
| Shaku Maku | The classic "what's up". Fun, and everyone who hears it knows it's Iraqi. |
| Dijla | The Tigris. Calm, place-based, less obviously about language. |
| Halaw | Iraqi "hi". Short and friendly. |

## Unit 1: Greetings (3 lessons and a review, about 25 minutes)

`check` = I'm less than sure; ask a native speaker. Arabizi conventions: 2=ء, 3=ع, 5/kh=خ, 6=ط, 7=ح, 9=ص, gh/8=غ, ch=چ, g=گ. In some regions 8 means ق, so the marker accepts 8 for either.

Research changes since the first draft: *hala beek* swapped for the better-attested *hala* and *hala wallah*; *maku shi* became plain *maku*; *tidallal* corrected to *iddallal* (ادلل); *balla* dropped (no source found) in favour of *law sima7it*; added *kullish zeyn*, *shukran hwaya*, *ahlan w sahlan*; *mamnoon* confirmed, with feminine *mamnoona*. Sources are listed at the end.

### Lesson 1: Hello and goodbye

| Arabic | Arabizi | English | Note | Check |
|---|---|---|---|---|
| مَرْحَبا | marhaba | hello | Neutral, fine with anyone. | |
| هَلَو | halaw | hi | Informal, very Iraqi. Not used in Saudi. | check |
| هَلا | hala | hi | Most common informal hello in Iraq. | |
| هَلا والله | hala wallah | hi there, great to see you | Warm all-purpose reply. | |
| أهلاً وسَهلاً | ahlan w sahlan | welcome | | |
| السَّلامُ عَلَيْكُم | issalamu 3alaykum | peace be upon you | Same across the Arab world. | |
| وعَلَيْكُم السَّلام | w 3alaykum issalam | and peace be upon you (reply) | | |
| صَباح الخَيْر | sabah il-khayr | good morning | Iraqi says *il-*, MSA *al-*. | |
| صَباح النّور | sabah in-noor | good morning (reply) | | |
| مَساء الخَيْر | masa il-khayr | good evening | | |
| مَعَ السَّلامة | ma3a s-salama | goodbye | | |
| الله وِيّاك / الله وِيّاچ | allah wiyyak / allah wiyyach | God be with you (m / f), goodbye | *wiyya* ("with") is Iraqi; MSA and Saudi use *ma3*. | check |

### Lesson 2: How are you

| Arabic | Arabizi | English | Note | Check |
|---|---|---|---|---|
| شْلونَك؟ | shlonak? | how are you? (m) | Iraqi and Kuwaiti. Saudi says *keef halak* or Najdi *wesh lonak*: don't use those here. | |
| شْلونِچ؟ | shlonich? | how are you? (f) | | |
| شْلونكُم؟ | shlonkum? | how are you? (plural) | | |
| شْخبارَك؟ / شْخبارِچ؟ | shkhbarak? / shkhbarich? | what's your news? (m / f) | | check |
| شَكو ماكو؟ | shaku maku? | what's up? | Literally "what is there, what isn't there". Built on *aku* / *maku*. Strongly Iraqi. | |
| ماكو | maku | nothing much (reply to *shaku maku*) | *maku* = there isn't. MSA would be *la yujad*. | |
| زين، الحَمدِلله | zeyn, il-7amdilla | good, thank God | The most natural reply. | |
| كُلِّش زين | kullish zeyn | very good | *kullish* = very, Iraqi. | |
| آني زين | ani zeyn | I'm good | Iraqi *ani* = I (MSA *ana*). | |
| تَمام | tamam | fine, all good | | |
| وإنتَ؟ / وإنتي؟ | w inta? / w inti? | and you? (m / f) | | |

### Lesson 3: Polite words

| Arabic | Arabizi | English | Note | Check |
|---|---|---|---|---|
| إي | ee | yes | Iraqi *ee*, not MSA *na3am*. | |
| لا | la | no | | |
| شُكراً | shukran | thank you | | |
| شُكراً هوايَة | shukran hwaya | thanks a lot | *hwaya* = a lot (Gulf *wayid*). | |
| مَمْنون / مَمْنونة | mamnoon / mamnoona | thanks, I'm grateful (said by m / f) | Widely used in Iraq; Persian-influenced. | |
| اِدَّلَّل / اِدَّلَّلي | iddallal / iddallali | you're welcome (to m / f) | Literally "be pampered". The typical Iraqi reply to thanks where other dialects say *3afwan*. | check |
| عَفْواً | 3afwan | excuse me; you're welcome | | |
| لو سِمَحِت / لو سِمَحْتي | law sima7it / law sima7ti | please, excuse me (to m / f) | The everyday spoken "please". | check |
| رَجاءً | raja2an | please | Formal, more written than spoken. | |
| آسِف / آسْفة | asif / asfa | sorry (said by m / f) | | |
| ماكو مُشكِلة | maku mushkila | no problem | Uses *maku* again. | |

### Review

All 33 phrases in mixed exercises, then they enter spaced review.

## Lesson file format

All content lives in `content/<dialect>/` as JSON. Phrases sit in one bank per unit, and lessons refer to them by id. That way the phrasebook, spaced review and every exercise share a single record, and a native speaker corrects each phrase in one place.

```
content/
  iraqi-baghdadi/
    dialect.json                 name, script notes, Arabizi table
    units/
      01-greetings/
        unit.json                title, order, lesson order
        phrases.json             the phrase bank for this unit
        lessons/
          01-hello-goodbye.json
          02-how-are-you.json
          03-polite-words.json
          04-review.json
    audio/                       shlonak.m4a etc. (empty in v1)
```

### `phrases.json` (one entry)

```json
{
  "id": "shlonak",
  "ar": "شْلونَك؟",
  "arabizi": "shlonak?",
  "arabiziAlt": ["shlonek", "shloonak"],
  "en": "How are you? (to a man)",
  "literal": "how (is) your state",
  "addressee": "m",
  "speaker": null,
  "register": "neutral",
  "forms": { "f": "shlonich", "pl": "shlonkum" },
  "use": "Everyday greeting with anyone, any time of day.",
  "avoid": "",
  "dialectNote": "Iraqi and Kuwaiti. Saudi says keef halak or wesh lonak.",
  "check": false,
  "checkNote": "",
  "audio": null,
  "tags": ["greeting"]
}
```

- `addressee` (who you speak to) and `speaker` (who is speaking) are separate: *shlonich* changes with the listener, *asif/asfa* and *mamnoon/mamnoona* with the speaker.
- `register` is `informal`, `neutral` or `formal`, shown as a small label, so *raja2an* reads as formal and *hala* as casual.
- `literal` gives the word-for-word meaning (*iddallal*, "be pampered"); research and experience both say this helps fixed phrases stick.
- `checkNote` says what exactly is in doubt, so the native speaker knows what to look at.

- `arabiziAlt` only lists real spelling differences. Number and letter swaps (3/ع, 7/ح, 5/kh/خ, 8/gh/غ, 9/ص, 6/ط, 2/ء, ee/i, oo/u, doubled letters, hyphens, final ?) are handled by one normaliser in the code, so files stay short.
- Arabic answers are compared with harakat and tatweel removed, and with ا/أ/إ/آ and ة/ه and ى/ي treated as the same.
- `audio: null` hides every listening exercise for that phrase.
- `check: true` shows a small "check with a native speaker" label wherever the phrase appears.

### Lesson file

```json
{
  "id": "02-how-are-you",
  "title": "How are you",
  "minutes": 7,
  "teaches": ["shlonak", "shlonich", "shlonkum", "shaku-maku", "maku-shi", "ani-zeyn", "il-hamdu-lillah", "tamam", "w-inta"],
  "steps": [
    { "type": "teach", "phrase": "shlonak" },
    { "type": "teach", "phrase": "shlonich" },
    { "type": "choose", "phrase": "shlonich", "show": "ar", "why": "-ich (چ) means you're talking to a woman." },
    { "type": "match", "phrases": ["shlonak", "shlonich", "shlonkum", "tamam"] },
    { "type": "build", "phrase": "ani-zeyn", "extra": ["ana", "inta"], "why": "Iraqi says ani, not MSA ana." },
    { "type": "type", "phrase": "shaku-maku", "from": "en", "answerIn": "arabizi" },
    { "type": "listen", "phrase": "shaku-maku" }
  ]
}
```

- Step types: `teach`, `choose` (pick the meaning), `match` (pairs), `build` (tap tiles), `type` (answer in Arabizi or Arabic), `listen` (skipped until the phrase has audio).
- Wrong-answer choices for `choose` are picked from the same unit unless the step lists `options`.
- `why` is the one-line note shown after a wrong answer; without it the phrase's `dialectNote` is shown.
- The content check rejects: unknown phrase ids, missing `ar`/`arabizi`/`en`, Arabic fields with no Arabic letters, duplicate ids, unknown step types, and lessons over 10 minutes by estimate.

## Teaching approach (from the research)

- **Whole phrases first, patterns after.** Beginners learn greetings as fixed chunks. Once three examples have been seen (*shlonak / shlonich / shlonkum*), a short `pattern` step points out the rule (-ak to a man, -ich to a woman, -kum to a group). New step type: `{ "type": "pattern", "text": "...", "phrases": [...] }`.
- **Recognise, then produce.** Each lesson goes teach, then choose and match (recognition), then build and type (production). Producing from memory is the hardest step and the one that makes things stick, so every lesson ends with it.
- **A short dialogue per lesson.** Four to six lines using only the lesson's phrases, so you see when each one is said. New step type: `dialogue`, lines given as phrase ids with a speaker.
- **Arabizi as scaffolding that fades.** Sources disagree on transliteration: some say avoid it, others say use it early and phase it out. Since you read script but need harakat, both show by default, and an optional setting hides Arabizi for any phrase you've got right three times in review.
- **Spacing.** Duolingo's published model (half-life regression) is a learned version of Leitner boxes. Leitner is enough for one learner with no data yet, and the review history is stored per answer so a smarter model can replace it later without losing progress.

## Spaced review

Leitner-style boxes keyed by phrase id: a right answer moves the phrase up a box (due again in 1, 2, 4, 8, 16, 32 days), a wrong one sends it back to box 1. The daily review draws everything that's due across all started units. Simple to reason about and easy to swap for FSRS later if it feels wrong.

## Tech: what I'd keep and change

Keep: Astro static site, Cloudflare Worker with static assets, private GitHub repo, content check and style check in the build.

Change or add:
- Lesson screens in plain TypeScript inside Astro, with no React. The app is a handful of interactive screens; this keeps it small and fast offline.
- A small hand-written service worker for offline use instead of a PWA plugin. It's about 40 lines, and there's less to break.
- A "review export" page that turns every `check: true` phrase into a printable list. That gives you something to hand your native speaker later.

## Sources

Phrase checks (blogs and forums, not dictionaries, which is why the check flags stay):
- [Hachi: Shlonak, Iraqi greetings](https://www.tryhachi.com/blog/shlonak-iraqi-arabic-greetings)
- [Yallah Speak: Iraqi Arabic guide](https://www.yallahspeak.com/post/iraqi-arabic-dialect-guide)
- [Parallel Arabic: Iraqi phrases](https://www.parallel-arabic.com/iraqi/phrases)
- [r/Iraq thread on ادلل as "you're welcome"](https://redlib.shreven.org/r/Iraq/comments/1eytzpp/iraqi_arabic_dialect)
- [Resala Academy: mamnoon in Iraq](https://resala-academy.com/how-to-say-thank-you-in-arabic/)
- [Wikipedia: Arabic chat alphabet](https://en.wikipedia.org/wiki/Arabic_chat_alphabet)

Teaching:
- [Settles and Meeder 2016, half-life regression (Duolingo)](https://research.duolingo.com/papers/settles.acl16.pdf)
- [Georgetown: avoid transliteration](https://arabic.georgetown.edu/afl/)
- [Alsinatuna journal: transliteration as fading scaffold](https://e-journal.uingusdur.ac.id/alsinatuna/article/download/16213/4048/37854)

## Unit 2: About you (sources and decisions, 3 Dec 2026)

Lessons: names, where you are from, speaking Arabic, work and study, review. 23 phrases, 8 marked `check`.

Decisions: *shismak/shismich* (Iraqi, Wiktionary) over *ma ismak*; *ti7chi* (حچى) for speak; *da-* for doing-it-now; *mu* for not with descriptions. *min wein inta/inti* and *w inta/inti* are one phrase each with a feminine form, because the marker ignores vowels and could not tell them apart in typed answers. Age is left for the numbers unit.

Marked for a native speaker: *ilsharaf ili* (common in Levantine; Baghdadi reply unconfirmed), *ani da-at3allam* (spelling of da- + verb), *3eedha* and its feminine, *shtishtughul/shtishtughlin* (built from attested *yishtughul*), *6alba* as the spoken feminine of student, *mubarmij* in everyday speech.

- [Wiktionary: what is your name (Iraqi شسمك / شسمچ)](https://en.wiktionary.org/wiki/what_is_your_name)
- [Iraq Business News / Lee & Grant, Lesson One: inta min wehn, aani mu 3iraqi](https://www.iraq-businessnews.com/2010/05/14/lesson-one-learning-iraqi-arabic/)
- [Iraq Business News, Vocabulary: aani, ismi, tsharrafna](https://www.iraq-businessnews.com/?p=2176)
- [Iraq Business News, Vocabulary lesson 6: yishtughul, Taliba](https://www.iraq-businessnews.com/2010/08/03/vocabulary-%e2%80%93-lesson-6/)
- [Wiktionary: Iraqi حَ يِحْچِي (he will speak)](https://www.wiktionary.com/wiki/%D8%AD)
- [Borderless Blogger: Baghdadi da- progressive, aku/maku](https://borderlessblogger.com/tag/iraqi/)
- [Alkalesi, Modern Iraqi Arabic (Georgetown): present progressive da-](https://press.georgetown.edu/Book/modern-iraqi-arabic-with-mp3-files)

## Unit 3: Family and home (sources and decisions, 6 Dec 2026)

Lessons: mum and dad, brothers and sisters, grandparents, uncles and cousins, asking after the family, where you live, review. 24 phrases, 13 marked `check`.

Decisions: *abuya/akhuya* with -ya for my (Iraqi and Hijazi pattern), *yaba/yumma* for calling parents, *bibi* for grandma, *3ammi/khali* to teach the two-sided uncle, *3ammu* as polite address to older men. Age is still left for the numbers unit. *weyn tiskun*, *ani sakin b-*, *ahli min il-3iraq* and *wallah* sit here as the home lesson. Dialogues reuse Unit 1 and 2 phrases.

Sources were thin. Wiktionary has none of the family words in an Iraqi section, only Gulf, Hijazi and Levantine forms. That's why every Iraqi-specific word is marked for a native speaker. Confirmed: wēn (where) as Iraqi and Gulf.

- [Wiktionary: وين, Iraqi wēn](https://en.wiktionary.org/wiki/%D9%88%D9%8A%D9%86)
- [Wiktionary: أخ, Hijazi akhūya, plurals ikhwa/ikhwān](https://en.wiktionary.org/wiki/%D8%A3%D8%AE)
- [Wiktionary: عم, informal address to an older person](https://en.wiktionary.org/wiki/%D8%B9%D9%85)
- [Wiktionary: بيبي, Gulf baby (hence the check on bibi)](https://en.wiktionary.org/wiki/%D8%A8%D9%8A%D8%A8%D9%8A)

## Iraqi units 4 to 6 (sources and decisions, 27 Dec 2026)

Units: Food and tea (21 phrases), Getting around (19), Feelings and warm words (20). 60 phrases, 18 lessons, 14 marked `check`. Written with an AI tool and not yet seen by a native speaker. Unflagged means the word, or each part of the phrase, was found in one of the sources below; it does not mean confirmed. Feminine forms follow the regular pattern and were mostly not found in a source.

Decisions: *timman* for rice (Alkalesi also lists *ruzz*); *hassa* for now (Alkalesi writes *hissa*, taken as an accepted spelling); *gubal* for straight (*3adil* in the note); *il-findiq* (Alkalesi) over *il-funduq*; *b-* and *l-* joined to the noun as in earlier units.

Marked for a native speaker: *chay bidun shakar*, *dijaj*, *shinu 3idkum*, *shiba3it*, *bil-3afya*, *daywir yimna/yisra* (US military phrasebook only), *qareeb*, *bi3eed min hna*, *shgadd yakhudh*, *nuss sa3a*, *salamtak/salamtich*, *khosh fikra*, *allah ybarik beek*.

- [Alkalesi, The Essential Language Guide for Contemporary Iraq (Baghdadi)](https://archive.org/stream/IraqiPhrasebook/Iraqi%20Phrasebook_djvu.txt): juu9aan, 9atshaan, ta9baan, za9laan, mashghuul, mabruuk, chaay, mayy, suug, findiq, mataar, mustashfa, yimna, yisra, qariib, bi9iid, oogaf
- [Iraqi Dialect Familiarization Book](https://pdfcoffee.com/iraqi-dialect-familiarization-bookpdf-pdf-free.html): rooH gubal, daiwer yimna, daiwer yisra, hna, hnak, shbeek, ma yKhalif
- [Iraqi phrasebook, Qvyshift](https://www.qvyshift.com/phrasebook/iraqi-arabic/): areed, ma areed, simach, laHam, shakar, timmen, inreed inrooH lil
- [Hachi: hospitality phrases](https://www.tryhachi.com/blog/iraqi-hospitality-ala-rasi-phrases) and [emotions](https://www.tryhachi.com/blog/iraqi-arabic-emotions-farhan-zalan): 3ala rasi, min 3yooni, hala beek, tfaddal, 3ashat eedak, farhan, mareedh
- [Easy Arabic Now: Iraqi food phrases](https://easyarabicnow.com/iraqi-food-arabic-10-phrases-to-use-at-the-table/): kullish tayyib, il-7isab, شبعت
- [Shat Arabi: Iraqi words](https://shatarabi.com/blog/iraqi-words/): hassa, khosh walad, dhayij/dhayja, shbeek
- [Parallel Arabic: Iraqi phrases](https://www.parallel-arabic.com/iraqi/phrases): beesh, mashghool, mabrook

## Saudi units 7 to 10 (decisions, 9 Dec 2026)

Units: Time and days (22 phrases), Getting around (16), Shopping (17), Feelings and everyday words (17). 71 phrases, 17 lessons, 24 marked `check`. Written without a native speaker, from general knowledge of Najdi and Gulf speech, not researched against sources this time, so anything less than sure is flagged and goes to the native speaker through `/verify/saudi-najdi/`.

Decisions: days are taught as *yom il-...* (يوم الجمعة) because bare *il-ithnain*, *il-khamees* and *il-arbi3aa* look the same as the numbers 2, 5 and 4 to the marker; the bare forms are accepted as `arabiziAlt`. Najdi q is written ق and spelled g in Arabizi (*azrag*, *magaas*, *wagt*, *dagaayig*, *sidg*), as with *gahwa*. *marra* for "very", *il-heen* for now, *bish-shabaka* for paying by card, *khalaas*, *zain* and *yalla* kept as everyday Saudi. Feelings are said by a man with a feminine form, like *jaw3aan*.

Marked for a native speaker: yesterday (*il-baarih* or *ams*), *weesh il-yoom*, Tuesday and Wednesday forms, *il-usbuu3 ij-jaay*, *thalaath* for o'clock, *mita*, feminine -ich/-ik in *ashoofich*, *yameenich*, *3indich*, *feech*, *salaamtich*, *waddni/waddeeni*, *waggif hina*, *kam yaakhith wagt*, *dagaayig*, *il-fundug*, *atfarraj bas*, *ma 3ajabni*, *magaas*, *azrag*, *nazzil shwayy*, *bish-shabaka*, *sidg*.


## Saudi native speaker check, page 1 (27 Dec 2026)

Seven phrases checked. Riyadh says the feminine you as -ik (shlonik, yisalmik); -ich is Gulf, for example Kuwait. Applied to every Saudi feminine form, including phrases not on that page. yhayyeek is the same for a man or a woman. ahlain, ish-sharaf li, ana min britaanya and 3eed confirmed.
