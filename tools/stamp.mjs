// Writes a fingerprint of the app's files into site/sw.js, so browsers notice a new version.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const site = new URL('../site/', import.meta.url);
const worker = new URL('sw.js', site);
const LINE = /^const VERSION = '(.*)';$/m;

export const siteFiles = () => readdirSync(site).filter((name) => name !== 'sw.js').sort();
export const writtenVersion = () => LINE.exec(readFileSync(worker, 'utf8'))[1];

export function currentVersion() {
  const hash = createHash('sha256');
  for (const name of siteFiles()) hash.update(`${name}\n`).update(readFileSync(new URL(name, site)));
  // Its own code counts too, apart from the version line.
  hash.update(readFileSync(worker, 'utf8').replace(LINE, ''));
  return hash.digest('hex').slice(0, 12);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = currentVersion();
  writeFileSync(worker, readFileSync(worker, 'utf8').replace(LINE, `const VERSION = '${version}';`));
  console.log(`site/sw.js is now version ${version}`);
}
