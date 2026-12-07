/**
 * The hand-maintained lists the consistency tests use. Each has a test that fails when an entry
 * is no longer needed. Prefer fixing the code over adding entries.
 */

/** The cascade layers, in order. src/index.css, the docs and the CLI must all use these. */
export const LAYERS = ['shift.reset', 'shift.tokens', 'shift.core', 'shift.utils'];

/** Attribute values that are the CSS default, so they need no selector of their own. */
export const DEFAULT_VALUES: Record<string, string[]> = {
	's-tooltip-pos': ['top'],
};

/**
 * Attributes with `~=` selectors where a space-separated list is still wrong. Each
 * s-show-on value hides the element outside its range, so "sm lg" hides it everywhere.
 */
export const SINGLE_TOKEN_ATTRIBUTES = ['s-show-on'];

/**
 * Bound attributes these checks can't follow, keyed by `file attribute={expression}`, with the
 * reason. Keep this short: prefer code the checks can read.
 */
export const UNCHECKED_BINDINGS: Record<string, string> = {
	'apps/docs/src/components/docs/Demo.astro s-theme={theme}':
		"theme 'split' is handled by an earlier branch, so s-theme is only light or dark",
};

/**
 * Utility classes the docs site uses that core does not define yet. Applies to the docs site
 * only, never to templates. Either add the CSS or remove the usage, then delete the entry.
 */
export const KNOWN_MISSING_CLASSES = [
	's--mt-4',
	's--mx-2',
	's-block',
	's-justify-start',
	's-not-italic',
	's-pe-4',
	's-ps-4',
	's-w-64',
];

/**
 * Deliberately wrong usage shown as a counter-example ("this does not work"), by file. Each
 * entry is the exact text, e.g. `s-flex="col wrap"`.
 */
export const COUNTER_EXAMPLES: Record<string, string[]> = {
	'AGENTS.md': [
		's-flex="col wrap"',
		's-input="error"',
		's-btn="info"',
		's-block="false"',
		's-block="true"',
	],
	'apps/docs/src/content/docs/utilities/layout.mdx': ['s-flex="col wrap"'],
};

/** Utility files documented on a page with a different name (utils/flex.css → layout.mdx). */
export const UTILITY_DOCS_PAGES: Record<string, string> = {
	flex: 'layout',
};

/** Class helpers whose arguments are class expressions: className={cn('s-p-4', className)} */
export const CLASS_HELPERS = ['cn', 'clsx', 'classNames', 'twMerge'];
