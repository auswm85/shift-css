import { type DetailsHTMLAttributes, forwardRef, type ReactNode, useId } from 'react';

/**
 * Menu Component
 *
 * Dropdown menu on native <details>: the label opens it, the children are its items.
 *
 * @example
 * <Menu label="Options ▾">
 *   <button s-menu-item="" role="menuitem">Edit</button>
 *   <hr s-menu-divider="" />
 *   <button s-menu-item="" s-danger="" role="menuitem">Delete</button>
 * </Menu>
 * <Menu label="More" position="top-end">…</Menu>
 */
export interface MenuProps extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, 'children'> {
	/** What the trigger shows */
	label: ReactNode;
	/** Where the menu opens, relative to its trigger (default: below, start-aligned) */
	position?: 'end' | 'top' | 'top-end';
	children?: ReactNode;
}

export const Menu = forwardRef<HTMLDetailsElement, MenuProps>(
	({ label, position, children, ...rest }, ref) => {
		const triggerId = useId();
		return (
			<details ref={ref} s-menu={position ?? ''} {...rest}>
				<summary id={triggerId} s-menu-trigger="" aria-haspopup="menu">
					{label}
				</summary>
				<div s-menu-items="" role="menu" aria-labelledby={triggerId}>
					{children}
				</div>
			</details>
		);
	}
);

Menu.displayName = 'Menu';
