import { forwardRef, type SelectHTMLAttributes } from 'react';

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
	/** Select size */
	size?: 'sm' | 'lg';
	/** Error state */
	error?: boolean;
	/** Placeholder option, shown while nothing is chosen */
	placeholder?: string;
	/** Options, rendered before any option children */
	options?: Array<{ value: string; label: string; disabled?: boolean }>;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
	({ size, error = false, placeholder, options = [], children, ...rest }, ref) => {
		// Uncontrolled, a select skips the disabled placeholder and picks the first option
		const showPlaceholder =
			placeholder !== undefined &&
			rest.value === undefined &&
			rest.defaultValue === undefined &&
			!rest.multiple;
		return (
			<select
				ref={ref}
				s-select=""
				s-size={size}
				aria-invalid={error || undefined}
				{...rest}
				defaultValue={showPlaceholder ? '' : rest.defaultValue}
			>
				{placeholder && (
					<option value="" disabled>
						{placeholder}
					</option>
				)}
				{options.map((option) => (
					<option key={option.value} value={option.value} disabled={option.disabled}>
						{option.label}
					</option>
				))}
				{children}
			</select>
		);
	}
);

Select.displayName = 'Select';
