import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';

const base = 'http://127.0.0.1:5173';
const routes = [
  '/', '/login', '/partner', '/dashboard', '/ollama', '/platforms', '/subscriptions',
  '/users', '/access-control', '/api-keys', '/reports', '/vm', '/settings', '/feature-preview'
];
const viewports = [{ name: '375', width: 375, height: 812 }, { name: '768', width: 768, height: 1024 }, { name: '1440', width: 1440, height: 1000 }];
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
});
const output = { startedAt: new Date().toISOString(), base, routes: [], errors: [], outsideRequests: [] };
try {
  for (const routePath of routes) {
    const context = await browser.newContext({ viewport: viewports[2] });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return route.continue();
      output.outsideRequests.push(url.origin);
      return route.abort();
    });
    await page.addInitScript(() => {
      const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
      localStorage.setItem('auth_token', `e30.${payload}.audit-test-signature`);
    });
    const record = { path: routePath, status: null, title: '', heading: '', buttons: [], forms: [], localLinks: [], axe: null, screenshots: [] };
    try {
      const response = await page.goto(`${base}${routePath}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      record.status = response?.status() ?? null;
      await page.waitForTimeout(1200);
      record.title = await page.title();
      record.heading = (await page.locator('h1').allTextContents()).join(' | ');
      record.buttons = await page.locator('button').evaluateAll(nodes => nodes.map(node => ({ text: (node.innerText || node.getAttribute('aria-label') || '').trim(), disabled: node.disabled })));
      record.forms = await page.locator('form').evaluateAll(nodes => nodes.map(form => ({ fields: [...form.querySelectorAll('input,select,textarea')].map(el => ({ type: el.type || el.tagName.toLowerCase(), name: el.name, required: el.required, label: el.labels?.[0]?.innerText || el.getAttribute('aria-label') || '' })) })));
      record.localLinks = await page.locator('a[href^="/"]').evaluateAll(nodes => nodes.map(node => ({ href: node.getAttribute('href'), text: (node.innerText || '').trim() })));
      record.axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze().then(result => ({ violations: result.violations.map(v => ({ id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.length, sample: v.nodes.slice(0, 3).map(n => n.target) })), passes: result.passes.length }));
      for (const viewport of viewports) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.waitForTimeout(200);
        const name = routePath === '/' ? 'home' : routePath.slice(1).replaceAll('/', '-');
        const file = `screenshots/${name}-${viewport.name}.png`;
        await page.screenshot({ path: path.resolve('reports', file), fullPage: true });
        record.screenshots.push(file);
      }
    } catch (error) {
      record.error = error.message;
    }
    record.consoleErrors = consoleErrors;
    record.pageErrors = pageErrors;
    record.failedRequests = failedRequests;
    output.routes.push(record);
    await context.close();
  }
} finally {
  await browser.close();
}
output.finishedAt = new Date().toISOString();
await fs.writeFile('reports/raw/browser-audit.json', JSON.stringify(output, null, 2));
console.log(JSON.stringify({ routeCount: output.routes.length, failedRoutes: output.routes.filter(r => r.error || r.status !== 200).map(r => ({ path: r.path, status: r.status, error: r.error })), consoleErrors: output.routes.reduce((n, r) => n + (r.consoleErrors?.length || 0) + (r.pageErrors?.length || 0), 0), axeViolations: output.routes.reduce((n, r) => n + (r.axe?.violations?.length || 0), 0), screenshotCount: output.routes.reduce((n, r) => n + r.screenshots.length, 0) }, null, 2));
