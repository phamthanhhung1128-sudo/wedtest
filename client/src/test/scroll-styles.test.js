import { afterEach, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const baseStyles = readFileSync(resolve(process.cwd(), 'src/design/base.css'), 'utf8');
const experienceStyles = readFileSync(resolve(process.cwd(), 'src/styles/experience.css'), 'utf8');

afterEach(() => { document.head.querySelectorAll('[data-test-style]').forEach(el => el.remove()); });

it('overrides the old fixed-shell scroll lock for the current document-scrolling shell', () => {
  // Isolate these rules: jsdom cannot parse every modern CSS feature in the full stylesheet.
  const oldBodyRule = baseStyles.match(/body\s*\{[^}]*overflow:\s*hidden[^}]*\}/)?.[0];
  const currentRule = experienceStyles.match(/body\s*\{\s*overflow-x:\s*hidden;\s*overflow-y:\s*auto;\s*\}/)?.[0];
  expect(oldBodyRule).toBeTruthy();
  expect(currentRule).toBeTruthy();
  const style = document.createElement('style');
  style.dataset.testStyle = 'true';
  style.textContent = oldBodyRule + '\n' + currentRule;
  document.head.append(style);
  expect(getComputedStyle(document.body).overflowY).toBe('auto');
});
