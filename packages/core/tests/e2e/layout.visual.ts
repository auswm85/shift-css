import { expect, test } from '@playwright/test';

test('s-wrap composes with flex directions and patterns', async ({ page }) => {
	await page.setContent(`
		<div s-flex="col" s-wrap></div>
		<div s-flex="between" s-wrap="reverse"></div>
		<div s-flex="wrap"></div>
		<div s-flex="nowrap"></div>
		<div s-flex="wrap" s-wrap="nowrap"></div>
		<div s-flex="nowrap" s-wrap></div>
	`);
	await page.addStyleTag({ path: 'dist/shift.min.css' });

	const column = page.locator('[s-flex="col"]');
	await expect(column).toHaveCSS('flex-direction', 'column');
	await expect(column).toHaveCSS('flex-wrap', 'wrap');

	const row = page.locator('[s-flex="between"]');
	await expect(row).toHaveCSS('justify-content', 'space-between');
	await expect(row).toHaveCSS('flex-wrap', 'wrap-reverse');

	await expect(page.locator('[s-flex="wrap"]:not([s-wrap])')).toHaveCSS('flex-wrap', 'wrap');
	await expect(page.locator('[s-flex="nowrap"]:not([s-wrap])')).toHaveCSS('flex-wrap', 'nowrap');
	await expect(page.locator('[s-flex="wrap"][s-wrap]')).toHaveCSS('flex-wrap', 'nowrap');
	await expect(page.locator('[s-flex="nowrap"][s-wrap]')).toHaveCSS('flex-wrap', 'wrap');
});
