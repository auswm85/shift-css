/**
 * Shift CSS - Vue Type Definitions
 *
 * Module augmentation for Vue 3 templates to support Shift CSS attributes.
 * Works with Volar (Vue Language Tools) for template type checking.
 *
 * Usage:
 *   Add to your tsconfig.json:
 *   {
 *     "compilerOptions": {
 *       "types": ["@shift-css/core/types/vue"]
 *     }
 *   }
 *
 *   Or add a reference in a .d.ts file:
 *   /// <reference types="@shift-css/core/types/vue" />
 */

import type { ShiftAttributes } from './attributes.js';

/**
 * ShiftAttributes without true and false: Vue renders :s-block="false" as s-block="false",
 * which [s-block] still matches, and true as s-block="true", which misses [s-x=""] rules.
 * Use :s-block="full ? '' : undefined".
 */
type ShiftVueAttributes = {
	[K in keyof ShiftAttributes]?: Exclude<ShiftAttributes[K], boolean>;
};

// Augment Vue's global component props
declare module 'vue' {
	interface ComponentCustomProps extends ShiftVueAttributes {}
}

// Augment 'vue' (which re-exports @vue/runtime-dom's HTMLAttributes) for template type
// checking. Augmenting '@vue/runtime-dom' directly does nothing when that package can't be
// resolved from the user's project (pnpm, Bun isolated installs).
declare module 'vue' {
	interface HTMLAttributes extends ShiftVueAttributes {}
}
