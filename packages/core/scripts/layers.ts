/** Is the whole of `code` one `@layer <layer> { … }` block? */
export function isLayerBlock(code: string, layer: string): boolean {
	const css = code.trim();
	const opening = css.match(new RegExp(`^@layer\\s+${layer.replaceAll('.', '\\.')}\\s*\\{`));
	if (!opening) return false;
	let depth = 0;
	for (let i = opening[0].length - 1; i < css.length; i++) {
		const char = css[i];
		if (char === '"' || char === "'") {
			for (i++; i < css.length && css[i] !== char; i++) if (css[i] === '\\') i++;
		} else if (css.startsWith('/*', i)) {
			i = css.indexOf('*/', i + 2);
			if (i < 0) return false;
			i++;
		} else if (char === '{') depth++;
		else if (char === '}' && --depth === 0) return i === css.length - 1;
	}
	return false;
}

/** Built to dist/ and exported besides components/ and utils/ */
export const BASE_MODULES = [
	{ name: 'reset', path: 'base/reset.css' },
	{ name: 'tokens', path: 'tokens/tokens.css' },
];
