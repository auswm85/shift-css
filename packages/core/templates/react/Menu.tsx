import { forwardRef, type HTMLAttributes, useEffect } from 'react';

export type MenuProps = HTMLAttributes<HTMLDivElement>;

export const Menu = forwardRef<HTMLDivElement, MenuProps>(
	({ children, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, ...rest }, ref) => {
		useEffect(() => {
			if (!ariaLabel && !ariaLabelledby) {
				console.warn(
					'[Menu] Accessibility warning: Menu requires either aria-label or aria-labelledby'
				);
			}
		}, [ariaLabel, ariaLabelledby]);

		if (!ariaLabel && !ariaLabelledby) {
			return null;
		}

		return (
			<div
				ref={ref}
				s-menu
				role="menu"
				aria-label={ariaLabel}
				aria-labelledby={ariaLabelledby}
				{...rest}
			>
				{children}
			</div>
		);
	}
);

Menu.displayName = 'Menu';
