import { forwardRef, type HTMLAttributes } from 'react';

export interface ProseProps extends HTMLAttributes<HTMLDivElement> {
	/** Prose size */
	size?: 'sm' | 'lg';
	/** Remove the reading-width limit */
	full?: boolean;
}

export const Prose = forwardRef<HTMLDivElement, ProseProps>(
	({ size, full = false, children, ...rest }, ref) => {
		return (
			<div ref={ref} s-prose={full ? 'full' : ''} s-size={size} {...rest}>
				{children}
			</div>
		);
	}
);

Prose.displayName = 'Prose';
