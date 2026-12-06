<script setup lang="ts">
/**
 * Menu Component
 *
 * Dropdown menu on native <details>: the label opens it, the default slot holds its items.
 * Put richer trigger content in the "trigger" slot.
 *
 * @example
 * <Menu label="Options ▾">
 *   <button s-menu-item>Edit</button>
 *   <hr s-menu-divider />
 *   <button s-menu-item s-danger>Delete</button>
 * </Menu>
 * <Menu label="More" position="top-end">…</Menu>
 */

export interface MenuProps {
	/** What the trigger shows */
	label: string;
	/** Where the menu opens, relative to its trigger (default: below, start-aligned) */
	position?: 'end' | 'top' | 'top-end';
}

defineProps<MenuProps>();
</script>

<template>
	<details :s-menu="position ?? ''">
		<summary s-menu-trigger aria-haspopup="menu"><slot name="trigger">{{ label }}</slot></summary>
		<div s-menu-items role="menu">
			<slot />
		</div>
	</details>
</template>
