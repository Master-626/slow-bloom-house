# Verification record — version 2.0.0

Verified on **2026-12-09** from the version-1 source repository with the release-review corrections applied. The required commands were rerun from a fresh locked dependency installation after the implementation and regression tests were finalized.

## Environment and required commands

- Node.js **24.22.3**, npm **11.21.3**; Linux x64.
- Vite **7.3.8**, TypeScript **5.9.3**, Vitest **4.1.12**, ESLint **9.39.1**.
- Repository Playwright **1.65.2** with provisioned Chromium **158.0.8127.0** for the additional production acceptance run.
- The declared supported baseline is Node **22.12+**. CI covers Node 22 and 24; the commands recorded here were executed locally on Node 24.

| Command | Observed result |
| --- | --- |
| `npm ci` | **PASS**, exit 0; 196 packages installed from the committed lockfile. |
| `npm run lint` | **PASS**, exit 0; ESLint uses `--max-warnings 0`. |
| `npm run typecheck` | **PASS**, exit 0; strict TypeScript with no emit. |
| `npm test` | **PASS**, exit 0; **255 tests in 14 files**. |
| `npm run build` | **PASS**, exit 0; typecheck, Vite production build, and emitted-output validation. |
| `npm run check:dist` | **PASS** as the build's final step; 4 local referenced assets at `/slow-bloom-house/`, all present, with the enforcing CSP retained. |

The manifest and lockfile agree on version **2.0.0** and every direct dependency. The v1 dependency pins were retained. Installation reported deprecation notices for inherited development dependencies and environment-specific npm proxy/install-script advisories; it still exited successfully. The build retains Vite's advisory about the separate Three.js chunk exceeding 500 kB; it is not an error and the warning has not been suppressed.

### Production output

| Emitted file | Size | Gzip |
| --- | ---: | ---: |
| `index.html` | 1.50 kB | 0.77 kB |
| Main CSS | 22.60 kB | 5.92 kB |
| Application JS | 153.01 kB | 51.58 kB |
| Three.js JS | 511.66 kB | 131.78 kB |

The output is entirely static. There is no project API server, database, proxy, account system, remote font, or downloaded 3D model.

## Regression coverage

All five release blockers and the requested follow-up fixes have regression coverage. [CHANGELOG.md](CHANGELOG.md) maps each behavior to its implementation outcome and test files.

| Tests | Important verified cases |
| --- | --- |
| `tests/app-v2.test.ts` | Exact prompt preview; fresh consent on every regeneration including locale changes; cancelled previews send nothing; cancelled requests preserve old note/seed/link; default memory-only keys and explicit remember/remove; no key-bearing HTML value attribute; offline storage boundary; safe reason rendering and no reason field in links; inline configuration errors; safe error categories; repeated dialog/backdrop/focus behavior; replayed and expiring announcements; timer cleanup; day/night transitions during preview; emoji counters; playback and export states. |
| `tests/providers.test.ts` | Official/custom request shapes; completion-endpoint trailing slash variants and encoded paths; specific loopback rules; safe HTTP/network/timeout/config/output classifications; no upstream message leakage; DeepSeek optional setting limited to the default model; code-point input/output budgets; bounded response reading; cancellation; deletion-only forgetting; exact whitespace-normalized preview. |
| `tests/security.test.ts` | CSP precedes scripts, script sources remain same-origin, inline handlers/frames/objects/base injection are blocked, HTTPS providers and specific local endpoints are allowed without broad HTTP access, and export blob URLs/referrer policy remain available. |
| `tests/accessibility.test.ts` | Opaque AA-contrast day/night labels; secondary and placeholder contrast; minimum copy size; 44px button targets; 16px inputs/selects at both narrow and wide viewports; shared 19:00/06:00 boundaries. |
| `tests/interaction.test.ts` | Primary pointer identity, horizontal threshold, vertical-pan relinquishing, secondary-pointer rejection, pointer cancellation/capture cleanup, keyboard rotation, and listener teardown. |
| `tests/base.test.ts` | One default resolver; empty/root/fork/nested path normalization; unsafe bases rejected; emitted asset paths and file existence checked; missing chunks, mismatched bases, remote/inline scripts, and missing/unsafe CSP rejected. |
| `tests/repository.test.ts` | Repository-oriented README wording, shared resolver imports, production browser CI settings, build output gate, and configure-Pages-before-build ordering. |
| Existing compose, data, share, growth, export, localization, and app tests | Existing gift lifecycle, cultural restrictions, duplicate-tag prohibition, lavender selection policy and narrow legacy decode compatibility, Unicode limits and round trips, bounded decompression, procedural determinism, all four languages, complete export layouts, actual PNG cancellation, fallback behavior, and unchanged planting times. |

The suite uses mocked provider traffic, synthetic strings, and local fixtures. No paid request or private credential is used.

## Hosting paths and CI

Actual Vite production builds and `checkDist()` passed for each of these paths:

| Hosting arrangement | Base | Result |
| --- | --- | --- |
| Default repository | `/slow-bloom-house/` | **PASS** |
| Renamed/forked repository | `/fork-name/` | **PASS** |
| Root or custom-domain deployment | `/` | **PASS** |

The alternate builds used separate output directories, preserving the default `dist/` used for browser acceptance. The checks verified script, stylesheet, preload, and favicon references and their files, plus CSP retention. Failure fixtures also proved that a wrong base or missing emitted chunk fails validation.

`config/site.mjs` is the sole default path definition. Vite, browser acceptance, and emitted-file checks import its resolver. Pages runs `actions/configure-pages` before the build and passes `base_path` through `VITE_BASE`. CI builds before browser acceptance and sets both `SLOW_BLOOM_USE_BUILD=1` and `SLOW_BLOOM_REQUIRE_BROWSER=1`; a missing browser cannot silently pass that job. Separate CI jobs build the fork and root paths.

## Production browser acceptance

**PASS — 18 of 18 checks**, exit 0, against the final production build in required-browser mode. The run used Chromium 158.0.8127.0 and took approximately 50 seconds.

| Acceptance check | Observed result |
| --- | --- |
| Desktop landing and demo | Original WebGL2 scene rendered at 596 × 598 canvas pixels. Demo growth controls worked without creating a sent link. |
| Saved credential boundary | No key-bearing HTML value attribute or inactive-field value. Remembering remained an explicit unchecked choice. |
| Offline sender and fresh recipient | Compose → review → seal round-tripped Unicode fields. A fresh context required no key; approved note and local meanings rendered with the gift's pinned locale. |
| Planting clock and preview | Scrubbing/resetting kept the real timestamp and fragment unchanged. |
| Status announcements | Repeated identical messages produced new live-region content; the visible message cleared after five seconds. |
| Library dialog | Internal clicks did not consume the backdrop handler; repeated open/close and Escape restored trigger focus. |
| Mobile and wider touch layouts | Four languages at 320px and 390px without horizontal overflow; visible button targets at least 44 × 44px; text inputs/selects at least 16px. Wide layout field sizes were also measured. |
| Day/night presentation | Actual transitions across 19:00 and 06:00 updated the overlay class; opaque labels measured **8.70:1 by day** and **10.59:1 at night**. |
| Keyboard and reduced motion | Arrow keys changed the plant view in both 3D and fallback rendering; reduced motion kept the resting scene still. |
| CSP enforcement | An intentionally injected inline script did not execute; the expected `script-src-elem` violation was observed. |
| Portrait PNG | Valid PNG, **1080 × 1350**, 262,707 bytes. |
| Story PNG | Valid PNG, **1080 × 1920**, 326,820 bytes. |
| Square PNG | Valid PNG, **1080 × 1080**, 186,088 bytes. |
| Growth ZIP | **19 PNG frames**, each **720 × 900**, days 0–18, with instructions; 2,495,738 bytes. Previous preview restored afterward. |
| WebM | Actual native recording with valid WebM/EBML signature, 90,940 bytes; previous preview and real clock preserved. |
| Invalid links and WebGL loss | Malformed links recovered to home; deliberately unavailable WebGL used the original 2D fallback and still exported. |
| Network/runtime boundary | **Zero external requests, zero unexpected runtime errors, zero unexpected console warnings** during the offline acceptance flow. One intentional CSP-block event was recorded separately. |

The clean landing screenshot in `docs/preview.png` is 1440 × 1116 and contains only synthetic application content. It and the day/night and narrow-layout views were visually inspected.

The runner serves `dist/` through Vite preview in its own process. It blocks external HTTP(S) traffic during the offline journey, uses real WebGL2 with software rendering, opens a fresh recipient context, and validates downloaded media. Web security was not disabled. Its CSP test deliberately inserts an inline script and requires a policy-violation event with no execution; this expected event is recorded separately from unexpected console/runtime errors.

Normal local reproduction:

```sh
npm ci
npm run build
npx playwright install chromium
SLOW_BLOOM_USE_BUILD=1 SLOW_BLOOM_REQUIRE_BROWSER=1 npm run test:browser
```

The final command uses POSIX environment syntax; in PowerShell, set the corresponding `$env:` variables first. An environment with a separately provisioned browser may use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` and `SLOW_BLOOM_CHROMIUM_ARGS`; ordinary Playwright installations need neither. Artifacts are written to the ignored `artifacts/browser-smoke/` directory, or to `SLOW_BLOOM_ARTIFACT_DIR` when set.

## Review notes and limits

- The night overlay is opaque, so measured contrast does not depend on flowers, glow, or the canvas background. Local time updates it together with both renderers, including during a growth preview.
- The default key is memory-only. Previously remembered v1 settings can still load without appearing in inactive inputs or HTML attributes; a session-only AI submission removes their stored entry. Forgetting an absent key does not create preferences.
- The custom HTTP endpoint rule intentionally accepts `localhost` and `127.0.0.1`. For a local IPv6 service use `localhost`; literal IPv6 sources are not accepted by CSP host-source matching, so the app does not present an unusable HTTP IPv6 option. HTTPS remains available for remote custom providers.
- CSP and property-only password assignment reduce exposure but cannot isolate an active key from privileged extensions or trusted scripts on the same origin. Remembering a key and allowing a provider request are separate choices.
- Browser tests use Chromium. Narrow/wide viewport dimensions and computed iOS-friendly field sizes were measured; a physical iPhone/iPad or Safari engine was not used. Native screen-reader speech was not recorded; repeated live-region DOM mutations, timing, roles, and focus were tested.
- Provider tests use mocks. Live account/model access, billing, network/CORS policy, and provider retention remain external constraints.
- WebM recording passed in the tested Chromium build; availability varies by browser. The 19-frame PNG ZIP remains the portable option.
- Gift fragments are compressed, not encrypted or authenticated. Growth depends on the recipient's device clock. Existing v1 lavender encouragement links remain readable, while new matching, AI output, and encoding use the stricter caution rule.
- Hosted GitHub Actions and live Pages deployment were not executed. The workflows and local production outputs were verified; no remote repository was created or published.

## Source handoff

The repository includes application source, the committed lockfile, configuration, scripts, tests, workflows, original data/artwork, documentation, the screenshot referenced by README, and the MIT license. Generated build output, installed dependencies, browser binaries, acceptance downloads, and the uploaded review are excluded from the source archive.

The final source archive passed ZIP CRC validation and byte-for-byte comparison with every selected repository file. Its file list was checked to exclude installed dependencies, build output, test artifacts, review attachments, credentials, and account-specific deployment identifiers. Relative documentation links were also checked.
