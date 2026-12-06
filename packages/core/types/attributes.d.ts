/**
 * Shift CSS - Attribute Type Definitions
 *
 * Shared type definitions for all Shift CSS attributes.
 * Used by React and Vue module augmentations.
 */

// =============================================================================
// COMPONENT ATTRIBUTES
// =============================================================================

/** Button variants */
export type ShiftButtonVariant =
	| 'primary'
	| 'secondary'
	| 'ghost'
	| 'link'
	| 'outline'
	| 'danger'
	| 'success'
	| 'warning';

/** Badge variants (a bare s-badge is the neutral default) */
export type ShiftBadgeVariant =
	| 'primary'
	| 'secondary'
	| 'accent'
	| 'success'
	| 'warning'
	| 'danger'
	| 'outline'
	| 'outline-primary'
	| 'outline-success'
	| 'outline-warning'
	| 'outline-danger';

/** Surface variants (depth and color) */
export type ShiftSurfaceVariant =
	| 'sunken'
	| 'flat'
	| 'raised'
	| 'floating'
	| 'primary'
	| 'secondary'
	| 'accent'
	| 'success'
	| 'warning'
	| 'danger';

/** Card variants */
export type ShiftCardVariant = 'flat' | 'elevated' | 'outline' | 'feature';

/** Modal position variants, set with `s-position` on `<dialog s-modal>` (default: center) */
export type ShiftModalPosition = 'top' | 'bottom' | 'left' | 'right';

/** Menu placement (default: below, aligned to start) */
export type ShiftMenuPlacement = 'end' | 'top' | 'top-end';

/** Skip link variants */
export type ShiftSkipLinkVariant = 'secondary' | 'contrast';

/** Tooltip position */
export type ShiftTooltipPosition = 'top' | 'bottom' | 'left' | 'right';

/** Prose variants (use `s-size="sm" | "lg"` for text size) */
export type ShiftProseVariant = 'full';

/**
 * @deprecated `s-input` has no value variants. Error styling comes from
 * `aria-invalid="true"` or `:invalid`; use `s-field-error` for the message.
 */
export type ShiftInputVariant = 'error' | 'success';

// =============================================================================
// SIZE ATTRIBUTES
// =============================================================================

/** Common size scale */
export type ShiftSize = 'sm' | 'lg' | 'xl';

/** Extended size scale (includes full) */
export type ShiftSizeExtended = ShiftSize | 'full';

// =============================================================================
// LAYOUT ATTRIBUTES
// =============================================================================

/** Flex direction and patterns */
export type ShiftFlexVariant =
	| 'row'
	| 'col'
	| 'row-reverse'
	| 'col-reverse'
	| 'center'
	| 'stack'
	| 'between'
	| 'end'
	| 'wrap'
	| 'nowrap';

/** Grid column counts */
export type ShiftGridColumns = '1' | '2' | '3' | '4' | '5' | '6' | '12' | 'auto-fit' | 'auto-fill';

/** Grid row counts */
export type ShiftGridRows = '1' | '2' | '3' | '4';

/** Column span */
export type ShiftColSpan = '1' | '2' | '3' | '4' | '6' | '12' | 'full';

/** Row span */
export type ShiftRowSpan = '1' | '2' | '3' | 'full';

/** Gap sizes */
export type ShiftGap = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'none';

/** Container sizes */
export type ShiftContainer = 'sm' | 'md' | 'lg' | 'xl' | 'full' | 'prose';

/** Justify content */
export type ShiftJustify = 'start' | 'end' | 'center' | 'between' | 'around' | 'evenly';

/** Align items */
export type ShiftItems = 'start' | 'end' | 'center' | 'baseline' | 'stretch';

/** Align content */
export type ShiftContent = 'start' | 'end' | 'center' | 'between' | 'around';

/** Position */
export type ShiftPosition = 'static' | 'relative' | 'absolute' | 'fixed' | 'sticky';

/** Inset */
export type ShiftInset = '0' | 'auto';

/** Display */
export type ShiftDisplay =
	| 'block'
	| 'inline'
	| 'inline-block'
	| 'contents'
	| 'inline-flex'
	| 'inline-grid';

// =============================================================================
// VISIBILITY ATTRIBUTES
// =============================================================================

/** Responsive breakpoints for hide-on / show-on */
export type ShiftBreakpoint = 'sm' | 'md' | 'lg' | 'xl';

/** One or more space-separated breakpoints for s-hide-on, e.g. "sm lg" */
export type ShiftBreakpointList =
	| ShiftBreakpoint
	| `${ShiftBreakpoint} ${ShiftBreakpoint}`
	| `${ShiftBreakpoint} ${ShiftBreakpoint} ${ShiftBreakpoint}`
	| `${ShiftBreakpoint} ${ShiftBreakpoint} ${ShiftBreakpoint} ${ShiftBreakpoint}`;

/** Color scheme override */
export type ShiftTheme = 'light' | 'dark';

/** Line clamp for truncate (presence = single line) */
export type ShiftTruncateLines = '2' | '3' | '4';

// =============================================================================
// BOOLEAN ATTRIBUTE TYPE
// =============================================================================

/** Boolean attribute type - accepts boolean or empty string for presence-only attributes */
export type ShiftBooleanAttr = boolean | '';

/** Overflow */
export type ShiftOverflow = 'auto' | 'hidden' | 'scroll' | 'visible';

/** Single-axis overflow */
export type ShiftOverflowAxis = 'auto' | 'hidden';

/** Pointer events */
export type ShiftPointer = 'none' | 'auto';

/** User select */
export type ShiftSelect = 'none' | 'text' | 'all' | 'auto';

// =============================================================================
// TOUCH & MOBILE ATTRIBUTES
// =============================================================================

/** Safe area inset directions */
export type ShiftSafeInset = 'top' | 'bottom' | 'left' | 'right' | 'x' | 'y';

/** Touch action values */
export type ShiftTouchAction = 'none' | 'pan-x' | 'pan-y' | 'pinch-zoom';

/** Tap target sizes */
export type ShiftTapTarget = 'lg' | 'xl';

// =============================================================================
// SCROLL & FUNCTION ATTRIBUTES
// =============================================================================

/** Scroll progress bar color */
export type ShiftScrollProgress = 'secondary' | 'accent' | 'gradient';

/** Scroll reveal animation */
export type ShiftScrollReveal = 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'scale';

/** Scroll parallax speed / direction */
export type ShiftScrollParallax = 'fast' | 'reverse';

/** Scroll rotate direction */
export type ShiftScrollRotate = 'reverse';

/** Dark-aware intensity */
export type ShiftDarkAware = 'subtle' | 'strong';

// =============================================================================
// COMPLETE ATTRIBUTE MAP
// =============================================================================

/**
 * All Shift CSS attributes with their value types.
 * Boolean attributes accept `true` or empty string.
 */
export interface ShiftAttributes {
	// Component attributes (with variants)
	's-btn'?: ShiftButtonVariant | ShiftBooleanAttr;
	's-badge'?: ShiftBadgeVariant | ShiftBooleanAttr;
	's-surface'?: ShiftSurfaceVariant | ShiftBooleanAttr;
	's-modal'?: ShiftBooleanAttr;
	's-menu'?: ShiftMenuPlacement | ShiftBooleanAttr;
	's-tooltip'?: string;
	's-tooltip-pos'?: ShiftTooltipPosition;
	's-prose'?: ShiftProseVariant | ShiftBooleanAttr;
	's-input'?: ShiftBooleanAttr;
	's-card'?: ShiftCardVariant | ShiftBooleanAttr;
	's-skip-link'?: ShiftSkipLinkVariant | ShiftBooleanAttr;

	// Size modifier (composable)
	's-size'?: ShiftSizeExtended;

	// Layout attributes
	's-flex'?: ShiftFlexVariant | ShiftBooleanAttr;
	's-grid'?: ShiftGridColumns | ShiftBooleanAttr;
	's-grid-rows'?: ShiftGridRows;
	's-col-span'?: ShiftColSpan;
	's-row-span'?: ShiftRowSpan;
	's-gap'?: ShiftGap | ShiftBooleanAttr;
	's-container'?: ShiftContainer | ShiftBooleanAttr;
	's-justify'?: ShiftJustify;
	's-items'?: ShiftItems;
	's-content'?: ShiftContent;
	/** CSS position, or modal side when used on `<dialog s-modal>` */
	's-position'?: ShiftPosition | ShiftModalPosition;
	's-inset'?: ShiftInset;
	's-display'?: ShiftDisplay;

	// Visibility attributes
	's-hide-on'?: ShiftBreakpointList;
	/**
	 * Single breakpoint only: each value hides the element outside its range, so a list
	 * like "sm lg" would hide it at every width.
	 */
	's-show-on'?: ShiftBreakpoint;
	's-overflow'?: ShiftOverflow;
	's-overflow-x'?: ShiftOverflowAxis;
	's-overflow-y'?: ShiftOverflowAxis;
	's-pointer'?: ShiftPointer;
	/** Select component when bare on `<select>`, otherwise user-select */
	's-select'?: ShiftSelect | ShiftBooleanAttr;

	// Boolean attributes (presence-only)
	's-block'?: ShiftBooleanAttr;
	's-bordered'?: ShiftBooleanAttr;
	's-btn-group'?: ShiftBooleanAttr;
	's-autosize'?: ShiftBooleanAttr;
	's-card-actions'?: ShiftBooleanAttr;
	's-card-body'?: ShiftBooleanAttr;
	's-card-footer'?: ShiftBooleanAttr;
	's-card-header'?: ShiftBooleanAttr;
	's-card-media'?: ShiftBooleanAttr;
	's-card-title'?: ShiftBooleanAttr;
	's-card-subtitle'?: ShiftBooleanAttr;
	's-card-icon'?: ShiftBooleanAttr;
	's-card-grid'?: ShiftBooleanAttr;
	's-card-stack'?: ShiftBooleanAttr;
	's-checkbox'?: ShiftBooleanAttr;
	's-collapse'?: ShiftBooleanAttr;
	's-danger'?: ShiftBooleanAttr;
	's-dot'?: ShiftBooleanAttr;
	's-field'?: ShiftBooleanAttr;
	's-field-label'?: ShiftBooleanAttr;
	's-field-hint'?: ShiftBooleanAttr;
	's-field-error'?: ShiftBooleanAttr;
	's-hidden'?: ShiftBooleanAttr;
	's-horizontal'?: ShiftBooleanAttr;
	's-icon'?: ShiftBooleanAttr;
	's-input-group'?: ShiftBooleanAttr;
	's-input-addon'?: ShiftBooleanAttr;
	's-interactive'?: ShiftBooleanAttr;
	's-invisible'?: ShiftBooleanAttr;
	's-isolate'?: 'auto' | ShiftBooleanAttr;
	's-link'?: ShiftBooleanAttr;
	's-loading'?: ShiftBooleanAttr;
	's-menu-divider'?: ShiftBooleanAttr;
	's-menu-item'?: ShiftBooleanAttr;
	's-menu-items'?: ShiftBooleanAttr;
	's-menu-label'?: ShiftBooleanAttr;
	's-menu-trigger'?: ShiftBooleanAttr;
	's-modal-body'?: ShiftBooleanAttr;
	's-modal-close'?: ShiftBooleanAttr;
	's-modal-footer'?: ShiftBooleanAttr;
	's-modal-header'?: ShiftBooleanAttr;
	's-not-sr-only'?: ShiftBooleanAttr;
	's-pill'?: ShiftBooleanAttr;
	's-radio'?: ShiftBooleanAttr;
	's-skip-link-group'?: ShiftBooleanAttr;
	's-sr-only'?: 'focusable' | ShiftBooleanAttr;
	's-focus:not-sr-only'?: ShiftBooleanAttr;
	's-focus-within:not-sr-only'?: ShiftBooleanAttr;
	's-toggle'?: ShiftBooleanAttr;
	's-truncate'?: ShiftTruncateLines | ShiftBooleanAttr;
	's-visible'?: ShiftBooleanAttr;

	// Touch & mobile attributes
	's-safe-inset'?: ShiftSafeInset | ShiftBooleanAttr;
	's-touch-action'?: ShiftTouchAction | ShiftBooleanAttr;
	's-tap-target'?: ShiftTapTarget | ShiftBooleanAttr;

	// Scroll-driven animation attributes
	's-scroll-progress'?: ShiftScrollProgress | ShiftBooleanAttr;
	's-scroll-reveal'?: ShiftScrollReveal | ShiftBooleanAttr;
	's-scroll-parallax'?: ShiftScrollParallax | ShiftBooleanAttr;
	's-scroll-rotate'?: ShiftScrollRotate | ShiftBooleanAttr;

	// Theme & CSS function attributes
	's-theme'?: ShiftTheme | ShiftBooleanAttr;
	's-auto-contrast'?: ShiftBooleanAttr;
	's-dark-aware'?: ShiftDarkAware | ShiftBooleanAttr;
	's-motion-safe'?: ShiftBooleanAttr;
	's-responsive-padding'?: ShiftBooleanAttr;
	's-size-aware'?: ShiftBooleanAttr;
}
