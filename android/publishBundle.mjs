// Builds the editor the way the Android app serves it and publishes it next
// to the website as app-bundle.zip, with app-bundle.json describing it. The
// app downloads it when its version is newer than the one it has.
//
// Usage: node android/publishBundle.mjs <website output folder>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import JSZip from 'jszip';

import { appVersion } from './appVersion.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const site = process.argv[2] ?? 'dist';
const out = '.cache/app-bundle';
// Raise together with SHELL_VERSION in MainActivity.java when the editor
// starts to need something only a newer APK provides.
const minShell = 2;

rmSync(out, { recursive: true, force: true });
execFileSync(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'build',
    '--mode',
    'web',
    '--base',
    '/',
    '--outDir',
    out,
    '--emptyOutDir',
  ],
  { stdio: 'inherit' },
);

const version = appVersion();
writeFileSync(path.join(out, 'app-version.json'), JSON.stringify(version));

const zip = new JSZip();
for (const name of readdirSync(out, { recursive: true })) {
  const source = path.join(out, name);
  if (statSync(source).isFile() && name !== '.nojekyll') {
    zip.file(name.split(path.sep).join('/'), readFileSync(source), {
      compression: 'DEFLATE',
    });
  }
}
const bytes = await zip.generateAsync({ type: 'nodebuffer' });
writeFileSync(path.join(site, 'app-bundle.zip'), bytes);
writeFileSync(
  path.join(site, 'app-bundle.json'),
  JSON.stringify({
    ...version,
    url: 'app-bundle.zip',
    size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    minShell,
  }),
);
console.log(
  `Published editor bundle ${version.version} (${bytes.length} bytes)`,
);
