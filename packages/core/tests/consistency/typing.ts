/**
 * Reading TypeScript types: string literal unions, aliases, and types/attributes.d.ts.
 */

import { join } from 'node:path';
import { CORE, read, stripTsComments } from './files.ts';

/** Values that are not strings. An empty string ('') means "present, no value". */
export const TRUE = '\u0001true';
export const FALSE = '\u0001false';
/** undefined or null: the attribute is left out */
export const ABSENT = '\u0001absent';
export const isMarker = (value: string) => value.startsWith('\u0001');
export const showValue = (value: string) =>
	isMarker(value) ? value.slice(1) : JSON.stringify(value);

export interface TypeUnion {
	/** String literals the type allows (not '') */
	values: string[];
	/** TRUE, FALSE, ABSENT and '' the type allows */
	markers: Set<string>;
	/** Accepts any string */
	free: boolean;
	/** Space-separated list types such as `${ShiftBreakpoint} ${ShiftBreakpoint}`: the values each allows */
	lists: string[][];
	/** Parts that could not be resolved to literals */
	unresolved: string[];
}

/** Resolve a `|`-separated type to its string literals, following `type X = …` aliases. */
export function resolveUnion(
	type: string,
	aliases: Map<string, string>,
	seen = new Set<string>()
): TypeUnion {
	const union: TypeUnion = {
		values: [],
		markers: new Set(),
		free: false,
		lists: [],
		unresolved: [],
	};
	for (const raw of type.split('|')) {
		const part = raw.trim().replace(/^\((.*)\)$/, '$1');
		if (part === '') continue;
		const literal = part.match(/^'([^']*)'$|^"([^"]*)"$/);
		if (literal) {
			const value = literal[1] ?? literal[2] ?? '';
			if (value === '') union.markers.add('');
			else union.values.push(value);
		} else if (part === 'string') {
			union.free = true;
		} else if (part === 'boolean') {
			union.markers.add(TRUE).add(FALSE);
		} else if (part === 'true' || part === 'false') {
			union.markers.add(part === 'true' ? TRUE : FALSE);
		} else if (part === 'undefined' || part === 'null') {
			union.markers.add(ABSENT);
		} else if (/^`[^`]*`$/.test(part)) {
			// A list such as `${ShiftBreakpoint} ${ShiftBreakpoint}`: each space-separated slot
			// is a literal or a ${Type} that resolves to literals. `${string}` accepts any text.
			const list: string[] = [];
			for (const slot of part.slice(1, -1).split(' ')) {
				const placeholder = slot.match(/^\$\{\s*(\w+)\s*\}$/);
				if (!placeholder && !/^[a-z0-9-]+$/.test(slot)) {
					union.unresolved.push(part);
					break;
				}
				const inner = placeholder
					? resolveUnion(placeholder[1] as string, aliases)
					: resolveUnion(`'${slot}'`, aliases);
				if (inner.lists.length > 0 || (inner.values.length === 0 && !inner.free)) {
					union.unresolved.push(part);
					break;
				}
				list.push(...inner.values);
				union.free ||= inner.free;
				union.unresolved.push(...inner.unresolved);
			}
			union.lists.push([...new Set(list)]);
		} else if (aliases.has(part) && !seen.has(part)) {
			seen.add(part);
			const inner = resolveUnion(aliases.get(part) as string, aliases, seen);
			union.values.push(...inner.values);
			for (const marker of inner.markers) union.markers.add(marker);
			union.free ||= inner.free;
			union.lists.push(...inner.lists);
			union.unresolved.push(...inner.unresolved);
		} else if (!seen.has(part)) {
			union.unresolved.push(part);
		}
	}
	return union;
}

/** `type X = …;` declarations in `code` */
export const typeAliases = (code: string) =>
	new Map(
		[...stripTsComments(code).matchAll(/(?:export\s+)?type\s+(\w+)\s*=([^;]+);/g)].map(
			(match) => [match[1] as string, match[2] as string] as const
		)
	);

export const attributesDtsPath = join(CORE, 'types/attributes.d.ts');
export const attributesDts = read(attributesDtsPath);
export const attributeAliases = typeAliases(attributesDts);

/** Names attributes.d.ts exports */
export const declaredTypes = [
	...stripTsComments(attributesDts).matchAll(/export\s+(?:type|interface)\s+(\w+)/g),
].map((match) => match[1] as string);

/** ShiftAttributes keys and the union each one allows, plus members that aren't `'s-x'?: T;` */
export function parseShiftAttributes(): { types: Map<string, TypeUnion>; problems: string[] } {
	const code = stripTsComments(attributesDts);
	const body = code.match(/export\s+interface\s+ShiftAttributes\s*\{([\s\S]*?)\n\}/)?.[1];
	const types = new Map<string, TypeUnion>();
	const problems: string[] = [];
	if (body === undefined) return { types, problems: ['ShiftAttributes interface not found'] };
	for (const raw of body.split(';')) {
		const member = raw.trim();
		if (member === '') continue;
		const match = member.match(/^'(s-[a-z0-9:-]+)'\?:\s*([\s\S]+)$/);
		if (!match) {
			problems.push(
				`ShiftAttributes: "${member.replace(/\s+/g, ' ')}" is not a quoted 's-*' attribute; every member must be one (an index signature would turn off type checking)`
			);
			continue;
		}
		if (types.has(match[1] as string))
			problems.push(`ShiftAttributes: '${match[1]}' is declared twice`);
		types.set(match[1] as string, resolveUnion(match[2] as string, attributeAliases));
	}
	return { types, problems };
}
