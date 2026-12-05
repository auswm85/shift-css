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
 */

import type { ShiftAttributes } from './attributes.js';

declare module 'react' {
	// Must be named T (not _T) to merge with React's declaration; tests/types.probe.tsx checks it
	interface HTMLAttributes<T> extends ShiftAttributes {}
}
