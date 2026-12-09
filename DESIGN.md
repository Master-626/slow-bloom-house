# Design notes

Slow Bloom House / 慢生花房 is a small, static, AI-assisted gift-making application.
Its core interaction is deliberate: write something real, choose an arrangement,
and let its recipient watch that message take a visible shape over eighteen days.

## Product choices

The default path needs no account, API key, or text generation service. A curated,
localized flower lexicon matches the occasion and message, conservatively applies
cultural cautions, and produces an editable short note. Optional AI can refine the
selection and note after the sender reviews the outbound content. Both paths end
with the same validated gift format and the same recipient experience.

Flower meanings are cultural associations, not universal promises. Mixed culture
selection applies cautions from all supported traditions. Memorial contexts allow
appropriate flowers that the everyday gift flow deliberately avoids. The app
describes meanings gently and does not claim that an entire culture shares one
interpretation. The source catalog and entry-level references invite correction.

## Visual language

The palette is warm paper, muted botanical greens, earthenware, and lamplight.
Serif headings and restrained sans-serif controls sit alongside system CJK font
stacks. No remote font request is needed to make the first screen work. Decorative
marks are drawn in code; emoji are not the primary artwork.

The plant lives on a circular conservatory shelf with a fine arched frame behind
it. Each arrangement has irregular stem heights and opposing leaves, giving the
silhouette room to breathe. Flower geometry comes from original parametric
surfaces: folded petals, lathed bell profiles, curved stems, and layered rose
rings. A gently fluted ceramic pot anchors the composition. These are intentionally
stylized flowers, not botanical scans or downloaded assets.

Local time changes the light. Daylight is soft; late afternoon is warmer; after
dusk a small lamp glows. A tiny butterfly supplies occasional life. Reduced motion
keeps a still, fully rendered plant. The compose, note, and meaning panels remain
separate from the plant so they do not hide it.

Scene labels use opaque paper or dark-green surfaces. The shared local-hour rule
switches both renderers and the label treatment at 19:00 and 06:00; it is also
refreshed while growth is being previewed. Label contrast exceeds 4.5:1 in both
states independently of the geometry behind it. Secondary copy and placeholders
use a deeper green. Mobile text inputs and selects use at least 16px text, and
buttons have at least 44px targets. Horizontal rotation starts only after a
primary pointer crosses a horizontal threshold; vertical scrolling and secondary
pointers remain available to the browser. A focused garden also accepts arrow keys.

## State and privacy

The sender edits the letter in memory. The optional provider key also stays in
memory unless the sender explicitly checks the default-off remember control and
confirms a request. Only that choice persists provider settings in the browser
origin's `localStorage`. Forgetting deletes an existing entry without writing a
replacement; ordinary offline use creates no settings. The password input receives
its live property only when AI is enabled and never serializes the key into an
HTML attribute. An early CSP meta policy limits executable resources to this
origin. Neither control isolates keys from privileged extensions or other trusted
code running on the same origin. A gift's URL
fragment contains the selected flower IDs, short note, names, locale, culture,
occasion, pot, seed, and sent timestamp. The original composition and provider key
are not gift fields.

The fragment is compressed, not encrypted. Anyone with the complete link can read
the note and forward it. Fragment contents are not sent in a normal HTTP request
to the static host; recipients still make the ordinary asset requests needed to
load the application. The host can therefore see access metadata, but this app
does not send it the note or build a public feed. A static link cannot be revoked
or secretly updated after it is sent.

When the sender explicitly chooses AI generation, the displayed content goes
directly from the browser to the selected provider. That provider necessarily
receives the message and handles it under its own terms. A custom compatible URL
is an endpoint the user chooses and trusts. There is no project proxy, analytics
service, database, public wall, or application-owned message server.

Every AI regeneration has a fresh modal preview and unchecked consent. Pending
requests expose cancellation without destroying the existing gift. Credentials,
upstream errors, and original letters are never interpolated into error messages.
The review screen shows validated personal reasons, but reasons are not gift
fields: recipients see the approved note and local flower meanings.

Every inbound link is validated against version, field, size, flower, locale, and
caution constraints before it becomes an arrangement. Untrusted note and name
strings are rendered as text. Invalid links produce a recoverable error rather
than provider calls. AI output is treated as untrusted data and receives the same
local flower and caution checks.

All human text limits count Unicode code points. New Western/mixed selections
exclude lavender's historical mistrust association. A narrow decoder exception
keeps previously issued version-1 encouragement links containing lavender readable;
new matching, AI output, and link creation use the stricter current rule.

Dialog backdrop handlers belong to the rendered view, survive internal clicks,
and return focus to their trigger on close. Status messages clear before another
announcement, including an identical one, and disappear after five seconds. View
cleanup removes their pending timers.

## Time model

Real age is `(Date.now() - sentAt) / 86_400_000`, clamped to 0–18 days. It is elapsed
time rather than a count of local midnights, so travel and daylight-saving changes
do not create abrupt stage changes. The sprout is visible immediately; leaves
grow over the first few days; buds appear around day 7; day 18 reaches full bloom
and stays there. A recipient's clock is the only available clock in a serverless
design, and a URL is not a tamper-proof timestamp.

The growth scrubber is an explicitly labeled preview. It changes rendered age,
not the gift's sent timestamp. Returning to actual growth restores the clock-based
view. Exports can use the previewed stage without mutating the gift.

## Modules

| Area | Responsibility |
| --- | --- |
| `src/data` | Original multilingual flower entries, source references, caution flags, and schema documentation. |
| `src/core/floriography.ts` | Deterministic offline matching, cultural filtering, meanings, and short note composition. |
| `src/core` | Validated URL data, local state helpers, and export utilities. |
| `src/flora-grow` | Deterministic geometry, bounded growth factors, time-of-day lighting, capture, and graceful 2D fallback. |
| `src/providers` | Direct provider requests, model configuration, strict response validation, safe key storage, and offline fallback. |
| `src/i18n.ts` | Complete UI dictionaries and locale detection. |
| `src/ui` and `src/main.ts` | Accessible compose, review, share, receive, and export interactions. |

## Performance and export

The 3D renderer limits pixel ratio and shadow resolution, rebuilds geometry only
when plant parameters change, pauses ambient animation in hidden tabs, and
disposes resources on replacement. A procedural 2D fallback preserves the gift
when WebGL is unavailable. Poster rendering captures the scene and lays out text
locally; timelapse export uses supported browser recording or a portable frame
sequence. No media is uploaded.

The repository contains lint, strict type checking, offline unit tests, and a
production build gate. Browser checks are an optional additional layer so a
machine without a browser can still run the core verification; CI requires a real
Chromium run against `dist/`. One base-path resolver serves Vite, preview, asset
validation, and browser acceptance. Pages supplies its configured path before
building. See `VERIFICATION.md` for the checks performed for version 2.
