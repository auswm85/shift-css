/**
 * Shift CSS - React Type Definitions
 *
 * Module augmentation for React JSX to support Shift CSS attributes.
 *
 * Usage:
 *   Add to your tsconfig.json:
 *   {
 *     "compilerOptions": {
 *       "types": ["@shift-css/core/types/react"]
 *     }
 *   }
 *
 *   Or add a reference in a .d.ts file:
 *   /// <reference types="@shift-css/core/types/react" />
 *
 * React renders nothing for true or false on attributes it doesn't know, so presence-only
 * attributes take an empty string: <button s-block=""> or s-block={full ? '' : undefined}.
 */

import type { ShiftAttributes } from './attributes.js';

/** ShiftAttributes without true/false, which React drops */
type ShiftReactAttributes = {
	[K in keyof ShiftAttributes]?: Exclude<ShiftAttributes[K], boolean>;
};

declare module 'react' {
	// Must be named T (not _T) to merge with React's declaration; tests/types.probe.tsx checks it
	interface HTMLAttributes<T> extends ShiftReactAttributes {}
}
