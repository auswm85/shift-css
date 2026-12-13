/**
 * registry/registry.json, and the CSS that can style an element of each component.
 */

import { join } from 'node:path';
import { allValues, type CssApi, componentCss, components, parseCss, sharedCss } from './css.ts';
import { CORE, read, SRC } from './files.ts';

export interface RegistryEntry {
	name: string;
	description: string;
	files: { css: string };
	attributes: string[];
	registryDependencies: string[];
	customizationPoints?: string[];
}

export const registryPath = join(CORE, 'registry/registry.json');
export const registry = JSON.parse(read(registryPath));
export const entries: Record<string, RegistryEntry> = registry.components ?? {};
export const templates: Record<string, Record<string, string>> = registry.templates ?? {};

/** A component's registryDependencies, followed transitively (as the CLI installs them). */
export function dependencyClosure(name: string, without?: string): string[] {
	const found = new Set<string>();
	const visit = (current: string) => {
		for (const dep of entries[current]?.registryDependencies ?? []) {
			if (dep !== name && dep !== without && !found.has(dep) && entries[dep]) {
				found.add(dep);
				visit(dep);
			}
		}
	};
	visit(name);
	return [...found];
}

const scopes = new Map<string, CssApi>();

/** The CSS that can style an element using these components: theirs, their dependencies', shared CSS. */
export function scopeOf(names: string[], without?: string): CssApi {
	const all = [
		...new Set(names.flatMap((name) => [name, ...dependencyClosure(name, without)])),
	].sort();
	const key = all.join(' ');
	let scope = scopes.get(key);
	if (!scope) {
		const own = all
			.map((name) => entries[name]?.files.css)
			.filter((css): css is string => css !== undefined)
			.map((css) => join(SRC, css));
		scope = parseCss([...own, ...sharedCss]);
		// An attribute the component styles means what the component says on its elements:
		// <dialog s-modal s-position="sticky"> is not a modal position, even though the
		// position utility styles "sticky"
		for (const [attribute, values] of parseCss(own).attributes)
			scope.attributes.set(attribute, values);
		scopes.set(key, scope);
	}
	return scope;
}

/** Attributes only one component's CSS uses: seeing one on an element means that component. */
export const componentMarkers = (() => {
	const shared = parseCss(sharedCss).attributes;
	const owners = new Map<string, string[]>();
	for (const name of components) {
		for (const attribute of parseCss([componentCss(name)]).attributes.keys()) {
			owners.set(attribute, [...(owners.get(attribute) ?? []), name]);
		}
	}
	const markers = new Map<string, string>();
	for (const [attribute, names] of owners) {
		if (names.length === 1 && !shared.has(attribute)) markers.set(attribute, names[0] as string);
	}
	// A component's main attribute (first in the registry) marks it too: s-surface is also
	// styled by card.css, but on its own it means the surface component
	for (const [name, entry] of Object.entries(entries)) {
		const main = entry.attributes[0];
		if (main && !markers.has(main)) markers.set(main, name);
	}
	return markers;
})();

const sharedApi = parseCss(sharedCss);

/**
 * The components an element uses, from its marker attributes. A marker with a value only
 * shared CSS styles is the utility, not the component: <p s-select="none"> is user-select,
 * <select s-select> is the select component.
 */
export function componentsOn(attributes: { name: string; literal?: string }[]): string[] {
	const found: string[] = [];
	for (const attribute of attributes) {
		const component = componentMarkers.get(attribute.name);
		if (!component) continue;
		const value = attribute.literal ?? '';
		const sharedValues = sharedApi.attributes.get(attribute.name);
		const isUtility =
			value !== '' &&
			sharedValues !== undefined &&
			(sharedValues.exact.has(value) || sharedValues.tokens.has(value)) &&
			!allValues(parseCss([componentCss(component)]).attributes.get(attribute.name) ?? EMPTY).has(
				value
			);
		if (!isUtility) found.push(component);
	}
	return found;
}

const EMPTY = {
	exact: new Set<string>(),
	tokens: new Set<string>(),
	bare: false,
	emptyOnly: false,
	elements: new Map(),
};
