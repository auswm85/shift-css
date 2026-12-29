# AGENTS.md

Guidance for AI coding agents (and humans) working in this repo. Human contributor docs live in
[CONTRIBUTING.md](CONTRIBUTING.md).

Shift CSS is a zero-runtime, OKLCH-native CSS framework. Components are styled through `s-*`
HTML attributes (`<button s-btn="primary">`), utilities through `.s-*` classes, everything sits in
CSS cascade layers, and theming uses native `light-dark()`. There is no JavaScript runtime.

## Before you finish

```bash
bun run check   # lint, typecheck, build, unit + consistency tests, 15KB bundle budget
```

Run it before calling a change done. It takes a few seconds. Browser tests are separate (see Testing).

## Layout

| Path | What it is |
| :--- | :--- |
| `packages/core/src/` | **Source of truth.** CSS for `base/`, `components/`, `utils/`, wired together in `index.css` |
| `packages/core/tokens/*.json` | Design tokens → generated into `src/tokens/tokens.css` |
| `packages/core/scripts/` | `build.ts` (Lightning CSS bundling), `generate-colors.ts` (tokens), `generate-api.ts` + `api.config.ts` (types, registry attributes, exports), `check-size.ts` |
| `packages/core/types/` | Published TS types for `s-*` attributes (`attributes.d.ts`) + React/Vue augmentations |
| `packages/core/registry/` | `registry.json`: component metadata used by the CLI (`shift-css add`) |
| `packages/core/templates/` | Astro, React and Vue wrappers the CLI copies into user projects |
| `packages/core/tests/` | `*.test.ts` unit tests (bun), `consistency/` readers for the consistency test, `e2e/` Playwright visual/a11y/contrast tests |
| `packages/cli/` | `@shift-css/cli` (`init`, `add`, `types`); `tests/` checks the stylesheet `init` writes and the docs that show it |
| `apps/docs/` | Astro docs site (getshiftcss.com); pages in `src/content/docs/**.mdx` |
| `docs/selector-spec.md` | Original design spec. It can lag behind the CSS; trust the CSS and types |

**Generated, do not edit:** `packages/core/src/tokens/tokens.css` (edit `tokens/*.json`, then
`cd packages/core && bun run build:tokens`), `dist/`, `CHANGELOG.md` files and package versions
(Release Please owns those). `bun run build` also writes, from the CSS and
`scripts/api.config.ts`: `types/attributes.d.ts`, `types/index.d.ts`, the `attributes` lists in
`registry/registry.json` and the `exports` in `packages/core/package.json`. Commit them; CI fails
when a build changes them.

## One component, many files

A component is described in several places, and `packages/core/tests/consistency.test.ts`
fails, naming the file to fix, when they disagree with the CSS. Its readers are in
`tests/consistency/`, and the few hand-kept exception lists in `tests/consistency/lists.ts` (each
fails when an entry is no longer needed). Adding component `foo`:

1. `packages/core/src/components/foo.css`, styles inside `:where()` for low specificity
2. `packages/core/src/index.css`: `@import "./components/foo.css" layer(shift.core);`
3. `bun run build`: writes the export, the registry entry's `attributes` and the
   `ShiftAttributes` types. Fill in the new entry's `description` (and `category`,
   `customizationPoints`, `registryDependencies`) in `packages/core/registry/registry.json`, and
   add its `templates`
4. `packages/core/scripts/api.config.ts`: a public name and description for each value type
   users import (`ShiftFooVariant`); without one, ShiftAttributes uses an inline union. Space-
   separated (`~=`) attributes need a list type there; the build says so
5. `packages/core/templates/{astro,react,vue}/Foo.*`: the same props, values and defaults in
   all three, offering every value `foo.css` styles
6. `apps/docs/src/content/docs/components/foo.mdx` and `apps/docs/src/data/navigation.ts`, which
   must mention every `s-foo*` attribute
7. Markup in `packages/core/tests/e2e/fixtures/components.html` plus a case in
   `components.visual.ts`. Only button, card, input, skip-link and surface are covered today.

Adding a value (e.g. `s-btn="info"`) means: the CSS selector, `bun run build` (types and registry
follow), and templates/docs that list variants. Removing one means the same in reverse.

## Conventions

- Components: attribute selectors (`[s-card]`, `[s-card="flat"]`). Utilities: classes (`.s-mt-4`).
  Some utilities are attributes too (`s-flex`, `s-grid`, `s-gap`, `s-truncate`, `s-sr-only`).
- Component-internal custom properties use `--_` and the component's name (`--_btn-bg`); public
  tokens use `--s-`. Docs may only name properties core defines or reads, and may only set a
  `--_` property on the component that reads it.
- Seed hues users override are `--shift-hue-{primary,secondary,accent,neutral,success,warning,danger}`
  (not `--s-hue-*`).
- Never use `!important`; user CSS wins because all framework CSS is layered
  (`shift.reset` → `shift.tokens` → `shift.core` → `shift.utils`).
- Use tokens, not raw values (`var(--s-space-4)`, not `1rem`).
- New CSS features need a fallback first, then the enhancement in `@supports`.
  Targets: Chrome 131+, Firefox 133+, Safari 18+.
- Label form controls with `for`/`id`; give `<img>` `width` and `height`; warning backgrounds
  need dark text (`--s-warning-950` on `--s-warning-500`).
- TypeScript: tabs, single quotes, ES5 trailing commas, no `any`. JSON: 2 spaces. Biome does not
  lint CSS. `bun run lint:fix` formats.
- Comments: only where the code can't say it, e.g. a non-obvious reason, constraint or browser
  quirk. Don't restate what the code or a name already says, narrate history ("used to",
  "fixed", "renamed"), or mention reviews and issues; that belongs in commits and PRs. Keep
  JSDoc on template props and public types short: it shows in editor tooltips.

## Gotchas

- **Bundle budget**: gzipped `dist/shift.min.css` must stay under 15KB and is about 14.2KB now.
  `bun run check` prints the remaining room. Check it before adding CSS.
- **Shared attribute names**: `s-select` is the select component when bare on `<select>`, and a
  `user-select` utility with a value (`s-select="none"`). `s-position` is CSS `position`, or the
  modal side when used on `<dialog s-modal>`.
- **Tooltip**: the text is the attribute value, `s-tooltip="Save"`; position is `s-tooltip-pos`.
- **Exact vs token values**: `[s-flex="col"]` matches only the whole value, so `s-flex="col wrap"`
  is not a column. Wrap with `s-wrap` (`s-flex="col" s-wrap`); `s-flex="wrap"` and
  `s-flex="nowrap"` are deprecated. Space-separated lists only work for `~=` selectors
  (`s-hide-on="sm lg"`). Exception: `s-show-on` takes one breakpoint, because a list hides the
  element at every width. The consistency test enforces this.
- **Presence-only attributes take no value**: `<input s-input>`, not `s-input="error"` (it
  matches `[s-input]` but nothing styles the value). Only attributes the CSS reads with `attr()`
  (`s-tooltip`) take free text, and only those may be typed `string`.
- **Default values** (`s-tooltip-pos="top"`, centered modal) have no selector. Templates should
  omit the attribute for them. Declare real defaults in `DEFAULT_VALUES` in
  `tests/consistency/lists.ts`.
- **Never bind `true` or `false` to an `s-*` attribute**: React drops both on attributes it
  doesn't know, so `<button s-btn s-block>` in JSX renders no `s-block`. Vue and Astro write
  `s-block="true"` and `s-block="false"`: `[s-block]` still matches `"false"`, and `"true"`
  misses `[s-badge=""]`-style rules. Write `s-block=""`, or `s-block={full ? '' : undefined}`. The React
  and Vue types reject booleans, and the consistency test checks templates and docs code fences
  (` ```tsx `, ` ```vue `) the same way.
- **Types are easy to break silently**: an augmentation that doesn't merge, or a typo in a
  `.d.ts`, raises no error by default. `bun run typecheck` compiles `types/` with
  `tsconfig.types.json` (`skipLibCheck: false`) and the probes `tests/types.probe.tsx` (React)
  and `tests/types.vue.probe.ts` (Vue), which fail if the augmentations stop applying. Keep
  `interface HTMLAttributes<T>` named `T`, augment `'vue'` (not `'@vue/runtime-dom'`, which
  pnpm and Bun installs can't resolve), and keep `.js` extensions on relative imports.
- **Template bindings are checked too**: `s-badge={variant}` is checked against the prop's type
  (string literal unions, local aliases, `props.` prefixes, `??`/`||`, and ternaries on
  `prop === 'value'`, narrowed per branch), including the prop's default. Bound classes are
  followed through strings, template literals, ternaries, `&&`/`||`/`??`, arrays, `{ 'class':
  cond }` objects and `const`s; the user's `class`/`className` prop passes through. Anything
  else fails, and so does a class built at runtime (`s-p-${size}`). If the check can't read a
  binding it fails; rewrite it so it can, or as a last resort list it in `UNCHECKED_BINDINGS`
  with the reason.
- **Docs pages that use classes core lacks** are listed in `KNOWN_MISSING_CLASSES`. Do not add
  to it to make a test pass; fix the CSS or the docs.
- **Docs are checked beyond markup**: selectors (`[s-btn="primary"]`), attribute values in prose
  and tables (`s-flex="col"`), inline code (`` `.s-p-4` ``), import paths
  (`@shift-css/core/utils/flex`) and CDN URLs, layer names (`shift.core`),
  token tables (`` | `--s-text-sm` | 0.8125rem | 0.875rem | ``) against `tokens.css`, and the
  navigation. A deliberately wrong example ("this does not work") goes in `COUNTER_EXAMPLES`.

## Testing

```bash
bun run test                                  # unit + consistency (packages/core), then CLI tests
cd packages/core && bun run test:a11y         # axe accessibility (Playwright)
cd packages/core && bun run test:contrast     # color contrast (Playwright)
cd packages/core && bun run test:render       # templates mounted in a browser (Playwright)
bun run test:docker                           # visual regression, the only reliable way
bun run test:docker:update                    # regenerate visual snapshots
```

Only Linux Chrome visual snapshots are committed. Running `test:visual` or updating snapshots on
macOS produces snapshots that CI ignores, so use the Docker commands.

## Commits and releases

Conventional commits with the package as scope: `fix(core): …` (patch), `feat(cli): …` (minor),
`feat(core)!: …` (major), `docs: …`, `chore: …`, `test(core): …`. Release Please opens the release
PR from these; packages are versioned independently. Do not bump versions or edit changelogs.
