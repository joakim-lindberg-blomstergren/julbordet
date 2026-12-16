// Renders public/icon.svg to the PNG sizes the web manifest needs, using the
// Chromium that Playwright ships. Run with `npm run icons` after editing the SVG.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');

function findChrome() {
  if (process.env.CHROME && existsSync(process.env.CHROME)) return process.env.CHROME;
  try {
    return execSync(
      "find /opt/pw-browsers -type f \\( -name chrome -o -name headless_shell \\) 2>/dev/null | head -1",
    )
      .toString()
      .trim();
  } catch {
    return '';
  }
}

const executablePath = findChrome() || undefined;
const browser = await chromium.launch({ executablePath });
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(
      `<html><body style="margin:0;background:transparent">${svg.replace(
        /width="\d+" height="\d+"/,
        `width="${size}" height="${size}"`,
      )}</body></html>`,
    );
    const png = await page.screenshot({ omitBackground: true, type: 'png' });
    writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), png);
    console.log(`wrote public/icon-${size}.png`);
    await page.close();
  }
} finally {
  await browser.close();
}
