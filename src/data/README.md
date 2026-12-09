# Floriography data

This reusable dataset contains **36 flowers**, four interface languages, and separate Chinese, Japanese, and Western interpretation records. The JSON, original descriptions, and translations are released under the repository’s **MIT license**. This project is AI-assisted.

Flower language changes between families, regions, periods, colors, and occasions. The records are suggestions for this small digital garden, not a universal cultural dictionary. Some entries draw from documented traditions; others use contemporary shared gift conventions. **Contemporary conventions are explicitly marked and must not be presented as ancient Chinese poetry, historic Japanese practice, or Victorian scholarship.** The app does not claim that a digital mix of plants could share a real pot or bloom within eighteen days.

## Files and schema

`floriography.json` is an array; `sources.json` is the provenance registry. The executable TypeScript contract is `src/types.ts` (`Flower`). Each entry has these fields:

| Field | Meaning |
| --- | --- |
| `id` | Stable lowercase slug, encoded in shared gifts. Never rename or remove without a migration. |
| `scientific` | Representative species or horticultural hybrid group; cultivar-level identification is not implied. |
| `names` | Common names for `en`, `zh-Hans`, `zh-Hant`, and `ja`; explicit colors when relevant. |
| `meanings` | `chinese`, `japanese`, and `western`, each with localized `text`, `sourceIds`, and `basis`. |
| `basis` | `documented-association` or `contemporary-editorial`; provenance detail, not a confidence score. |
| `tags` | Original multilingual matching vocabulary; matching is local and case-insensitive. |
| `occasions` | Intended uses: gratitude, thinking, apology, anniversary, celebration, encouragement, memorial. |
| `cautions` | Culture-specific precaution rules: `cultures`, `avoidUnless`, localized `reason`, `sourceIds`. |
| `color` | The original renderer’s muted sRGB petal color as `#rrggbb`. |
| `form` | Procedural family: rose, daisy, cup, bell, star, or spike. |

`sourceIds` identify records in `sources.json`. A source record distinguishes historical primary text, museum interpretation, contemporary public cultural guides, and the project’s editorial register. `null` URLs identify editorial notes, never an invented external citation. All prose is newly written. External pages are reference material and their images, layouts, and text are not redistributed.

## Cautions

The matcher excludes a flower when **any** applicable caution does not allow the selected occasion. Mixed culture mode applies the union of every culture’s cautions. An empty `avoidUnless` array means the entry is never automatically selected for those cultures. An explicit `mixed` caution applies everywhere, including the mixed setting.

White chrysanthemums and white lilies are memorial-only in the app. Certain other white flowers are conservatively limited for Chinese gifts; this is an editorial preference, not a statement that every white flower is unsuitable in every Chinese household. Japanese camellia restrictions account for the whole blossom falling. Lavender’s historical Western interpretation differs from its modern soothing association, so new Western and mixed arrangements exclude it for every occasion. These preferences affect AI candidates as well as offline choices. Recipient links are checked against the same rules, with one narrow compatibility exception: an existing version-1 Western or mixed encouragement link containing lavender still opens. That exception applies only when decoding an old link; new links and new selections use the current rules.

The count is three or five species, never a default four. Mixed annotations identify each cultural reading separately. This avoids implying that an interpretation has one meaning everywhere. The three settings are necessarily broad and cannot represent every local tradition.

## Reuse

```ts
import { flowers, matchFlowers, isFlowerAllowed, meaningFor } from '../core/floriography';

const result = matchFlowers({
  message: 'Thank you for always making time for me.',
  recipient: '', sender: '', culture: 'mixed',
  occasion: 'gratitude', locale: 'en',
}, 42);

console.log(result.flowers, result.note);
console.log(isFlowerAllowed(flowers[0], 'japanese', 'anniversary'));
console.log(meaningFor(flowers[0], 'chinese', 'zh-Hans'));
```

The matcher gives weight to the occasion, unique multilingual emotion tags, and explicitly named flowers. Duplicate tags are rejected by the dataset tests so they cannot accidentally double a keyword’s weight. A shared seeded generator varies ties. It never sends data anywhere. The short note includes an occasion-specific line and a bounded excerpt of the sender’s actual message; it does not claim to summarize a letter using AI. Limits count Unicode code points throughout the matcher, including supplementary-plane characters. Long messages are visibly shortened with an ellipsis. The sender can edit the note before sharing.

## Contribute

1. Add or improve a narrowly specified flower/color entry with all four name and meaning translations.
2. Cite a public-domain primary text, museum, official cultural institution, or clearly marked contemporary convention. Prefer a source that supports the exact flower, color, culture, and interpretation. Do not copy copyrighted descriptions.
3. Record conflicting or mourning associations as caution rules, and explain the intended scope.
4. Add multilingual tags and relevant occasions; avoid unsupported medical promises or an assertion that all members of a culture share a belief.
5. Run `npm test -- tests/floriography.test.ts`, `npm run lint`, and `npm run typecheck`.

Corrections are welcome, especially specific regional sources that improve the broad editorial entries.
