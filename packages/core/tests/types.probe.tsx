/**
 * Shift CSS - Type Probe
 *
 * Compiled by `bun run typecheck` (not run by bun test). If the React augmentation in
 * types/react.d.ts stops merging, the @ts-expect-error lines become unused and fail.
 */

import '../types/react.ts';

export const valid = (
	<div s-surface="floating" s-menu="top-end" s-truncate="2" s-theme="dark" s-focus:not-sr-only="">
		<button
			s-btn="primary"
			s-size="sm"
			s-block={Math.random() > 0.5 ? '' : undefined}
			type="button"
		/>
		<nav s-hide-on="sm lg" />
	</div>
);

// @ts-expect-error 'overlay' is not a surface variant
export const invalidValue = <div s-surface="overlay" />;

// @ts-expect-error attribute values are strings
export const invalidType = <div s-surface={42} />;

// @ts-expect-error React renders nothing for true: write s-block=""
export const presenceTrue = <button s-block={true} type="button" />;

// @ts-expect-error a bare attribute is true in JSX, which React drops
export const presenceBare = <button s-block type="button" />;

// @ts-expect-error a list would hide the element at every width
export const showOnList = <div s-show-on="sm lg" />;

// @ts-expect-error 'huge' is not a breakpoint
export const invalidBreakpoint = <div s-hide-on="sm huge" />;
