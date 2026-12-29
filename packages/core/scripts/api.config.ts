/**
 * What scripts/generate-api.ts can't read from the CSS: the public names and descriptions of the
 * value types, and values with no selector. Attributes not named here get an inline union.
 */

export interface TypeAlias {
	/** Attributes whose values this type lists. Several must style the same values. */
	attribute?: string | string[];
	/** Only the values this file (relative to src/) styles, for an attribute shared by unrelated features */
	from?: string;
	/** A type whose values this one includes; the rest are listed after it */
	extends?: string;
	/** For `~=` attributes: the type of one token. The list allows up to one of each. */
	listOf?: string;
	/** Fixed values, for a type no attribute's values define */
	values?: string[];
	description: string;
}

/** Type names are public API: renaming or removing one is a breaking change. */
export const TYPE_ALIASES: Record<string, TypeAlias> = {
	ShiftBadgeVariant: {
		attribute: 's-badge',
		description: 'Badge variants (a bare s-badge is the neutral default)',
	},
	ShiftButtonVariant: { attribute: 's-btn', description: 'Button variants' },
	ShiftCardVariant: { attribute: 's-card', description: 'Card variants' },
	ShiftMenuPlacement: {
		attribute: 's-menu',
		description: 'Menu placement (default: below, aligned to start)',
	},
	ShiftModalPosition: {
		attribute: 's-position',
		from: 'components/modal.css',
		description:
			'Modal position variants, set with `s-position` on `<dialog s-modal>` (default: center)',
	},
	ShiftProseVariant: {
		attribute: 's-prose',
		description: 'Prose variants (use `s-size="sm" | "lg"` for text size)',
	},
	ShiftSkipLinkVariant: { attribute: 's-skip-link', description: 'Skip link variants' },
	ShiftSurfaceVariant: {
		attribute: 's-surface',
		description: 'Surface variants (depth and color)',
	},
	ShiftTooltipPosition: { attribute: 's-tooltip-pos', description: 'Tooltip position' },
	ShiftInputVariant: {
		values: ['error', 'success'],
		description:
			'@deprecated `s-input` has no value variants. Error styling comes from\n`aria-invalid="true"` or `:invalid`; use `s-field-error` for the message.',
	},

	ShiftSize: { values: ['sm', 'lg', 'xl'], description: 'Common size scale' },
	ShiftSizeExtended: {
		attribute: 's-size',
		extends: 'ShiftSize',
		description: 'Extended size scale (includes full)',
	},

	ShiftFlexVariant: {
		attribute: 's-flex',
		description: 'Flex direction and patterns. `wrap` and `nowrap` are deprecated. Use `s-wrap`.',
	},
	ShiftGridColumns: { attribute: 's-grid', description: 'Grid column counts' },
	ShiftGridRows: { attribute: 's-grid-rows', description: 'Grid row counts' },
	ShiftColSpan: { attribute: 's-col-span', description: 'Column span' },
	ShiftRowSpan: { attribute: 's-row-span', description: 'Row span' },
	ShiftGap: { attribute: 's-gap', description: 'Gap sizes' },
	ShiftContainer: { attribute: 's-container', description: 'Container sizes' },
	ShiftJustify: { attribute: 's-justify', description: 'Justify content' },
	ShiftItems: { attribute: 's-items', description: 'Align items' },
	ShiftContent: { attribute: 's-content', description: 'Align content' },
	ShiftPosition: { attribute: 's-position', from: 'utils/layout.css', description: 'Position' },
	ShiftInset: { attribute: 's-inset', description: 'Inset' },
	ShiftDisplay: { attribute: 's-display', description: 'Display' },

	ShiftBreakpoint: {
		attribute: 's-show-on',
		description: 'Responsive breakpoints for hide-on / show-on',
	},
	ShiftBreakpointList: {
		attribute: 's-hide-on',
		listOf: 'ShiftBreakpoint',
		description: 'One or more space-separated breakpoints for s-hide-on, e.g. "sm lg"',
	},
	ShiftTheme: { attribute: 's-theme', description: 'Color scheme override' },
	ShiftTruncateLines: {
		attribute: 's-truncate',
		description: 'Line clamp for truncate (presence = single line)',
	},
	ShiftOverflow: { attribute: 's-overflow', description: 'Overflow' },
	ShiftOverflowAxis: {
		attribute: ['s-overflow-x', 's-overflow-y'],
		description: 'Single-axis overflow',
	},
	ShiftPointer: { attribute: 's-pointer', description: 'Pointer events' },
	ShiftSelect: { attribute: 's-select', from: 'utils/visibility.css', description: 'User select' },

	ShiftSafeInset: { attribute: 's-safe-inset', description: 'Safe area inset directions' },
	ShiftTouchAction: { attribute: 's-touch-action', description: 'Touch action values' },
	ShiftTapTarget: { attribute: 's-tap-target', description: 'Tap target sizes' },

	ShiftScrollProgress: { attribute: 's-scroll-progress', description: 'Scroll progress bar color' },
	ShiftScrollReveal: { attribute: 's-scroll-reveal', description: 'Scroll reveal animation' },
	ShiftScrollParallax: {
		attribute: 's-scroll-parallax',
		description: 'Scroll parallax speed / direction',
	},
	ShiftScrollRotate: { attribute: 's-scroll-rotate', description: 'Scroll rotate direction' },
	ShiftDarkAware: { attribute: 's-dark-aware', description: 'Dark-aware intensity' },
};

/** JSDoc for ShiftAttributes members, where the type alone doesn't say enough */
export const ATTRIBUTE_DOCS: Record<string, string> = {
	's-position': 'CSS position, or modal side when used on `<dialog s-modal>`',
	's-show-on':
		'Single breakpoint only: each value hides the element outside its range, so a list\nlike "sm lg" would hide it at every width.',
	's-select': 'Select component when bare on `<select>`, otherwise user-select',
};

/** Attribute values that are the CSS default, so they need no selector of their own. */
export const DEFAULT_VALUES: Record<string, string[]> = {
	's-tooltip-pos': ['top'],
};

/**
 * Attributes with `~=` selectors where a space-separated list is still wrong. Each
 * s-show-on value hides the element outside its range, so "sm lg" hides it everywhere.
 */
export const SINGLE_TOKEN_ATTRIBUTES = ['s-show-on'];
