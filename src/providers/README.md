# Direct browser AI adapters

The offline lexicon is the default. These optional adapters use the visitor's own credential and browser `fetch`; there is no SDK, application server, proxy, or shared project key. A recipient never needs a credential.

## API

- `PROVIDERS`: ID, label, editable default model, and fixed official API base for each named provider.
- `loadSettings(storage?)`: reads only provider preferences and a credential from localStorage; returns empty-key defaults when storage is denied or damaged.
- `saveSettings(settings, storage?)`: explicitly persists preferences only when the caller has received the visitor's “Remember key in this browser” choice; returns whether localStorage accepted them. Generation never calls this function. No letter, note, recipient name, or sender name is persisted by this module.
- `forgetKey(storage?)`: deletes the complete stored provider entry and never writes replacement preferences. When no entry exists it performs no write or removal. The UI must clear its in-memory key too. Returns false if browser restrictions prevent reading or deleting the entry.
- `previewRequest(input)`: the exact message content sent: instructions, letter, culture, occasion, locale, and only the locally eligible flower meanings. Separate recipient and sender names are omitted. Names already typed inside the letter are included.
- `generateArrangement(input, settings, seed, {signal?, fetcher?})`: returns `{arrangement, fallback, reason?, errorCode?}`. `fetcher` is a test seam. Explicit cancellation throws `AbortError`. Network errors, provider policy blocks, timeouts, malformed JSON, invalid flower IDs, duplicates, cultural cautions, or oversized responses return a deterministic offline arrangement. The generic `reason` remains backward compatible; the UI localizes `errorCode`.
- `ProviderError` and `ProviderErrorCode`: local validation can throw a safe error with a fixed message and one of the codes below. No upstream text or credential is attached.

The model selects 3–5 flower IDs and writes a note plus reasons. Local validation is authoritative: the model cannot bypass the taboo filter. Generated strings remain plain text; the UI must escape them or use `textContent`.

## Endpoints and request shapes

| Provider | Direct endpoint | Authentication | Default model |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1/chat/completions` | Authorization header | `gpt-6-luna` |
| Anthropic | `https://api.anthropic.com/v1/messages` | `x-api-key` header | `claude-haiku-5-5` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | `x-goog-api-key` header | `gemini-flash-latest` |
| DeepSeek | `https://api.deepseek.com/chat/completions` | Authorization header | `deepseek-flash` |
| Custom | The explicitly entered base plus `/chat/completions` | Authorization header | Enter the server's model ID |

Named providers always use their official host, regardless of edited stored settings. Custom bases require HTTPS, except HTTP to `localhost` or `127.0.0.1` for a deliberate local model. For a local service listening on IPv6, use `localhost`; plain HTTP with a literal IPv6 address is not permitted by this app's Content Security Policy. HTTPS endpoints can use IPv6. Credentials, query strings, and fragments are forbidden in base URLs. Trailing slashes are normalized before detecting a mistakenly entered `/chat/completions` endpoint. Encoded ordinary path text is allowed; ambiguous encoded separators, nested escapes, control characters, and malformed escapes are rejected. Redirects are refused so a credential cannot silently follow a redirect to another host. Custom servers must permit browser CORS requests; the app never provides a proxy to bypass that requirement.

Anthropic needs `anthropic-version: 2023-06-01` and `anthropic-dangerous-direct-browser-access: true`. The version is retained for the documented stable Messages request shape; Anthropic also offers a newer API version. Organization restrictions, including some retention/encryption policies, can still prevent browser calls. The app then explains its offline fallback. The OpenAI default uses `reasoning_effort: none`, suitable for this short composition task; this optional setting is not applied to a user-selected different model. Likewise, `thinking: {type: 'disabled'}` is used only for the default `deepseek-flash` model. Model names and account access change: the model field remains editable, and no paid API request is part of the test suite.

## Safe fallback classifications

| Code | Meaning |
| --- | --- |
| `auth` | HTTP 401 or 403: a credential, account permission, or provider access policy prevented access. |
| `model_not_found` | HTTP 404: the chosen model or API route could not be found. |
| `rate_limit` | HTTP 429: the provider reported a limit. |
| `cors_or_network` | The browser could not complete the connection or read the response. Browser CORS blocks and network failures cannot reliably be distinguished. |
| `timeout` | The 25-second request deadline expired. |
| `invalid_output` | The response was malformed, too large, or failed flower/note/reason validation. |
| `invalid_config` | Local input or provider configuration was rejected before making a request. |
| `provider_error` | Another provider status or unexpected request failure occurred. |

HTTP error bodies are never parsed or displayed. Transport exceptions are replaced with safe codes. A user-requested abort propagates as `AbortError` instead of producing an offline arrangement.

## Privacy and limits

Offline composition does not send the letter anywhere. Opting into AI sends the previewed text and authentication header directly to the selected provider; that provider's processing, retention, billing, and regional terms apply. The app cannot promise that an external provider does not retain requests. OpenAI requests explicitly set `store: false`, which is not a universal zero-retention guarantee.

Keys are never placed in a URL, gift hash, request body, log, or exported artifact. A newly entered key stays in the page's memory unless the visitor explicitly selects “Remember key in this browser”; only then does the caller use `saveSettings`. Refreshing clears a session-only key. Previously remembered settings can be loaded, and Forget key deletes their complete stored entry. Browser extensions and other scripts on the same origin may access localStorage. Use a trusted deployment, scoped/limited credentials when available, and the Forget key control on shared devices.

Requests omit cookies and referrers, disable the HTTP cache, refuse redirects, and have a 25-second deadline covering headers and body. Bodies are capped at 64 KiB of UTF-8 data. Public errors never contain provider error bodies, credentials, or request details. User-visible limits count Unicode code points consistently: letters allow 1800, notes 360, and each reason 160. Provider key/model/base settings are also counted and clipped by code point, without splitting supplementary-plane characters.

## Official references

Checked on 2026-12-07; only API documentation was consulted.

- [OpenAI Chat Completions reference](https://developers.openai.com/api/reference/resources/chat), [GPT-6 Luna model](https://developers.openai.com/api/docs/models/gpt-6-luna), and [model lifecycle](https://developers.openai.com/api/docs/deprecations).
- [Anthropic Messages reference](https://platform.claude.com/docs/en/api/messages), [browser authentication rules](https://platform.claude.com/docs/en/manage-claude/authentication#browser-based-applications), [API versions](https://platform.claude.com/docs/en/api/versioning), and [model IDs](https://platform.claude.com/docs/en/models/overview).
- [Gemini generateContent REST reference](https://ai.google.dev/api/generate-content) and [API keys](https://ai.google.dev/gemini-api/docs/api-key).
- [DeepSeek first API call](https://api-docs.deepseek.com/) and [Chat Completions reference](https://api-docs.deepseek.com/api/create-chat-completion/).
