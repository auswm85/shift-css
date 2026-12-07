/**
 * Shift CSS - Template Rendering Tests
 *
 * Mounts the framework templates in a real browser, for behavior the static checks can't see.
 */

import { expect, test } from '@playwright/test';
import type { Child } from './fixtures/templates/vue.ts';

const options = [
	{ value: 'a', label: 'Apple' },
	{ value: 'b', label: 'Banana' },
];
const slotted: Child[] = [
	['option', { value: 'a' }, 'Apple'],
	['option', { value: 'b' }, 'Banana'],
];

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
	problems = [];
	page.on('console', (message) => {
		if (['error', 'warning'].includes(message.type())) problems.push(message.text());
	});
	page.on('pageerror', (error) => problems.push(error.message));
	await page.goto('/templates.html');
	await page.waitForFunction(() => typeof window.mount === 'function');
});

test.afterEach(() => {
	expect(problems, 'console errors and warnings').toEqual([]);
});

test.describe('Vue Select', () => {
	test('shows its first option when nothing is chosen', async ({ page }) => {
		await page.evaluate(
			([options, slotted]) => {
				window.mount('Select', { id: 'from-prop', 'aria-label': 'Fruit', options });
				window.mount('Select', { id: 'from-slot', 'aria-label': 'Fruit' }, slotted);
			},
			[options, slotted] as const
		);
		await expect(page.locator('#from-prop')).toHaveValue('a');
		await expect(page.locator('#from-slot')).toHaveValue('a');
	});

	test('shows the chosen value, or the placeholder until one is chosen', async ({ page }) => {
		await page.evaluate(
			([options, slotted]) => {
				window.mount('Select', { id: 'chosen', 'aria-label': 'Fruit', options, modelValue: 'b' });
				window.mount(
					'Select',
					{ id: 'chosen-slot', 'aria-label': 'Fruit', modelValue: 'b' },
					slotted
				);
				window.mount('Select', {
					id: 'placeholder',
					'aria-label': 'Fruit',
					options,
					placeholder: 'Pick one',
				});
			},
			[options, slotted] as const
		);
		await expect(page.locator('#chosen')).toHaveValue('b');
		await expect(page.locator('#chosen-slot')).toHaveValue('b');
		await expect(page.locator('#placeholder option:checked')).toHaveText('Pick one');
	});

	test('reports the option the user picks', async ({ page }) => {
		await page.evaluate((options) => {
			window.mount('Select', {
				id: 'pick',
				'aria-label': 'Fruit',
				options,
				'onUpdate:modelValue': (value: string) => {
					document.body.dataset.picked = value;
				},
			});
		}, options);
		await page.locator('#pick').selectOption('b');
		await expect(page.locator('body')).toHaveAttribute('data-picked', 'b');
	});
});
