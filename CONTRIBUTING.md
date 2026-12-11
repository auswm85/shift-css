# Contributing to Shift CSS

Thank you for your interest in contributing to Shift CSS! This document provides guidelines and information for contributors.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Code Style](#code-style)
- [Commit Messages](#commit-messages)
- [Pull Request Process](#pull-request-process)
- [Testing](#testing)
- [Release Process](#release-process)
- [Getting Help](#getting-help)

## Code of Conduct

By participating in this project, you agree to maintain a respectful and inclusive environment. We expect all contributors to:

- Use welcoming and inclusive language
- Be respectful of differing viewpoints and experiences
- Gracefully accept constructive criticism
- Focus on what is best for the community
- Show empathy towards other community members

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) v1.0 or higher
- [Node.js](https://nodejs.org/) v22 or higher
- A modern browser for testing (Chrome 131+, Firefox 133+, or Safari 18+)

### Quick Setup

```bash
# Clone the repository
git clone https://github.com/auswm85/shift-css.git
cd shift-css

# Install dependencies
bun install

# Build the framework
bun run build

# Start development mode
bun run dev
```

## Development Setup

### Install Dependencies

```bash
bun install
```

This installs dependencies for both the core package and documentation site.

### Build Commands

```bash
# Full build (tokens + CSS bundle)
bun run build

# Generate tokens only
cd packages/core && bun run build:tokens

# Development with watch mode
bun run dev

# Build documentation site
bun run docs:build
```

### Development Server

```bash
# Start docs dev server (includes live framework preview)
bun run docs:dev
```

The documentation site at `http://localhost:4321` serves as the primary development environment, showcasing all components and utilities.

## Project Structure

```
shift-css/
├── packages/
│   ├── core/                    # @shift-css/core package
│   │   ├── src/
│   │   │   ├── index.css        # Layer orchestration entry
│   │   │   ├── base/reset.css   # Browser reset, fluid typography
│   │   │   ├── tokens/tokens.css  # Generated from tokens/*.json (do not edit)
│   │   │   ├── components/      # badge, button, card, input, menu, modal, prose,
│   │   │   │                    # select, skip-link, surface, tooltip
│   │   │   └── utils/           # flex, functions, layout, scroll, spacing,
│   │   │                        # touch, typography, visibility
│   │   ├── tokens/              # Token definitions (colors, semantic, spacing JSON)
│   │   ├── scripts/             # build.ts, generate-colors.ts, generate-api.ts, check-size.ts
│   │   ├── types/               # Published TypeScript types for s-* attributes
│   │   ├── registry/            # Component registry used by the CLI
│   │   ├── templates/           # Astro, React and Vue component wrappers
│   │   ├── tests/               # Unit, consistency and Playwright e2e tests
│   │   └── dist/                # Built output
│   └── cli/                     # @shift-css/cli package
├── apps/
│   └── docs/                    # Astro documentation site
├── biome.json                   # Linter/formatter config
├── release-please-config.json   # Release configuration
└── package.json                 # Root workspace config
```

## Development Workflow

### 1. Create a Branch

```bash
git checkout -b feature/your-feature-name
# or
git checkout -b fix/your-bug-fix
```

Branch naming conventions:

- `feature/` - New features or components
- `fix/` - Bug fixes
- `docs/` - Documentation changes
- `refactor/` - Code refactoring
- `test/` - Test additions or modifications

### 2. Make Your Changes

#### Adding a New Component

A component touches the CSS, `src/index.css`, the registry, three framework templates and the
docs; `bun run build` generates its package export, registry attributes and types from the CSS.
Follow the checklist in
[AGENTS.md](AGENTS.md#one-component-many-files); `bun run test` fails and names anything you missed.

#### Modifying Tokens

1. Edit the appropriate JSON file in `packages/core/tokens/`
2. Run `bun run build:tokens` to regenerate CSS
3. Verify changes in the documentation site
4. Update visual regression snapshots if needed

#### Adding Utilities

1. Create or modify CSS in `packages/core/src/utils/`
2. Follow the existing naming pattern (`s-` prefix)
3. Add documentation in `apps/docs/src/content/docs/utilities/`

### 3. Test Your Changes

```bash
# Everything CI checks except browser tests: lint, typecheck, build, unit tests, bundle size
bun run check

# Browser test suites (from packages/core)
cd packages/core
bun run test:e2e         # All Playwright projects
bun run test:a11y        # Accessibility
bun run test:contrast    # Color contrast
bun run test:render      # Templates mounted in a browser

# Visual regression: run in Docker (from the repo root) so snapshots match CI
bun run test:docker
```

### 4. Lint and Format

```bash
# Check for issues
bun run lint

# Auto-fix issues
bun run lint:fix

# Format code
bun run format
```

### 5. Write Conventional Commits

Releases are generated from commit messages, so use the format in
[Commit Messages](#commit-messages) with the package as scope, e.g. `fix(core): …` or
`feat(cli): …`. There is no separate changeset step.

## Code Style

### CSS Guidelines

#### Naming Conventions

- **Components**: Use attribute selectors with `s-` prefix

  ```css
  [s-btn] {
  }
  [s-btn="primary"] {
  }
  ```

- **Utilities**: Use class selectors with `s-` prefix

  ```css
  .s-flex {
  }
  .s-m-4 {
  }
  ```

- **Internal properties**: Use `--_` prefix for component-scoped variables
  ```css
  [s-btn] {
    --_btn-bg: var(--s-primary-600);
  }
  ```

#### Layer Organization

All CSS must be wrapped in appropriate layers:

```css
@layer shift.core {
  /* Component styles */
}

@layer shift.utils {
  /* Utility styles */
}
```

#### Token Usage

Always use design tokens instead of hardcoded values:

```css
/* Good */
padding: var(--s-space-4);
color: var(--s-text-primary);
border-radius: var(--s-radius-md);

/* Avoid */
padding: 1rem;
color: #333;
border-radius: 6px;
```

#### Progressive Enhancement

For cutting-edge features, provide fallbacks:

```css
[s-btn] {
  /* Fallback first */
  color: var(--_btn-text);

  /* Enhancement */
  @supports (color: contrast-color(black)) {
    color: contrast-color(var(--_btn-bg));
  }
}
```

### TypeScript Guidelines

- Use strict TypeScript
- Prefer `const` over `let`
- Use meaningful variable names
- Add JSDoc comments for public functions

### JSON Token Guidelines

- Use descriptive names
- Group related tokens
- Document the purpose of each scale
- Maintain consistent structure

## Commit Messages

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): description

[optional body]

[optional footer]
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: CSS/formatting changes (no logic change)
- `refactor`: Code refactoring
- `test`: Test additions or modifications
- `chore`: Build process or tooling changes
- `perf`: Performance improvements

### Examples

```
feat(button): add outline variant

fix(surface): correct auto-contrast calculation for dark backgrounds

docs(readme): add customization examples

style(tokens): reorganize color scale comments

refactor(build): simplify token generation pipeline

test(visual): add snapshot tests for card component

chore(deps): update lightning-css to v1.28
```

## Pull Request Process

### Before Submitting

1. **Run the checks**: `bun run check`
2. **Update documentation** if needed
3. **Use conventional commits** with a package scope (they drive the changelog)
4. **Update snapshots** if visual changes are intentional (in Docker, so they match CI):
   ```bash
   bun run test:docker:update
   ```

### PR Title

Follow the commit message format:

```
feat(component): add new feature description
```

### PR Description

Include:

- **Summary**: What does this PR do?
- **Motivation**: Why is this change needed?
- **Changes**: List of specific changes
- **Testing**: How was this tested?
- **Screenshots**: For visual changes

### Review Process

1. A maintainer will review your PR
2. Address any requested changes
3. Once approved, a maintainer will merge
4. Your changes will be included in the next release

## Testing

### Test Structure

```
packages/core/tests/
├── e2e/
│   ├── accessibility.a11y.ts    # WCAG compliance
│   ├── contrast.contrast.ts     # Color contrast
│   ├── components.visual.ts     # Component visuals
│   └── fixtures/                # Test HTML files
├── utils.test.ts                # Utility functions
├── generator.test.ts            # Token generation
├── consistency.test.ts          # CSS vs generated files, registry, templates and docs
├── generate-api.test.ts         # types, registry attributes and exports generator
└── types.probe.tsx              # Compiled by `bun run typecheck` to check the React types
```

### Running Tests

```bash
# Unit and consistency tests (from the repo root)
bun run test

# The rest run from packages/core
cd packages/core

# Visual regression (Chrome)
bun run test:visual

# All visual tests (Chrome, Firefox, Mobile)
bun run test:visual:all

# Accessibility tests
bun run test:a11y

# Contrast validation
bun run test:contrast

# Templates mounted in a browser
bun run test:render
```

Only Linux Chrome snapshots are committed. To compare against or regenerate them, use
`bun run test:docker` / `bun run test:docker:update` from the repo root.

### Writing Tests

#### Visual Tests

```typescript
// tests/e2e/components.visual.ts: pages are served from tests/e2e/fixtures/
test("buttons section - light mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/components.html");
  await expect(page.getByTestId("buttons-section")).toHaveScreenshot("buttons-light.png");
});
```

#### Accessibility Tests

```typescript
test("component is accessible", async ({ page }) => {
  await page.goto("/fixtures/component.html");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
```

### Test Requirements

- All new components must have visual regression tests
- All interactive components must have accessibility tests
- Contrast tests for any new color combinations
- Unit tests for utility functions

## Release Process

Releases are managed by [Release Please](https://github.com/googleapis/release-please) from
conventional commits. `@shift-css/core` and `@shift-css/cli` are versioned independently.

### Creating a Release (Maintainers)

1. Run the **Release Please** workflow from the Actions tab (it also runs on pushes to `main`
   that touch a package).
2. Review the release PR it opens: version bump and generated `CHANGELOG.md`.
3. Merge it. Tags are created and the package is published to npm with provenance.

Do not bump versions or edit changelogs by hand.

### Versioning

- **Patch** (0.0.X): Bug fixes, documentation
- **Minor** (0.X.0): New features, components, utilities
- **Major** (X.0.0): Breaking changes

## Getting Help

- **Questions**: Open a [Discussion](https://github.com/auswm85/shift-css/discussions)
- **Bugs**: Open an [Issue](https://github.com/auswm85/shift-css/issues)
- **Security**: Report via [GitHub Security Advisories](https://github.com/auswm85/shift-css/security/advisories)

### Resources

- [Documentation](https://getshiftcss.com)
- [OKLCH Color Space](https://oklch.com/)
- [CSS Cascade Layers](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer)
- [Lightning CSS](https://lightningcss.dev/)

---

Thank you for contributing to Shift CSS!
