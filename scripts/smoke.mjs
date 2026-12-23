// Drives the built app in demo mode through the core flow and saves
// screenshots. Usage: node scripts/smoke.mjs [outDir]  (run `npm run build` first)
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const outDir = process.argv[2] ?? 'screenshots';
mkdirSync(outDir, { recursive: true });

function findChrome() {
  if (process.env.CHROME && existsSync(process.env.CHROME)) return process.env.CHROME;
  try {
    return execSync(
      "find /opt/pw-browsers -type f \\( -name chrome -o -name headless_shell \\) 2>/dev/null | head -1",
    ).toString().trim();
  } catch {
    return '';
  }
}

const port = 4174;
// Vite itself, not npx: killing npx leaves the server behind on the port, and
// the next run would then test that old build.
const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'],
  { stdio: 'ignore' },
);
let closing = false;
server.on('exit', (code) => {
  if (!closing) {
    console.error(`vite preview exited with ${code}; is port ${port} already in use?`);
    process.exit(1);
  }
});
const url = `http://localhost:${port}/?demo`;
for (let i = 0; i < 50; i++) {
  try {
    await fetch(url);
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 200));
  }
}

const browser = await chromium.launch({ executablePath: findChrome() || undefined });
const failures = [];
const check = (cond, msg) => {
  if (!cond) failures.push(msg);
};
// Locator.count() does not wait for rendering, so settle on the expected
// count first (up to 3 s), then assert it.
async function expectCount(locator, n, msg) {
  try {
    if (n === 0) await locator.first().waitFor({ state: 'detached', timeout: 3000 });
    else await locator.nth(n - 1).waitFor({ timeout: 3000 });
    await locator.page().waitForTimeout(50);
  } catch {
    // fall through to the assertion, which will report the real count
  }
  const actual = await locator.count();
  check(actual === n, `${msg} (got ${actual})`);
}

try {
  const page = await browser.newPage({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: Number(process.env.SCALE ?? 1),
    hasTouch: true,
    isMobile: true,
  });
  page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
  const shot = (name) => page.screenshot({ path: `${outDir}/${name}.png` });
  const add = async (text) => {
    await page.getByRole('textbox').fill(text);
    await page.getByRole('button', { name: 'Lägg till' }).click();
  };
  const section = (name) => page.getByRole('region', { name, exact: true });

  // Start page -> a new table -> asked for a name.
  await page.goto(url);
  await page.getByRole('button', { name: 'Skapa julbord' }).waitFor();
  await shot('1-start');
  await page.getByRole('button', { name: 'Skapa julbord' }).click();
  await page.getByLabel('Ditt namn').fill('Joakim');
  await shot('2-name');
  await page.getByRole('button', { name: 'Fortsätt' }).click();
  check(/#\/t\/[a-z0-9]{24}$/.test(page.url()), `table address is a 24-character id (${page.url()})`);
  await page.getByText('Inget på bordet än').waitFor();
  await shot('3-empty');

  // The host writes up what is needed, then what they bring themselves.
  await page.getByRole('radio', { name: 'Behövs' }).click();
  for (const name of ['Sill', 'Julskinka', 'Glögg', 'Ris à la Malta']) await add(name);
  await expectCount(section('Behövs').getByRole('listitem'), 4, 'four open rows');
  await page.getByRole('radio', { name: 'Jag tar med' }).click();
  await add('Janssons frestelse');
  await expectCount(section('Joakim').getByRole('listitem'), 1, 'one row under Joakim');

  // Take one, undo it, take it again.
  await page.getByRole('button', { name: 'Jag tar Julskinka' }).click();
  await expectCount(section('Joakim').getByRole('listitem'), 2, 'taken row moves under Joakim');
  await page.getByRole('button', { name: 'Ångra' }).click();
  await expectCount(section('Joakim').getByRole('listitem'), 1, 'undo hands it back');
  await page.getByRole('button', { name: 'Jag tar Julskinka' }).click();

  // Pencil someone else in for a row.
  await page.getByRole('button', { name: 'Mer om Glögg' }).click();
  await page.getByRole('button', { name: 'Någon annan tar den…' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Mormor');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expectCount(section('Mormor').getByRole('listitem'), 1, 'one row under Mormor');
  await page.getByText('Mormor tar med Glögg').waitFor({ state: 'detached', timeout: 7000 });
  await shot('4-table');

  // Remove a row and bring it back.
  await page.getByRole('button', { name: 'Mer om Sill' }).click();
  await page.waitForTimeout(300); // let the sheet finish sliding in
  await shot('5-sheet');
  await page.getByRole('button', { name: 'Ta bort' }).click();
  await expectCount(section('Behövs').getByRole('listitem'), 1, 'removed row is gone');
  await page.getByRole('button', { name: 'Ångra' }).click();
  await expectCount(section('Behövs').getByRole('listitem'), 2, 'undo restores the removed row');

  // The next guest on the same link: Mormor finds her row waiting.
  await page.getByRole('button', { name: 'Meny' }).click();
  await page.getByRole('menuitem', { name: /Jag heter Joakim/ }).click();
  await shot('6-rename');
  await page.getByRole('dialog').getByRole('button', { name: 'Mormor' }).click();
  await page.getByRole('heading', { name: /Mormor.*du/ }).waitFor({ timeout: 3000 }).catch(() => {
    failures.push('Mormor is not marked as me after picking the name');
  });
  await page.getByRole('button', { name: 'Jag tar Sill' }).click();
  await expectCount(section('Mormor').getByRole('listitem'), 2, 'Mormor has two rows');

  // The bare address (the installed app) reopens the same table, state intact.
  const tableUrl = page.url();
  await page.goto('about:blank');
  await page.goto(url);
  await page.getByRole('heading', { name: /Mormor.*du/ }).waitFor({ timeout: 3000 }).catch(() => {});
  check(page.url() === tableUrl, `bare address reopens the last table (${page.url()})`);
  await expectCount(page.getByRole('listitem'), 5, 'five rows after reload');

  // The menu lists other tables opened on this phone, and only those.
  const menu = page.getByRole('menu');
  await page.getByRole('button', { name: 'Meny' }).click();
  await expectCount(menu.getByText('Tidigare julbord'), 0, 'no earlier tables while only one was opened');
  await page.getByRole('menuitem', { name: 'Nytt julbord' }).click();
  await page.getByLabel('Julbordets namn').fill('Nyårsafton');
  await page.getByRole('button', { name: 'Skapa julbord' }).click();
  await page.getByRole('heading', { name: 'Nyårsafton' }).waitFor();
  await page.getByRole('button', { name: 'Meny' }).click();
  const earlier = menu.getByRole('group', { name: 'Tidigare julbord' }).getByRole('menuitem');
  await expectCount(earlier, 1, 'one earlier table, without the current one');
  await shot('8-earlier');
  await page.getByLabel('Vad tar du med?').fill('utkast', { force: true });
  await earlier.first().click();
  await expectCount(page.getByRole('listitem'), 5, 'the earlier table opens with its rows');
  check((await page.getByRole('textbox').inputValue()) === '', 'a draft does not follow to another table');
  check(page.url() === tableUrl, `earlier table opens its own link (${page.url()})`);
  await page.getByRole('button', { name: 'Meny' }).click();
  check((await earlier.allTextContents()).join() === 'Nyårsafton', 'the table just left is listed by its own name');

  // A link that is not a table lands on the start page; an unknown id says so.
  await page.goto(`${url}#/t/short`);
  await page.reload();
  await page.goto(`http://localhost:${port}/?demo#/t/${'x'.repeat(24)}`);
  await page.reload();
  await page.getByText('Inget julbord här').waitFor({ timeout: 3000 }).catch(() => {
    failures.push('unknown table id does not say so');
  });
  await shot('7-missing');
} finally {
  await browser.close();
  closing = true;
  server.kill();
}

if (failures.length) {
  console.error('SMOKE FAILED');
  for (const f of failures) console.error(' -', f);
  process.exit(1);
}
console.log(`smoke ok, screenshots in ${outDir}/`);
