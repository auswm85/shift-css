<script setup lang="ts">
/**
 * Badge Component
 *
 * @example
 * <Badge>Default</Badge>
 * <Badge variant="success">Success</Badge>
 * <Badge variant="danger" size="sm" pill>Small Danger</Badge>
 */

export interface BadgeProps {
	/** Badge variant */
	variant?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'accent' | 'outline' | 'outline-primary' | 'outline-success' | 'outline-warning' | 'outline-danger';
	/** Badge size */
	size?: 'sm' | 'lg';
	/** Pill shape (fully rounded) */
	pill?: boolean;
}

withDefaults(defineProps<BadgeProps>(), {
	variant: 'default',
	pill: false,
});
</script>

<template>
	<span :s-badge="variant === 'default' ? '' : variant" :s-size="size" :s-pill="pill ? '' : undefined">
		<slot />
	</span>
</template>
