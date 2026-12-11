/** Same length and line breaks, no content: keeps offsets and line numbers valid. */
export const blank = (text: string) => text.replace(/[^\n]/g, ' ');

/** CSS without comments (offsets kept). */
export const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, blank);

export const lineAt = (source: string, offset: number) =>
	source.slice(0, offset).split('\n').length;

/**
 * Index just past the quoted string or template literal that starts at `start`. With
 * `stopAtLineEnd`, an unterminated '…' or "…" ends at the line break.
 */
export function skipString(source: string, start: number, stopAtLineEnd = false): number {
	const open = source[start] as string;
	for (let i = start + 1; i < source.length; i++) {
		if (source[i] === '\\') i++;
		else if (open === '`' && source.startsWith('${', i)) i = skipBraces(source, i + 1) - 1;
		else if (source[i] === open) return i + 1;
		else if (stopAtLineEnd && open !== '`' && source[i] === '\n') return i;
	}
	return source.length;
}

/** Index just past the {…} block that starts at `start`, skipping strings inside it. */
export function skipBraces(source: string, start: number): number {
	let depth = 0;
	for (let i = start; i < source.length; i++) {
		const char = source[i] as string;
		if (char === '"' || char === "'" || char === '`') {
			i = skipString(source, i) - 1;
		} else if (char === '{') {
			depth++;
		} else if (char === '}' && --depth === 0) {
			return i + 1;
		}
	}
	return source.length;
}
