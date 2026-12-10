# Motion system

All durations, easings and springs live in `src/lib/motion/tokens.ts`. Components import tokens; they
do not invent timings. Reusable primitives live in `src/components/motion/primitives.tsx`.

## Tokens

| Token | Value | Use | Spec range |
| --- | --- | --- | --- |
| `duration.instant` | 100 ms | Press feedback, toggles | 80–120 ms |
| `duration.hover` | 150 ms | Hover and focus colour/shadow changes | 120–180 ms |
| `duration.standard` | 220 ms | Panels, menus, list changes, detail panel | 180–250 ms |
| `duration.question` | 280 ms | Questionnaire step transitions, hero demo scenes | 200–350 ms |
| `duration.reveal` | 550 ms | Marketing scroll reveals | 400–650 ms |

Easings: `ease.out` `[0.16, 1, 0.3, 1]` for things entering, `ease.in` `[0.4, 0, 1, 1]` for things
leaving, `ease.inOut` for symmetric moves. Springs: `spring.snappy` (selection marks, no visible
bounce) and `spring.layout` (shared-layout pills such as the results filter and hero demo tabs).
Travel distances are small on purpose: `travel.sm` 6 px, `md` 12 px, `lg` 20 px.

CSS equivalents: `css.hover` and `css.standard` for plain transitions, and the `animate-rise`
utility (globals.css) for the hero text. The hero uses CSS rather than JavaScript so it paints
before hydration; its 0.6 s duration sits inside the marketing range.

## Primitives

| Primitive | What it does |
| --- | --- |
| `Reveal` | Fades and lifts content into view once (transform/opacity only) |
| `Stagger` / `StaggerItem` | Staggered entrance for lists |
| `StepTransition` | Keyed `AnimatePresence` for one-question-at-a-time flows; direction-aware (forward slides up, back slides down) |
| `Collapse` | Height + opacity for disclosure content |
| `ProgressBar` | Width transition for real progress values only |

Other patterns: dialogs and the scholarship detail panel use `duration.standard` with a short x/y
offset; the results filter uses a `layoutId` pill; skeletons use `animate-shimmer`.

## Rules

- Animate `transform` and `opacity`. Never animate layout-affecting properties on large areas.
- No scroll hijacking: scroll-linked effects only reveal; the page always scrolls natively.
- Progress is never faked. The discovery screen only renders stages the server reports; the
  questionnaire shows stage groups, not percentages.
- Auto-advance on single-choice questions waits 180 ms so the selection visibly registers.
- The hero demo pauses on hover, focus and when off-screen, and never auto-advances with reduced motion.

## Reduced motion

`MotionConfig reducedMotion="user"` (src/components/motion-provider.tsx) disables transform
animations in Motion components when the OS asks for reduced motion; opacity changes remain.
`globals.css` collapses CSS animations and transitions to 0.01 ms. The hero demo stops auto-playing
and its typing and stage animations render in their final state. The browser test suite runs the
mobile journey with `reducedMotion: "reduce"`.
