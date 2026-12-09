# Browser-only keepsakes

`export.ts` draws an original paper layout around the procedural garden's captured canvas. All labels follow the gift's locale. Notes, names, and flower names are drawn as plain text, never interpreted as HTML or loaded through a URL. No external images, fonts, services, or API key are involved. The approved note may quote the original message; there is no separate full-letter field in an export.

| API | Output |
| --- | --- |
| `exportPoster(garden, gift, ageDays, 'portrait', options?)` | 1080 × 1350 PNG (4:5) |
| `exportPoster(garden, gift, ageDays, 'story', options?)` | 1080 × 1920 PNG (9:16) |
| `exportPoster(garden, gift, ageDays, 'square', options?)` | 1080 × 1080 PNG (1:1) |
| `exportFrames(garden, gift, options?)` | ZIP of 19 numbered 720 × 900 PNGs, day 0 through 18, plus instructions |
| `exportVideo(garden, gift, options?)` | About 5.2 seconds of 720 × 900 WebM at a requested 12 fps |
| `canRecordWebM()` | Whether canvas capture and a native VP9/VP8/WebM encoder are advertised |

The WebM is a deliberate stepped timelapse, holding each day for about a quarter second and the final bloom for longer. Browsers choose the actual encoded frame cadence. It uses only a canvas stream; there are no microphone, camera, or screen-recording permissions. If native WebM is missing or the encoder fails, offer the frame ZIP and in-page growth playback. The app does not claim MP4 support.

`options` accepts `signal` and `onProgress`; frame/video progress is an integer percentage from 0 to 100. Explicit cancellation aborts the export. Poster export checks the signal before capture and passes it through PNG encoding; a late encoder callback cannot start a download after cancellation. Video also stops if the tab becomes hidden, since background throttling would distort its timing. Streams, handlers, and timers are cleaned up on every path. PNG encoding and video finalization have deadlines.

Frame/video generation temporarily calls `garden.update({ageDays})`. The caller must save its current preview age and restore it in a `finally` block. The gift and its real `sentAt` are never changed. Poster export captures the current displayed plant; pass the same displayed age for its day label.

The maximum 360-code-point note is fitted into the layout by reducing the font size as needed. Display names allow 40 code points each, matching the share-link validator. Poster whitespace is reflowed into prose so even many manually inserted line breaks cannot hide the end of a note. CJK text wraps without spaces; `Intl.Segmenter` keeps emoji and combining marks together. Fonts are local system fallbacks, so exported letterforms can differ slightly by device.

PNG and video exports intentionally include the chosen note and any display names. The ZIP does not contain the source gift link, credential, or a separate copy of the sender's original compose message. Repost keepsakes with the same care as their text.

Unit tests cover wrapping, bounds, maximum-length square notes, all aspect ratios, text-only handling, PNG failure, ordered ZIP contents, cancellation, and WebM capability fallback. Actual GPU capture and native video encoding require the optional browser checks.
