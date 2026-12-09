# Slow Bloom House · 慢生花房

**A real message, a little garden, eighteen unhurried days.**

**Try it:** https://master-626.github.io/slow-bloom-house/

Slow Bloom House is an original, open-source flower gift that runs entirely as a static website. Write a thank-you, an apology, a memory, or an ordinary “I miss you.” A local flower lexicon chooses a thoughtful arrangement. Review the little letter, choose a pot, and send a link to a plant that gradually opens from first leaves to full bloom.

The recipient needs **no account and no API key**. The default sender experience needs neither, too. Optional AI uses the sender’s own key and connects directly to their selected provider.

![The original procedural garden and paper interface in Slow Bloom House](docs/preview.png)

This project is **AI-assisted**. Its geometry, interface, flower annotations, and procedural illustrations were created for this repository. It is independent and has **no affiliation with any commercial flower-gift product**. Code and the original dataset are MIT-licensed.

## What is included

- A complete compose → review → share → receive experience, with an instant demonstration garden.
- **36 flowers**, with scientific names, names in four languages, separate Chinese / Japanese / Western meanings, source references, and cultural caution flags.
- Deterministic offline matching for gratitude, thinking of someone, apology, anniversary, celebration, encouragement, and remembrance.
- Original Three.js flowers generated from curved stems and parametric petals: roses, daisies, cups, bells, stars, and flowering spikes. Three ceramic pot styles, a conservatory frame, changing light, and a little butterfly.
- First leaves during days 0–3, buds around day 7, full bloom at day 18, and lasting full bloom afterward.
- A clearly labeled growth scrubber and playback. Previewing tomorrow never changes the original planting time.
- Compact, validated, URL-safe compressed gift fragments. No gift database, public feed, recipient registration, or project server.
- English, Simplified Chinese, Traditional Chinese, and Japanese UI. Browser language detection, a compact switcher, and locale-pinned gifts.
- Optional direct-browser OpenAI, Anthropic, Gemini, DeepSeek, or custom OpenAI-compatible generation. Every request, including regeneration, has a current preview and fresh consent. Requests have local result validation, a 25-second deadline, cancellation, and categorized offline fallback.
- PNG posters in **4:5, 9:16, and 1:1**; a **19-frame PNG ZIP**; and a **short WebM** when the browser provides an encoder.
- Keyboard forms and plant rotation, visible focus, readable day/night labels, reduced motion, mobile layouts, and an original Canvas2D fallback when WebGL is unavailable.

Version 2 changes and their regression tests are listed in [CHANGELOG.md](CHANGELOG.md).

## Run locally

Use **Node.js 22.12 or newer**. Node 22 and 24 are the CI targets.

```sh
npm ci
npm run dev
```

Open the printed address, including the path:

```text
http://127.0.0.1:5173/slow-bloom-house/
```

Vite may choose another port if 5173 is occupied; use its printed URL. The development server binds to the local loopback interface by default. There is no `.env` setup or server to provision.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

The production output is `dist/`. The single default base in `config/site.mjs` is `/slow-bloom-house/`; Vite, preview, asset validation, and browser acceptance all use that resolver. `npm run build` includes type checking and `npm run check:dist`, which validates the emitted asset paths, files, and security policy. Do not open `index.html` with a `file://` URL: ES modules and assets must be served over HTTP(S).

### Browser acceptance checks

Unit tests run offline after installation and require no browser or provider account. For the additional real-browser acceptance run:

```sh
npx playwright install chromium
npm run build
npm run test:browser
```

The browser script normally starts a development server. To verify the production output, set `SLOW_BLOOM_USE_BUILD=1` when running it, and use the same `VITE_BASE` as the build. For example, in a POSIX shell:

```sh
SLOW_BLOOM_USE_BUILD=1 SLOW_BLOOM_REQUIRE_BROWSER=1 npm run test:browser
```

The browser script reports `SKIP` if Chromium has not been installed. `SLOW_BLOOM_REQUIRE_BROWSER=1` makes missing-browser conditions fail. CI installs Chromium, builds first, and uses both settings to test `dist/`. Application failures always fail. The runner starts and closes its own local server, never calls a paid API, and checks the real UI and exported downloads.

See [VERIFICATION.md](VERIFICATION.md) for the exact checks performed for version 2.

## Send a garden

1. Choose **Create a plant** and write a message. Names are optional.
2. Choose the occasion and the recipient’s flower tradition. “A thoughtful mix” applies caution rules from all three cultural groups.
3. Choose **Find my flowers**. This works locally without a key. The short note may quote your original words; you can edit it before sharing.
4. Review the meanings, edit the note, and choose fired clay, celadon, or chalk stone. The preview shows a newly planted garden at day 0.
5. Choose **Seal & create link**, copy the complete link, and send it through your own messaging app. The planting time is set when the link is created.

Reopening an unchanged sealed link preserves its start time. Changing the note or pot invalidates that draft link; sealing the edited garden creates a new gift. Links already sent remain unchanged.

Letter, display-name, and note limits count Unicode code points consistently: 1,800 for the letter, 40 for each name, and 360 for the note. A supplementary-plane emoji counts as one code point; a joined emoji sequence can contain several. The counters and validation use the same rule.

“Visit a demo garden” opens an obviously labeled example. Its scrubber lets a visitor see the full growth before writing anything.

## Receive and export

The recipient’s browser decodes the fragment and calculates elapsed age from the planting timestamp. It renders the chosen flowers using the included seed. After eighteen days, the plant remains in bloom. No action, watering streak, or repeat visit is required.

Use the growth slider or day markers to preview other stages. **Return to today** restores actual elapsed-time growth. Time-of-day light follows the device’s local time.

The export controls create files locally:

| Export | Dimensions | Contents |
| --- | --- | --- |
| Portrait PNG | 1080 × 1350 | Current displayed plant, complete short note, names, flowers, day label. |
| Story PNG | 1080 × 1920 | The same composition in 9:16. |
| Square PNG | 1080 × 1080 | The same composition in 1:1, with text fitted to the frame. |
| Growth frame ZIP | 19 PNGs at 720 × 900 | One image for every day from 0 through 18, plus instructions. |
| Growth WebM | 720 × 900, about 5 seconds | A local growth recording when the browser supports WebM. |

The approved note and display names are visible in exports. The original full-letter field, API settings, and key are not exported. Unicode and CJK notes wrap without splitting emoji graphemes. Keep the tab visible during video recording; cancellation stops the recording and releases its media tracks. No camera or microphone is used.

## Optional bring-your-own AI

Expand **Optional · write with your own AI**, enable it, select a provider, and enter your key and a model available to your account. The model is editable because provider availability changes. A custom provider needs an OpenAI-compatible API base URL, normally ending in `/v1`.

The request preview shows the **actual prompt content**: instructions, the letter, selected culture, occasion, locale, and locally eligible flower meanings. Separate sender and recipient fields are omitted. Names typed inside the letter are naturally part of that letter. Confirm the preview to enable sending. Choosing **Try another arrangement** in AI mode opens a new preview with the current language, provider, and model; its consent checkbox starts unchecked every time. Cancel the preview without sending, or cancel an active request. A cancelled regeneration keeps the existing arrangement, note, seed, and sealed link.

Only the selected provider receives the outbound request. Official provider choices use fixed official endpoints. A custom URL receives both your key and text: use a provider you trust. Custom endpoints must allow browser CORS requests. HTTPS is required except for an explicitly selected HTTP endpoint at `localhost` or `127.0.0.1` for a local model. Use `localhost` for a service listening on IPv6; an HTTP URL with a literal IPv6 address is not supported by the page's CSP. Enter the API base, such as `https://example.org/v1`, rather than a complete `/chat/completions` URL. A trailing slash is normalized before checking that mistake. Invalid custom addresses are explained in the compose form before any request.

The model can choose only 3–5 unique flowers from the local data. The app checks the response, including caution rules, before showing it. Personalized reasons appear alongside the local meanings on the review screen. Reasons are not stored in gift links; recipients see the approved note and local meanings. Authentication/access errors, missing models or routes, rate limits, network/CORS failures, timeouts, and invalid output have distinct, translated fallback explanations. The browser cannot reliably distinguish a CORS rejection from another network failure. Upstream response bodies and credentials are never shown in errors. Cancelling a request does not start an offline replacement.

Newly entered keys stay in the current page's memory by default and disappear on reload. **Remember key in this browser** starts unchecked; selecting it explicitly allows the next confirmed AI submission to save the key and provider preferences to this origin's `localStorage`. Unchecking it removes any saved entry while keeping the active key in memory. **Forget key** also clears the active key. Switching providers clears the previous key. Offline composition never creates or rewrites provider settings. Existing saved settings can still be loaded; deleting them does not create a replacement entry. If the browser blocks saving or deletion, the UI explains the limitation. No shared key, SDK, proxy, or project API server is included.

The password input has no HTML `value` attribute. Its live property is populated only while AI is enabled. A CSP meta policy restricts scripts to the site origin, blocks inline scripts and embedded frames/objects, and allows direct HTTPS provider connections plus explicit local development endpoints. This is defense in depth; it does not hide an active key from trusted same-origin code or privileged browser extensions.

Provider documentation and adapter details are in [src/providers/README.md](src/providers/README.md). Provider calls can cost money and may be unavailable under an account’s region, model access, or organization policy. The test suite uses mocks, not paid requests.

## Privacy, in plain language

**Offline mode:** composing, matching, rendering, previewing, and exporting are browser operations. No application request uploads the letter, and the app does not create localStorage entries for an offline user. The draft lives in memory and is lost on a reload. The app has no analytics, remote fonts, public wall, or cloud database. Loading the static site still makes ordinary asset requests to its host.

**Gift link:** the fragment after `#` contains flower IDs, pot, seed, planting time, approved note, optional display names, locale, culture, and occasion. It is compressed, **not encrypted**. An approved note may include an excerpt from the original message. There is no separate original-letter field or credential in the gift format.

URL fragments are not sent in normal HTTP requests to the static host. However, anyone with the full link can read it, edit its data, or forward it. The browser, a browser extension, clipboard software, or a messaging app may also see a shared URL. There is no authentication, revocation, server verification, or guarantee against a deliberately modified timestamp. Do not publish a personal link publicly.

**AI mode:** a separate confirmation for each generation sends the previewed content and credential directly to the selected provider. That provider necessarily processes the letter and may retain it under its own policies. The app cannot promise zero provider retention. The project does not operate a content server. A custom endpoint is a third party you choose. Remembering a key is a separate, optional choice from consenting to a request.

Browser localStorage is readable by scripts on the same origin. Use a trusted deployment. Clear your key on shared devices. If browser permissions block deletion, the UI asks you to clear this site’s saved data through browser settings.

## Deploy to GitHub Pages

1. Push the repository to its default branch on GitHub.
2. In **Settings → Pages**, select **GitHub Actions** as the source.
3. Run **Publish GitHub Pages** from the Actions tab.

The manual publishing workflow runs lint, typecheck, unit tests, and a production build before deploying the artifact. `actions/configure-pages` runs before the build and supplies its `base_path` through `VITE_BASE`, so renamed repositories and root/custom-domain deployments use the same configuration. It does not publish automatically on every push. The deployed URL appears in the workflow's `github-pages` environment.

The separate **Verify** workflow checks pushes and pull requests on Node 22 and 24, validates actual fork-path and root-path builds, and runs strict Chromium acceptance against the production output.

For a local build using a different hosting path, set `VITE_BASE` for both the build and preview/browser commands. POSIX examples:

```sh
VITE_BASE=/renamed-repository/ npm run build
VITE_BASE=/renamed-repository/ npm run preview

# A root deployment, including a custom domain:
VITE_BASE=/ npm run build
VITE_BASE=/ SLOW_BLOOM_USE_BUILD=1 SLOW_BLOOM_REQUIRE_BROWSER=1 npm run test:browser
```

In PowerShell, set `$env:VITE_BASE = '/renamed-repository/'` before running the commands. No source-file edit is needed. The resolver supplies one leading and trailing slash, accepts `/` or an empty value for a root deployment, and rejects external URLs, encoded paths, query strings, and traversal segments.

## Reusable modules

| Module | Public entry | What to reuse |
| --- | --- | --- |
| Floriography | `src/data/floriography.json` | Original, MIT-licensed 36-flower multilingual dataset. |
| Cultural matching | `src/core/floriography.ts` | Flower lookup, caution rules, deterministic ranking, localized note composition. |
| Flora grow | `src/flora-grow/index.ts` | Seed + flower specifications + age + pot → a live Three.js scene or fallback. |
| Gift codec | `src/core/share.ts` | Versioned, URL-safe DEFLATE fragment encoding with strict validation and bounded decompression. |
| AI adapters | `src/providers/index.ts` | Direct provider requests with explicit preview, validation, cancellation, and offline fallback. |
| Export | `src/core/export.ts` | Canvas poster layout, PNGs, frame ZIPs, and browser WebM recording. |

The dataset schema is documented in [src/data/README.md](src/data/README.md). Procedural parameters and performance choices are in [src/flora-grow/README.md](src/flora-grow/README.md). Export behavior is in [src/core/EXPORTS.md](src/core/EXPORTS.md).

## Flower meanings and contributions

Flower language is culturally variable. Color, occasion, locality, and personal experience can change a meaning. The data keeps separate cultural annotations and flags sensitive associations. “Mixed” mode uses the union of cautions. White chrysanthemums and white lilies are deliberately reserved for remembrance in this app; that is a cautious product rule, not a claim about every recipient.

Entries cite references through `sourceIds`. The source catalog distinguishes public-domain historical material, public cultural resources, contemporary conventions, and editorial caution rules. `basis` metadata separates documented associations from modern adaptations. Original annotations are paraphrases, not copied dictionary paragraphs. Referenced source documents keep their own copyright; MIT covers this repository’s original data and code.

To add or improve a flower:

1. Add a source record in `src/data/sources.json`, with a public, inspectable primary source where possible.
2. Add or update an entry with a stable ID, scientific name, all four names, all three cultural meanings, source references, occasions, caution rules, and procedural form/color.
3. Be explicit when a meaning is a modern adaptation. Do not invent historical certainty or treat a cultural stereotype as universal.
4. Add tests for any new caution or matching behavior, then run all checks.

See [CONTRIBUTING.md](CONTRIBUTING.md) and [DESIGN.md](DESIGN.md) for implementation and design guidance.

## Known limits

- Growth is a stylized gift animation, not a botanical simulator. The 36 species share six original procedural flower families.
- Time follows the recipient’s device clock. A serverless link cannot authenticate its timestamp or stop someone from editing it.
- A fresh visit needs the static app assets to load. “Offline” refers to local matching and processing after the app is loaded; this release does not install a service worker or guarantee offline reloads.
- Sharing services can truncate unusually long URLs or lose the fragment. Always send the complete link; malformed links display a recoverable error.
- WebGL needs a compatible browser/device. A procedural 2D fallback preserves the note, growth controls, and exports if 3D fails.
- WebM encoding varies across browsers. The 19-frame ZIP is the portable alternative; MP4 is not included.
- API keys do not bypass provider billing, model access, CORS, or organization restrictions. Live paid calls have not been used for verification.
- Separate browsers/devices do not synchronize drafts or keys. Exported posters use local fonts, so small typography differences are expected.

## 中文简介

**慢生花房**是一款纯静态、开源的数字花礼应用：把真心话写成一张小笺，搭配有文化寓意的花朵，送出一盆在 **18 天**里慢慢生长、此后始终盛开的立体植物。

默认使用浏览器内的离线花语词典，无需密钥、账户或后端；收花人只需打开完整链接。内置 36 种花，提供中文诗意花语、日本花言叶及西方传统花语，并针对追思等情境做谨慎筛选。支持英语、简体中文、繁体中文和日语；提供三种花盆、时间预览、海报 PNG、生长 WebM 和 19 帧 PNG 压缩包。

可选使用自己的 OpenAI、Anthropic、Gemini、DeepSeek 或兼容接口密钥。每次发送（包括重新生成）都会展示当前请求内容并要求重新确认，确认弹窗与进行中的请求均可取消。取消重排会保留原搭配、小笺与已生成的链接。密钥默认仅保留在当前页面内存中；只有主动勾选「在此浏览器记住密钥」并提交后才会保存，可随时取消记住或一键忘记。纯离线使用不会创建 localStorage 记录。AI 模式下，浏览器直接连接所选服务商，失败时给出分类说明；服务商会按其政策处理请求内容。AI 配花理由会在审核页展示，分享链接仍只保留本地花语与确认后的小笺。

**分享链接并未加密。** 链接包含确认后的小笺、显示名称及植物参数，持有链接的人都能阅读和转发；链接无法撤销。小笺可能引用原始留言，但不会另行包含完整留言字段或密钥。请勿把私密心意公开发布。

本地启动：

```sh
npm ci
npm run dev
```

打开终端打印的地址，保留 `/slow-bloom-house/` 路径。项目采用 MIT 许可证，制作过程使用 AI 辅助，与任何商业花礼产品均无关联。部署方法、验证结果、数据来源与贡献说明见上文及对应文档。
