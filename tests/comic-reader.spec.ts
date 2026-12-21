import { test, expect } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`comic controls match the gallery close icon at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.route('https://fonts.gstatic.com/**', route => route.abort());
    await page.goto('/comics/');

    const trigger = page.locator('[data-comic-open]').first();
    await trigger.click();
    const reader = page.locator('#comic-reader');
    const next = reader.getByRole('button', { name: 'Next page' });
    const back = reader.getByRole('button', { name: 'Back to previous page' });
    const zoom = reader.locator('.comic-reader-zoom');
    await expect(next).toHaveText(/Next/);
    await expect(back).toHaveText(/Back/);
    await expect(back).toBeDisabled();
    for (const button of [next, back]) {
      const arrow = await button.locator('.comic-reader-arrow').boundingBox();
      const label = await button.locator('.comic-reader-button-label').boundingBox();
      expect(arrow).not.toBeNull();
      expect(label).not.toBeNull();
      if (viewport.width > 700) {
        expect(arrow!.y + arrow!.height).toBeLessThanOrEqual(label!.y);
      } else if (button === next) {
        expect(arrow!.x + arrow!.width).toBeLessThanOrEqual(label!.x);
      } else {
        expect(label!.x + label!.width).toBeLessThanOrEqual(arrow!.x);
      }
    }
    await expect(zoom).toHaveText('Zoom in');
    await zoom.click();
    await expect(zoom).toHaveText('Zoom out');
    await zoom.click();
    await expect(zoom).toHaveText('Zoom in');
    await zoom.click();
    await next.click();
    await expect(zoom).toHaveText('Zoom in');
    await expect(back).toBeEnabled();
    await back.click();
    await expect(back).toBeDisabled();

    const iconStyle = (element: Element) => {
      const { fontFamily, fontSize, fontWeight, lineHeight } = getComputedStyle(element);
      return { fontFamily, fontSize, fontWeight, lineHeight };
    };
    const comicIcon = await reader.locator('.media-close-icon').evaluate(iconStyle);
    await reader.getByRole('button', { name: '漫画を閉じる' }).click();
    await expect(trigger).toBeFocused();

    await page.goto('/illustrations/');
    await page.locator('[data-lightbox-trigger]').first().click();
    const galleryIcon = await page.locator('.lightbox .media-close-icon').evaluate(iconStyle);
    expect(comicIcon).toEqual(galleryIcon);
  });
}

test('comic pages follow the right-to-left order and stop at both ends', async ({ page }) => {
  await page.goto('/comics/');
  const trigger = page.locator('[data-comic-open]').first();
  const pages = JSON.parse((await trigger.getAttribute('data-comic-pages'))!) as { url: string }[];
  expect(pages.length).toBeGreaterThan(1);
  await trigger.click();

  const reader = page.locator('#comic-reader');
  const count = reader.locator('.comic-reader-count-visual');
  const next = reader.locator('.comic-reader-next');
  const back = reader.locator('.comic-reader-previous');
  await expect(count).toHaveText(`1 / ${pages.length}`);
  await expect(back).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(count).toHaveText(`1 / ${pages.length}`);

  for (let index = 1; index < pages.length; index += 1) {
    await page.keyboard.press('ArrowLeft');
    await expect(count).toHaveText(`${index + 1} / ${pages.length}`);
  }
  await expect(next).toBeDisabled();
  await page.keyboard.press('ArrowLeft');
  await expect(count).toHaveText(`${pages.length} / ${pages.length}`);
  await page.keyboard.press('ArrowRight');
  await expect(count).toHaveText(`${pages.length - 1} / ${pages.length}`);
  await expect(back).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('a failed comic image can be retried without losing the page', async ({ page }) => {
  await page.goto('/comics/');
  const trigger = page.locator('[data-comic-open]').first();
  const pages = JSON.parse((await trigger.getAttribute('data-comic-pages'))!) as { url: string }[];
  expect(pages.length).toBeGreaterThan(1);
  const secondPage = new URL(pages[1].url, page.url());
  let fail = true;
  await page.route(url => url.pathname === secondPage.pathname, route => fail ? route.abort() : route.continue());
  await trigger.click();

  const reader = page.locator('#comic-reader');
  const zoom = reader.locator('.comic-reader-zoom');
  await reader.locator('.comic-reader-next').click();
  await expect(reader.getByRole('alert')).toHaveText('画像を読み込めませんでした。');
  await expect(zoom).toBeDisabled();
  fail = false;
  await reader.getByRole('button', { name: '再読み込み' }).click();
  await expect.poll(() => reader.locator('.comic-reader-image').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(reader.locator('.comic-reader-count-visual')).toHaveText(`2 / ${pages.length}`);
  await expect(zoom).toBeEnabled();
});
