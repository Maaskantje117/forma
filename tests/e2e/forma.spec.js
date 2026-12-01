import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const viewportMatrix = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const screenshotDirectory = path.join(process.cwd(), 'tests', 'screenshots');

const rates = {
  apartment: {
    cosmetic: [17_000, 24_000],
    capital: [43_000, 59_000],
    design: [68_000, 92_000],
  },
  house: {
    cosmetic: [22_000, 32_000],
    capital: [52_000, 72_000],
    design: [76_000, 105_000],
  },
  commercial: {
    cosmetic: [28_000, 40_000],
    capital: [62_000, 90_000],
    design: [85_000, 125_000],
  },
};

const formatMoney = (value) => new Intl.NumberFormat('ru-RU').format(Math.round(value));

async function openHome(page, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
}

async function revealFullPage(page) {
  const viewportHeight = page.viewportSize().height;
  const pageHeight = await page.evaluate(() => document.body.scrollHeight);
  for (let top = 0; top < pageHeight; top += Math.max(220, viewportHeight - 80)) {
    await page.evaluate((scrollTop) => window.scrollTo(0, scrollTop), top);
    await page.waitForTimeout(90);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(120);
}

async function getVisibleProjectCategories(page) {
  return page.locator('.project-card:not(.is-hidden)').evaluateAll((cards) => cards.map((card) => card.dataset.category));
}

function collectBrowserDiagnostics(page) {
  const diagnostics = { consoleErrors: [], pageErrors: [], failedRequests: [], badResponses: [] };

  page.on('console', (message) => {
    if (message.type() === 'error') diagnostics.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => diagnostics.pageErrors.push(error.message));
  page.on('requestfailed', (request) => diagnostics.failedRequests.push(`${request.method()} ${request.url()} — ${request.failure()?.errorText ?? 'unknown error'}`));
  page.on('response', (response) => {
    if (response.status() >= 400) diagnostics.badResponses.push(`${response.status()} ${response.url()}`);
  });

  return diagnostics;
}

test.beforeEach(async ({ page }) => {
  page.__formaDiagnostics = collectBrowserDiagnostics(page);
});

test.afterEach(async ({ page }) => {
  const diagnostics = page.__formaDiagnostics;
  expect(diagnostics.consoleErrors, 'JavaScript console errors').toEqual([]);
  expect(diagnostics.pageErrors, 'uncaught page errors').toEqual([]);
  expect(diagnostics.failedRequests, 'failed network requests').toEqual([]);
  expect(diagnostics.badResponses, 'HTTP errors while loading the page').toEqual([]);
});

test.describe('FORMA responsive browser checks', () => {
  test('renders correctly at all required viewport widths', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    fs.mkdirSync(screenshotDirectory, { recursive: true });

    for (const width of viewportMatrix) {
      await openHome(page, width);

      await expect(page.locator('.hero')).toBeVisible();
      await expect(page.locator('#hero-title')).toBeVisible();
      await expect(page.locator('main section')).toHaveCount(11);

      const viewportChecks = await page.evaluate(() => {
        const visibleButtons = [...document.querySelectorAll('.button')].filter((button) => {
          const style = getComputedStyle(button);
          return style.display !== 'none' && style.visibility !== 'hidden';
        });
        const buttonOverflow = visibleButtons
          .filter((button) => button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1)
          .map((button) => button.textContent.trim());

        const textOverflow = [...document.querySelectorAll('h1, h2, h3, p, .button, .text-link, .filter-button, .faq-item button')]
          .filter((element) => {
            const style = getComputedStyle(element);
            return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
          })
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => element.textContent.trim().slice(0, 80));

        const layoutContainers = [
          '.hero__actions', '.hero__meta', '.section-heading--row', '.section-heading--split',
          '.about__grid', '.services__grid', '.advantages__grid', '.projects__grid',
          '.comparison__layout', '.calculator__layout', '.process__list', '.faq__layout',
          '.contact__layout', '.contact-form__row', '.contact-form__footer', '.footer__top', '.footer__bottom',
        ];
        const overlapProblems = [];
        layoutContainers.forEach((selector) => {
          document.querySelectorAll(selector).forEach((container) => {
            const children = [...container.children].filter((element) => {
              const style = getComputedStyle(element);
              return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
            });
            for (let index = 0; index < children.length; index += 1) {
              for (let nextIndex = index + 1; nextIndex < children.length; nextIndex += 1) {
                const first = children[index].getBoundingClientRect();
                const second = children[nextIndex].getBoundingClientRect();
                const overlapWidth = Math.min(first.right, second.right) - Math.max(first.left, second.left);
                const overlapHeight = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
                if (overlapWidth > 1 && overlapHeight > 1) overlapProblems.push(`${selector}: ${index}/${nextIndex}`);
              }
            }
          });
        });

        return {
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          buttonOverflow,
          textOverflow,
          overlapProblems,
          heroHeight: document.querySelector('.hero')?.getBoundingClientRect().height ?? 0,
          heroHeadingWidth: document.querySelector('#hero-title')?.getBoundingClientRect().width ?? 0,
        };
      });

      expect(viewportChecks.documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(viewportChecks.viewportWidth + 1);
      expect(viewportChecks.buttonOverflow, `button text overflow at ${width}px`).toEqual([]);
      expect(viewportChecks.textOverflow, `text is clipped at ${width}px`).toEqual([]);
      expect(viewportChecks.overlapProblems, `layout overlap at ${width}px`).toEqual([]);
      expect(viewportChecks.heroHeight, `hero is collapsed at ${width}px`).toBeGreaterThan(500);
      expect(viewportChecks.heroHeadingWidth).toBeGreaterThan(0);

      const horizontalAlignment = await page.evaluate(() => {
        const header = document.querySelector('.header__inner').getBoundingClientRect();
        const logo = document.querySelector('.header__inner .brand').getBoundingClientRect();
        const hero = document.querySelector('.hero__content').getBoundingClientRect();
        const heading = document.querySelector('#hero-title').getBoundingClientRect();
        const button = document.querySelector('.header__cta');
        const nav = document.querySelector('.main-nav');
        return {
          headerLeftInset: logo.left,
          headerRightInset: window.innerWidth - (button.getClientRects().length ? button.getBoundingClientRect().right : document.querySelector('.menu-toggle').getBoundingClientRect().right),
          headerContainerCentered: Math.abs(header.left - (window.innerWidth - header.width) / 2),
          heroLeftInset: heading.left,
          headingRight: heading.right,
          headingWidth: heading.width,
          navFits: !nav.getClientRects().length || nav.getBoundingClientRect().right <= button.getBoundingClientRect().left,
        };
      });
      expect(horizontalAlignment.headerLeftInset, `header logo too close to edge at ${width}px`).toBeGreaterThanOrEqual(width <= 560 ? 15 : width <= 820 ? 19 : width <= 1200 ? 27 : 39);
      expect(horizontalAlignment.headerRightInset, `header CTA/menu too close to edge at ${width}px`).toBeGreaterThanOrEqual(width <= 560 ? 15 : width <= 820 ? 19 : width <= 1200 ? 27 : 39);
      expect(horizontalAlignment.headerContainerCentered).toBeLessThanOrEqual(1);
      expect(horizontalAlignment.heroLeftInset, `hero heading clipped on left at ${width}px`).toBeGreaterThanOrEqual(width <= 560 ? 15 : width <= 820 ? 19 : width <= 1200 ? 27 : 39);
      expect(horizontalAlignment.headingRight, `hero heading exceeds its container at ${width}px`).toBeLessThanOrEqual(width - (width <= 560 ? 15 : width <= 820 ? 19 : width <= 1200 ? 27 : 39) + 1);
      expect(horizontalAlignment.navFits, `desktop nav collides with CTA at ${width}px`).toBe(true);

      await revealFullPage(page);
      const imageStates = await page.locator('img').evaluateAll((images) => images.map((image) => ({
        alt: image.alt,
        complete: image.complete,
        naturalWidth: image.naturalWidth,
      })));
      expect(imageStates.filter((image) => !image.complete || image.naturalWidth === 0), `broken images at ${width}px`).toEqual([]);

      await page.screenshot({
        path: path.join(screenshotDirectory, `forma-${width}.png`),
        fullPage: true,
        animations: 'disabled',
      });
      await testInfo.attach(`responsive-${width}`, {
        path: path.join(screenshotDirectory, `forma-${width}.png`),
        contentType: 'image/png',
      });
      if (width === 390 || width === 1440) {
        const heroScreenshot = path.join(screenshotDirectory, `header-hero-${width === 390 ? 'mobile' : 'desktop'}.png`);
        await page.locator('.hero').screenshot({ path: heroScreenshot, animations: 'disabled' });
        await testInfo.attach(`header-hero-${width}`, { path: heroScreenshot, contentType: 'image/png' });
      }
    }
  });
});

test('keeps the portfolio as an even adaptive grid', async ({ page }) => {
  const layoutMatrix = [
    [320, 1],
    [390, 1],
    [768, 2],
    [1024, 2],
    [1440, 2],
    [1920, 2],
  ];

  for (const [width, expectedColumns] of layoutMatrix) {
    await openHome(page, width);

    const getGridMetrics = () => page.evaluate(() => {
      const grid = document.querySelector('.projects__grid');
      const cards = [...grid.querySelectorAll('.project-card:not(.is-hidden)')];
      const gridRect = grid.getBoundingClientRect();
      const cardRects = cards.map((card) => card.getBoundingClientRect());
      const imageRects = cards.map((card) => card.querySelector('.project-card__image').getBoundingClientRect());
      const style = getComputedStyle(grid);

      return {
        columns: style.gridTemplateColumns.split(' ').filter(Boolean).length,
        gridLeft: gridRect.left,
        cardWidths: cardRects.map((rect) => rect.width),
        cardLefts: cardRects.map((rect) => rect.left),
        imageRatios: imageRects.map((rect) => rect.width / rect.height),
        objectFits: cards.map((card) => getComputedStyle(card.querySelector('.project-card__image img')).objectFit),
      };
    });

    expect((await getGridMetrics()).columns).toBe(expectedColumns);
    const metrics = await getGridMetrics();
    expect(Math.max(...metrics.cardWidths) - Math.min(...metrics.cardWidths)).toBeLessThanOrEqual(1);
    metrics.imageRatios.forEach((ratio) => expect(ratio).toBeCloseTo(4 / 3, 2));
    expect(metrics.objectFits).toEqual(Array(metrics.objectFits.length).fill('cover'));
    expect(metrics.cardLefts[0]).toBeCloseTo(metrics.gridLeft, 0);

    for (const filter of ['apartment', 'house', 'commercial', 'all']) {
      await page.locator(`[data-filter="${filter}"]`).click();
      const filteredMetrics = await getGridMetrics();
      expect(filteredMetrics.cardLefts[0]).toBeCloseTo(filteredMetrics.gridLeft, 0);
      expect(Math.max(...filteredMetrics.cardWidths) - Math.min(...filteredMetrics.cardWidths)).toBeLessThanOrEqual(1);
    }
  }
});

test.describe('FORMA interactions', () => {
  test('keeps Lighthouse-focused brand, footer and hero semantics', async ({ page }) => {
    await openHome(page, 390);

    for (const brand of [page.locator('.site-header .brand'), page.locator('.site-footer .brand')]) {
      await expect(brand).toHaveAccessibleName('FORMA');
      await expect(brand).not.toHaveAttribute('aria-label', /.+/);
      await expect(brand.locator('.brand__mark')).toHaveAttribute('aria-hidden', 'true');
      await expect(brand.locator('.brand__name')).toHaveText('FORMA');
      expect(await brand.innerText()).toBe('FORMA');
      expect(await brand.locator('.brand__mark').evaluate((mark) => getComputedStyle(mark, '::before').content)).toBe('"f"');
    }

    const footerContrast = await page.locator('.footer__bottom span').first().evaluate((element) => {
      const parseColor = (value) => (value.match(/[\d.]+/g) ?? []).map(Number);
      const foreground = parseColor(getComputedStyle(element).color);
      const background = parseColor(getComputedStyle(document.querySelector('.site-footer')).backgroundColor);
      const alpha = foreground[3] ?? 1;
      const composite = foreground.slice(0, 3).map((channel, index) => channel * alpha + background[index] * (1 - alpha));
      const luminance = (rgb) => rgb.map((channel) => channel / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
      const foregroundLuminance = luminance(composite);
      const backgroundLuminance = luminance(background);
      return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) / (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
    });
    expect(footerContrast).toBeGreaterThanOrEqual(4.5);

    const hero = page.locator('.hero__media img');
    await expect(hero).toHaveAttribute('fetchpriority', 'high');
    await expect(hero).not.toHaveAttribute('loading', 'lazy');
    await expect(hero).toHaveAttribute('srcset', /forma-hero-mobile\.webp/);
    expect(await hero.evaluate((image) => image.currentSrc.endsWith('forma-hero-mobile.webp'))).toBe(true);
  });

  test('opens, closes and navigates the mobile menu accessibly', async ({ page }) => {
    await openHome(page, 390);

    const menuToggle = page.locator('.menu-toggle');
    const siteHeader = page.locator('[data-header]');
    const siteNav = page.locator('#site-nav');

    await expect(menuToggle).toBeVisible();
    await expect(menuToggle).toHaveAttribute('aria-controls', 'site-nav');
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');

    await menuToggle.click();
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(siteHeader).toHaveClass(/menu-open/);
    await expect(siteNav).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/is-menu-open/);

    await page.keyboard.press('Escape');
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(siteHeader).not.toHaveClass(/menu-open/);
    await expect(page.locator('body')).not.toHaveClass(/is-menu-open/);

    await menuToggle.click();
    await siteNav.locator('a[href="#projects"]').click();
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#projects');
  });

  test('filters portfolio categories and restores all projects', async ({ page }) => {
    await openHome(page, 390);

    expect(await getVisibleProjectCategories(page)).toEqual(['apartment', 'house', 'commercial', 'apartment']);

    const filters = [
      ['apartment', ['apartment', 'apartment']],
      ['house', ['house']],
      ['commercial', ['commercial']],
    ];

    for (const [filter, categories] of filters) {
      await page.locator(`[data-filter="${filter}"]`).click();
      expect(await getVisibleProjectCategories(page)).toEqual(categories);
      await expect(page.locator(`[data-filter="${filter}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.project-card.is-hidden')).toHaveCount(4 - categories.length);
    }

    await page.locator('[data-filter="all"]').click();
    expect(await getVisibleProjectCategories(page)).toEqual(['apartment', 'house', 'commercial', 'apartment']);
    await expect(page.locator('[data-filter="all"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.project-card.is-hidden')).toHaveCount(0);
  });

  test('updates the renovation calculator for every rate combination', async ({ page }) => {
    await openHome(page, 390);

    const area = page.locator('#calc-area');
    const space = page.locator('#calc-space');
    const type = page.locator('#calc-type');
    const result = page.locator('#calc-result');
    const range = page.locator('#calc-range');

    for (const [spaceType, typeRates] of Object.entries(rates)) {
      for (const [repairType, [lowRate, highRate]] of Object.entries(typeRates)) {
        await space.selectOption(spaceType);
        await type.selectOption(repairType);
        await area.fill('72');

        const low = 72 * lowRate;
        const high = 72 * highRate;
        await expect(result).toHaveText(`от ${formatMoney(low)} ₽`);
        await expect(range).toHaveText(`Диапазон: ${(low / 1_000_000).toFixed(1).replace('.', ',')} млн ₽–${(high / 1_000_000).toFixed(1).replace('.', ',')} млн ₽`);
      }
    }

    await area.fill('1');
    await expect(result).toHaveText(`от ${formatMoney(15 * rates[await space.inputValue()][await type.inputValue()][0])} ₽`);

    await area.fill('3000');
    await expect(result).toHaveText(`от ${formatMoney(2000 * rates[await space.inputValue()][await type.inputValue()][0])} ₽`);

    await area.fill('');
    await expect(result).toHaveText(`от ${formatMoney(15 * rates[await space.inputValue()][await type.inputValue()][0])} ₽`);
  });

  test('moves the before/after slider with mouse, keyboard and touch', async ({ page, browser }) => {
    await openHome(page, 768);

    const comparison = page.locator('[data-comparison]');
    const range = comparison.locator('.comparison__range');

    await range.scrollIntoViewIfNeeded();
    await range.focus();
    await range.press('Home');
    await expect(range).toHaveValue('0');
    await expect.poll(() => comparison.evaluate((element) => getComputedStyle(element).getPropertyValue('--comparison-position').trim())).toBe('0%');

    await range.press('End');
    await expect(range).toHaveValue('100');
    await expect.poll(() => comparison.evaluate((element) => getComputedStyle(element).getPropertyValue('--comparison-position').trim())).toBe('100%');

    const rangeBox = await range.boundingBox();
    await page.mouse.click(rangeBox.x + rangeBox.width * 0.25, rangeBox.y + rangeBox.height / 2);
    const mouseValue = Number(await range.inputValue());
    expect(mouseValue).toBeGreaterThan(10);
    expect(mouseValue).toBeLessThan(40);

    await expect.poll(() => comparison.evaluate((element) => getComputedStyle(element).getPropertyValue('--comparison-position').trim())).toBe(`${mouseValue}%`);

    const touchContext = await browser.newContext({
      baseURL: 'http://127.0.0.1:4174',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const touchPage = await touchContext.newPage();
    const touchDiagnostics = collectBrowserDiagnostics(touchPage);
    await openHome(touchPage, 390);
    const touchRange = touchPage.locator('[data-comparison] .comparison__range');
    await touchRange.scrollIntoViewIfNeeded();
    const touchBox = await touchRange.boundingBox();
    await touchPage.touchscreen.tap(touchBox.x + touchBox.width * 0.75, touchBox.y + touchBox.height / 2);
    const touchValue = Number(await touchRange.inputValue());
    expect(touchValue).toBeGreaterThan(55);
    expect(touchValue).toBeLessThan(90);
    expect(touchDiagnostics.consoleErrors).toEqual([]);
    expect(touchDiagnostics.pageErrors).toEqual([]);
    expect(touchDiagnostics.failedRequests).toEqual([]);
    expect(touchDiagnostics.badResponses).toEqual([]);
    await touchContext.close();
  });

  test('keeps CTA navigation inside the page', async ({ page }) => {
    await openHome(page, 1440);

    await page.locator('.hero__actions a[href="#contact"]').click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#contact');

    await page.goto('/');
    await page.locator('[data-scroll-contact]').click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  });

  test('opens FAQ items one at a time and submits the demo form', async ({ page }) => {
    await openHome(page, 1440);

    const firstFaq = page.locator('.faq-item').nth(0);
    const secondFaq = page.locator('.faq-item').nth(1);
    await expect(firstFaq).toHaveClass(/is-open/);
    await expect(firstFaq.locator('button')).toHaveAttribute('aria-expanded', 'true');

    await secondFaq.locator('button').click();
    await expect(secondFaq).toHaveClass(/is-open/);
    await expect(secondFaq.locator('button')).toHaveAttribute('aria-expanded', 'true');
    await expect(firstFaq.locator('button')).toHaveAttribute('aria-expanded', 'false');
    await expect(firstFaq.locator('.faq-answer')).toHaveAttribute('hidden', '');

    const form = page.locator('#contact-form');
    const nonGetRequests = [];
    page.on('request', (request) => {
      if (request.method() !== 'GET') nonGetRequests.push(request.url());
    });

    await form.locator('button[type="submit"]').click();
    await expect(form.locator(':invalid')).toHaveCount(2);
    await expect(page.locator('#form-message')).toBeHidden();

    await form.locator('input[name="name"]').fill('Демо-клиент');
    await form.locator('input[name="phone"]').fill('+7 900 000-00-00');
    await form.locator('input[name="area"]').fill('72 м²');
    await form.locator('textarea[name="comment"]').fill('Проверка демонстрационной формы.');
    await form.locator('button[type="submit"]').click();

    await expect(page.locator('#form-message')).toBeVisible();
    await expect(page.locator('#form-message')).toHaveText('Спасибо! Это демонстрационная форма проекта FORMA.');
    expect(nonGetRequests).toEqual([]);
  });
});
