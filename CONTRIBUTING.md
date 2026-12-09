# Contributing

Thank you for helping Slow Bloom House / 慢生花房 remain small, useful, and
thoughtful. This project is AI-assisted, and every contribution still needs human
review. Keep public documentation and examples free of personal names, schools,
credentials, and real private letters.

## Development

Use the Node.js version described in `package.json` and install the locked
dependencies with `npm ci`. Run `npm run dev`, then open the printed address with
the `/slow-bloom-house/` path. Before a pull request, run:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Tests must run offline with declared dependencies. Prefer focused regression tests
for a concrete failing case. Do not weaken existing checks or silence errors to
make the build pass. Browser checks are optional on systems without a compatible
browser; document when they were unavailable.

CI requires Chromium acceptance against a production build. To run the same gate
in a POSIX shell, install Chromium, build, then run
`SLOW_BLOOM_USE_BUILD=1 SLOW_BLOOM_REQUIRE_BROWSER=1 npm run test:browser`.
When testing a different deployment path, use the same `VITE_BASE` for both
commands; the shared resolver is in `config/site.mjs`.

## Adding a flower or correcting a meaning

Read `src/data/README.md` and the `Flower` type in `src/types.ts` first. Add a unique
stable ID, scientific name, names in all four locales, a supported procedural form,
an appropriate color, useful matching tags and occasions, and original meaning
text for Chinese, Japanese, and Western traditions.

Every meaning needs a source reference. Prefer public-domain literature, museums,
botanic institutions, or other traceable cultural references. Distinguish a
documented traditional association from a cautious present-day editorial
interpretation. Do not invent a country-specific tradition to fill a missing
field. Paraphrase; do not paste modern commercial descriptions. Add the source to
the source catalog, and explain the interpretation in your pull request.

Review caution flags before adding an entry to matching. A flower that carries
funeral or relationship-specific connotations may need to be restricted to a
matching occasion. The mixed-culture path intentionally applies all relevant
cautions. Add tests proving both the blocked and allowed cases, including memorial
behavior where relevant. Avoid phrasing that suggests every person in a culture
has the same preference.

## Adding a procedural form

Read `src/flora-grow/README.md`. Build geometry and materials from code. Preserve
deterministic seeds, stable root positions throughout growth, and finite geometry
for days 0, 7, and 18. Keep the full arrangement inside portrait and square framing.
Test it with motion reduced and with WebGL unavailable. Dispose resources you
allocate. Do not add downloaded models, scans, stock imagery, or copied shader
settings.

## Providers and privacy

New providers must use browser-to-provider requests with explicit sender consent
and an honest outbound-content preview. Provider errors must fall back to the
offline lexicon without revealing credentials. Never embed API keys, create a
project proxy, or place a key in a gift URL. Keep custom endpoint validation and
AI-output validation strict. Add request-shape, failure-path, and malformed-response
tests without making paid API calls in CI.

Each new or repeated AI request needs the current outbound preview and fresh
consent. Cancelling a request must preserve the previous result. Keys stay in
memory unless remembering is explicitly chosen; never serialize them into HTML
attributes. Keep the CSP and safe error classifications intact, and ensure an
offline user does not acquire provider localStorage entries.

Do not add trackers, a public message feed, or background uploads. If a feature
changes what leaves the browser, its UI, privacy documentation, and tests must all
change together. Discuss such a change before implementing it.

## Localization and accessibility

Provide English, Simplified Chinese, Traditional Chinese, and Japanese UI text for
new controls. Keep dictionary keys aligned. Test long text, narrow screens,
keyboard navigation, visible focus, reduced motion, and Unicode gift round trips.
Keep controls readable against their backgrounds and avoid using color alone to
identify a selected pot or stage.

Count form limits, provider text, and share fields by Unicode code point. Keep
mobile text inputs and selects at least 16px, buttons at least 44×44px, and normal
text contrast at least 4.5:1 including both scene-lighting states. Test modal
backdrops after internal clicks, focus return, and repeated live announcements.

## Pull requests

Describe the concrete problem, the changed behavior, the checks run, and remaining
limits. For a visible change, include a screenshot made from synthetic text. Keep
the work original, identify third-party references, and confirm that contributed
code and dataset text can be distributed under MIT. The project is independent
and has no affiliation with commercial flower-gift services.
