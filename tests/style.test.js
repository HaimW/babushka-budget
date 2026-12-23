import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { text } from '../site/text.js';

const css = readFileSync(new URL('../site/style.css', import.meta.url), 'utf8');
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

test('AC43: text is easy to read on every background, and each has a name', () => {
  const color = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{3,6});`))[1].replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
  const backgrounds = [...css.matchAll(/\[data-background="(\w+)"\] \{ --page: linear-gradient\((#\w{6}), (#\w{6})\)/g)];
  assert.equal(backgrounds.length, 6);
  for (const [, name, ...stops] of backgrounds) {
    assert.ok(text.he[`background.${name}`], name);
    for (const stop of stops) {
      for (const ink of ['text', 'action', 'bad', 'good']) assert.ok(contrast(color(ink), stop) >= 7, `${ink} on ${name}`);
      assert.ok(contrast(color('line'), stop) >= 3, `lines on ${name}`);
    }
  }
});
