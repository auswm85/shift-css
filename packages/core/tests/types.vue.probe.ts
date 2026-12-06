/**
 * Shift CSS - Vue Type Probe
 *
 * Compiled by `bun run typecheck` (not run by bun test). Fails if the Vue augmentation in
 * types/vue.d.ts stops applying or stops restricting values.
 */

import type { HTMLAttributes, IntrinsicElementAttributes } from 'vue';
import '../types/vue.ts';

// Valid cases first: if the augmentation stops applying these fail, while the
// expect-error cases below would still pass (an unknown property is also an error)

export const valid: HTMLAttributes = {
	's-surface': 'floating',
	's-hide-on': 'sm lg',
	's-block': '',
};

// @ts-expect-error Vue renders true as s-loading="true", which misses [s-x=""] rules
export const presenceTrue: HTMLAttributes = { 's-loading': true };

// @ts-expect-error Vue renders false as s-block="false", which [s-block] still matches
export const presenceFalse: HTMLAttributes = { 's-block': false };

// @ts-expect-error 'overlay' is not a surface variant
export const invalidValue: HTMLAttributes = { 's-surface': 'overlay' };

// @ts-expect-error a list would hide the element at every width
export const showOnList: HTMLAttributes = { 's-show-on': 'sm lg' };

// What Vue template type checking uses for <div>, not just the exported interface
export const divValid: IntrinsicElementAttributes['div'] = { 's-surface': 'floating' };

// @ts-expect-error 'overlay' is not a surface variant
export const divAttributes: IntrinsicElementAttributes['div'] = { 's-surface': 'overlay' };
