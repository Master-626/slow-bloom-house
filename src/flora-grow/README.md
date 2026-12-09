# flora-grow

An original, browser-only procedural plant renderer. Geometry and materials are
MIT-licensed with the rest of this repository. There are no downloaded models,
textures, HDR maps, external fonts, or image requests.

```ts
import { createGarden } from './src/flora-grow';
import { flowers } from './src/core/floriography';

const garden = createGarden(document.querySelector<HTMLElement>('#garden')!, {
  flowers: flowers.slice(0, 4),
  seed: 19721,
  ageDays: 0,
  pot: 'celadon',
  hour: 17,
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
});

garden.update({ ageDays: 7 });
const pngCanvas = garden.capture(1080, 1350);
// pngCanvas.toBlob(...) stays entirely in this browser.
garden.dispose();
```

## Parameters

| Parameter | Behavior |
| --- | --- |
| `flowers` | One to five `Flower` objects; the application uses three to five. Species supply a color and a `rose`, `daisy`, `cup`, `bell`, `star`, or `spike` form. |
| `seed` | Unsigned 32-bit seed. Identical inputs produce identical stems, leaves, and bloom topology. |
| `ageDays` | Fractional elapsed days. Clamped to 0–18. Growth changes stem height, leaf size, bud formation, and petal opening. |
| `pot` | `terracotta`, `celadon`, or `chalk`. The lathed, gently fluted pot is generated from code. |
| `hour` | Optional recipient-local hour (0–23). Morning/day is soft and bright; late afternoon warms the sun; night turns on a small lamp. Defaults to the browser clock. |
| `reducedMotion` | Stops the ambient animation. The plant, stage scrubbing, and export still work. |

The handle exposes `canvas`, `isFallback`, `update`, `render`, `capture`, and
`dispose`. The host should have an explicit CSS height or aspect ratio. A resize
observer fits its canvas. Horizontal pointer dragging rotates the arrangement;
vertical touch scrolling and pinch zoom remain available. A gesture is captured
only after the primary pointer moves at least six pixels horizontally and farther
than it moves vertically. Secondary touches cannot replace that pointer.

Give the host `role="group"`, `tabindex="0"`, and a localized accessible label.
When focused, Left and Right arrow keys rotate the view by 15 degrees. The module
adds a tabindex only if one is not supplied, and removes only what it added during
teardown. The 2D fallback projects its stems at the selected viewing angle too.
All pointer and keyboard listeners are removed when the garden is disposed.
Growth never depends on interaction.

`isNightHour(hour)` in `lighting.ts` is the shared 19:00–06:00 boundary used by both
renderers and the application's overlay class. Garden labels use an opaque paper
surface in daylight and an opaque dark green surface at night, so their contrast
does not depend on which flower or background pixel happens to be behind them.

## Growth model

`ageInDays(sentAt, now)` calculates elapsed milliseconds divided by 86,400,000,
avoiding calendar and daylight-saving discontinuities. Future timestamps start at
zero. `growthAt(age)` returns bounded `stem`, `leaves`, `bud`, `bloom`, `progress`,
and `stage` fields. Day 0 has a tiny sprout; days 2–5 develop leaves; buds form
around day 7; flowers open gradually and reach full size at day 18. Full blooms
remain indefinitely. This is a poetic shared clock, not a botanical simulation.

All flower forms use authored parametric petal surfaces, lathed bells, curved
stems, and folded leaf surfaces. Species have recognizable families of shapes;
they are stylized, not taxonomic botanical replicas. The renderer does not claim
that these species can be cultivated together in a real pot.

## Rendering and resilience

The renderer caps device pixel ratio at 1.75, uses a 1024-pixel shadow map, and
limits ambient redraws to about 30 fps. Geometry is rebuilt only when plant
parameters change, never on each animation frame. Hidden tabs stop animation.
Shared geometry/materials are disposed once on rebuild or teardown, as are
observers, listeners, shadows and the WebGL context.

If WebGL cannot initialize or its context is lost, the handle switches to a
code-drawn 2D botanical illustration. This fallback still supports growth and
PNG/frame exports. `isFallback` lets the application explain the change. The
fallback is intentionally simpler than the 3D scene.

`capture(width, height)` returns an independent canvas at the requested size
(maximum 4096 pixels per side), temporarily reframes the scene, and restores the
live view. No data leaves the browser. Reduced-motion users can explicitly start
a timelapse preview; that action is controlled by the host application.

## Extending the renderer

Add a flower family in `types.ts`, author its geometry in `geometry.ts`, and test
finite bounds at both sprout and bloom stages. Keep shapes original and add no
third-party assets. `tests/growth.test.ts` covers elapsed-time boundaries, stable
full bloom, repeatable seeds, all six form families, and geometry validity.
`tests/interaction.test.ts` exercises scrolling, primary-pointer capture, keyboard
controls, and disposal without requiring a GPU. `tests/accessibility.test.ts`
checks the shared light boundary, text contrast, font sizes, and touch targets.
