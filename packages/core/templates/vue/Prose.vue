<script setup lang="ts">
/**
 * Prose Component
 *
 * @example
 * <Prose>
 *   <h1>Article Title</h1>
 *   <p>Long form content...</p>
 * </Prose>
 */

export interface ProseProps {
	/** Prose size */
	size?: 'sm' | 'lg';
	/** Remove the reading-width limit */
	full?: boolean;
}

withDefaults(defineProps<ProseProps>(), {
	full: false,
});
</script>

<template>
	<div :s-prose="full ? 'full' : ''" :s-size="size">
		<slot />
	</div>
</template>
