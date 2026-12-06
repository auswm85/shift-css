import { forwardRef, type HTMLAttributes } from 'react';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
	/** Badge variant */
	variant?:
		| 'default'
		| 'primary'
		| 'secondary'
		| 'success'
		| 'warning'
		| 'danger'
		| 'accent'
		| 'outline'
		| 'outline-primary'
		| 'outline-success'
		| 'outline-warning'
		| 'outline-danger';
	/** Badge size */
	size?: 'sm' | 'lg';
	/** Pill shape (fully rounded) */
	pill?: boolean;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
	({ variant = 'default', size, pill = false, children, ...rest }, ref) => {
		return (
			<span
				ref={ref}
				s-badge={variant === 'default' ? '' : variant}
				s-size={size}
				s-pill={pill ? '' : undefined}
				{...rest}
			>
				{children}
			</span>
		);
	}
);

Badge.displayName = 'Badge';
