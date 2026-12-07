import { createApp, h } from 'vue';
import Select from '../../../../templates/vue/Select.vue';

const components = { Select };

/** A slotted child: tag, attributes, text */
export type Child = [tag: string, attributes: Record<string, string>, text: string];

/** Mounts a template into a new element in #root */
function mount(
	name: keyof typeof components,
	props: Record<string, unknown>,
	children: Child[] = []
): void {
	const host = document.createElement('div');
	document.getElementById('root')?.append(host);
	const slot =
		children.length > 0
			? () => children.map(([tag, attributes, text]) => h(tag, attributes, text))
			: undefined;
	createApp({ render: () => h(components[name], props, slot) }).mount(host);
}

declare global {
	interface Window {
		mount: typeof mount;
	}
}

window.mount = mount;
