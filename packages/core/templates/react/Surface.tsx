import { forwardRef, type HTMLAttributes } from 'react';

export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
	/** Surface variant (depth or color) */
	variant?:
		| 'flat'
		| 'sunken'
		| 'raised'
		| 'floating'
		| 'primary'
		| 'secondary'
		| 'accent'
		| 'success'
		| 'warning'
		| 'danger';
	/** Show border */
	bordered?: boolean;
	/** Interactive (hoverable) */
	interactive?: boolean;
}

export const Surface = forwardRef<HTMLDivElement, SurfaceProps>(
	({ variant, bordered = false, interactive = false, children, ...rest }, ref) => {
		return (
			<div
				ref={ref}
				s-surface={variant ?? ''}
				s-bordered={bordered ? '' : undefined}
				s-interactive={interactive ? '' : undefined}
				{...rest}
			>
				{children}
			</div>
		);
	}
);

Surface.displayName = 'Surface';
