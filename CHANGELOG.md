# Changelog

## 2.0.0 — 2026-12-09

This release preserves the static application, version-1 gift format, four
languages, 36-flower dataset, original procedural artwork, and MIT license.

### Release-blocking corrections

| Area | Changed behavior | Regression coverage |
| --- | --- | --- |
| AI regeneration | Every regeneration opens the current prompt and destination preview, starts with unchecked consent, and supports both closing the preview and aborting an active request. Cancellation preserves the existing arrangement and link. | `tests/app-v2.test.ts`, `tests/providers.test.ts` |
| Credential exposure and CSP | Keys are never interpolated into HTML attributes; the password property is populated only while AI is enabled. An early CSP restricts scripts to the same origin and blocks inline handlers, frames, objects, and injected base URLs. | `tests/app-v2.test.ts`, `tests/security.test.ts`, production browser acceptance |
| Night labels | A shared hour predicate switches both renderers and opaque label surfaces. Day and night labels exceed 4.5:1 contrast, including while growth is previewed. | `tests/accessibility.test.ts`, `tests/app-v2.test.ts`, production browser acceptance |
| Flower-library dialog | A single per-view backdrop listener survives internal clicks and repeated openings. Close and Escape return focus to the trigger. | `tests/app-v2.test.ts`, production browser acceptance |
| Status announcements | Repeated messages clear and reinsert their content, expire after five seconds, and have their timers removed on navigation/disposal. | `tests/app-v2.test.ts`, production browser acceptance |

### Deployment, privacy, and input corrections

| Area | Changed behavior | Regression coverage |
| --- | --- | --- |
| Hosting base | `config/site.mjs` supplies one resolver to Vite, preview, browser acceptance, and asset validation. Pages configures its path before building. CI runs Chromium against `dist/` and also builds root/fork bases. | `tests/base.test.ts`, `tests/repository.test.ts`, three actual production builds |
| Remembering credentials | Keys stay in memory by default. An explicit remember checkbox permits persistence only with confirmed AI submission. Forgetting only removes an existing entry; offline users do not get new localStorage records. | `tests/providers.test.ts`, `tests/app-v2.test.ts` |
| Custom API base | Trailing slashes are normalized before rejecting a complete completion endpoint. Invalid configuration is explained in the form before a request. HTTPS and explicit HTTP loopback rules match the CSP. | `tests/providers.test.ts`, `tests/app-v2.test.ts`, `tests/security.test.ts` |
| Provider failures | Safe translated codes distinguish authentication/access, missing route/model, rate limit, network/CORS, timeout, invalid output, configuration, and other provider errors. Upstream text is never exposed. DeepSeek's optional thinking override applies only to its default model. | `tests/providers.test.ts`, `tests/app-v2.test.ts` |
| AI reasons | Validated personal reasons appear in review as escaped text. The UI explains that the gift keeps the approved note and local meanings; reasons are not added to links. | `tests/app-v2.test.ts`, `tests/providers.test.ts` |
| Mobile and accessibility | Mobile inputs/selects are at least 16px, button targets at least 44×44px, and small supporting copy is enlarged and darkened. Primary-pointer horizontal dragging preserves vertical gestures; arrow keys rotate the plant in both renderers. | `tests/accessibility.test.ts`, `tests/interaction.test.ts`, production browser acceptance |
| Unicode limits | Forms, counters, matching, providers, links, and exports share Unicode code-point budgets. Native UTF-16 `maxlength` restrictions no longer reject valid supplementary-plane emoji. | `tests/app-v2.test.ts`, `tests/compose.test.ts`, `tests/providers.test.ts`, `tests/floriography.test.ts`, `tests/share.test.ts`, `tests/export.test.ts` |
| Dataset | Removed duplicate tags from iris, gerbera, and lisianthus. New Western/mixed choices exclude lavender; a narrow decoder exception preserves existing version-1 encouragement gifts. | `tests/floriography.test.ts`, `tests/share.test.ts` |
| Repository documentation | README now addresses repository users, explains shared base configuration and opt-in persistence, and includes an original application screenshot. Account-specific deployment identifiers were removed. | `tests/repository.test.ts`, documentation/link checks |

### Related interaction corrections

- Button label updates preserve their embedded artwork.
- Poster exports propagate cancellation through PNG encoding and ignore late completion.
- Demo text refreshes when language changes while keeping the garden and its clock.
- Editing the compose form clears stale error text.
- Matching and growth reuse the same unchanged seeded-random algorithm.
- Request previews and transmitted prompts normalize outer letter whitespace identically.

The UI, export, growth, provider, and dataset regressions cover these paths.
See [VERIFICATION.md](VERIFICATION.md) for actual command and browser results,
environment details, and limits.
