<script setup lang="ts">
/**
 * Surface Component
 *
 * @example
 * <Surface>Default surface</Surface>
 * <Surface variant="raised">Raised surface</Surface>
 * <Surface bordered interactive>Interactive bordered surface</Surface>
 */

export interface SurfaceProps {
	/** Surface variant (depth or color) */
	variant?: 'flat' | 'sunken' | 'raised' | 'floating' | 'primary' | 'secondary' | 'accent' | 'success' | 'warning' | 'danger';
	/** @deprecated Use `variant` */
	depth?: 'raised' | 'floating';
	/** Show border */
	bordered?: boolean;
	/** Interactive (hoverable) */
	interactive?: boolean;
}

withDefaults(defineProps<SurfaceProps>(), {
	bordered: false,
	interactive: false,
});
</script>

<template>
	<div :s-surface="variant ?? depth ?? ''" :s-bordered="bordered ? '' : undefined"
		:s-interactive="interactive ? '' : undefined">
		<slot />
	</div>
</template>
