<script setup lang="ts">
/**
 * Select Component
 *
 * @example
 * <Select v-model="value">
 *   <option value="1">Option 1</option>
 *   <option value="2">Option 2</option>
 * </Select>
 */

export interface SelectProps {
	/** Select size */
	size?: 'sm' | 'lg';
	/** Error state */
	error?: boolean;
	/** Placeholder option, shown while nothing is chosen */
	placeholder?: string;
	/** Options, rendered before any slotted options */
	options?: Array<{ value: string; label: string; disabled?: boolean }>;
	/** Model value for v-model */
	modelValue?: string;
}

withDefaults(defineProps<SelectProps>(), {
	error: false,
	options: () => [],
});

defineEmits<{
	'update:modelValue': [value: string];
}>();
</script>

<template>
	<select s-select :s-size="size" :aria-invalid="error || undefined"
		v-bind="modelValue === undefined ? {} : { value: modelValue }"
		@change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
		<option v-if="placeholder" value="" disabled :selected="!modelValue">{{ placeholder }}</option>
		<option v-for="option in options" :key="option.value" :value="option.value" :disabled="option.disabled">
			{{ option.label }}
		</option>
		<slot />
	</select>
</template>
