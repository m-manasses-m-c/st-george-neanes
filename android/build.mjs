import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import JSZip from 'jszip';

import { appVersion } from './appVersion.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const {
  ANDROID_HOME,
  ANDROID_SDK_ROOT,
  ANDROID_BUILD_TOOLS,
  ANDROID_JAR,
  JAVA_HOME,
  LOCALAPPDATA,
} = process.env;
const sdk =
  ANDROID_HOME ||
  ANDROID_SDK_ROOT ||
  path.join(LOCALAPPDATA || '', 'Android', 'Sdk');
const tools = ANDROID_BUILD_TOOLS || path.join(sdk, 'build-tools', '35.0.0');
const platform =
  ANDROID_JAR || path.join(sdk, 'platforms', 'android-35', 'android.jar');
const release = process.argv.includes('--release');
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' });
const java = (cmd, ...args) =>
  run(JAVA_HOME ? path.join(JAVA_HOME, 'bin', cmd) : cmd, ...args);
const tool = (cmd, ...args) => run(path.join(tools, cmd), ...args);
const signer = (...args) =>
  java('java', '-jar', path.join(tools, 'lib', 'apksigner.jar'), ...args);

mkdirSync('.cache', { recursive: true });
mkdirSync('android/out', { recursive: true });
const work = mkdtempSync('.cache/apk-');
const classes = work + '/classes';
const file = release
  ? 'android/out/app-release-unsigned.apk'
  : 'android/out/app-debug.apk';
mkdirSync(classes);

const compileArgs = [
  '-source',
  '8',
  '-target',
  '8',
  '-bootclasspath',
  [platform, path.join(tools, 'core-lambda-stubs.jar')].join(path.delimiter),
  '-d',
  classes,
  'android/MainActivity.java',
  'android/SharedFiles.java',
];
if (process.env.ECJ_JAR) {
  java('java', '-jar', process.env.ECJ_JAR, '-proc:none', ...compileArgs);
} else {
  java('javac', ...compileArgs);
}
java('jar', 'cf', work + '/app.jar', '-C', classes, '.');
java(
  'java',
  '-cp',
  path.join(tools, 'lib', 'd8.jar'),
  'com.android.tools.r8.D8',
  '--min-api',
  '26',
  '--lib',
  platform,
  '--output',
  work,
  work + '/app.jar',
);
tool('aapt2', 'compile', '--dir', 'android/res', '-o', work + '/res.zip');

run(
  process.execPath,
  'node_modules/vite/bin/vite.js',
  'build',
  '--mode',
  'web',
  '--base',
  '/',
);
// The built-in editor's version, compared with downloadable updates.
writeFileSync('dist/app-version.json', JSON.stringify(appVersion()));
tool(
  'aapt2',
  'link',
  '-I',
  platform,
  '--manifest',
  'android/AndroidManifest.xml',
  ...(release ? [] : ['--debug-mode']),
  '-o',
  work + '/resources.apk',
  work + '/res.zip',
);
const apk = await JSZip.loadAsync(readFileSync(work + '/resources.apk'));
// Windows aapt2 can put backslashes in nested asset names. AssetManager
// resolves URL paths with forward slashes on every Android device.
const assets = new Map();
for (const name of readdirSync('dist', { recursive: true })) {
  const source = path.join('dist', name);
  if (!statSync(source).isFile() || name === '.nojekyll') {
    continue;
  }
  const key = 'assets/' + name.split(path.sep).join('/');
  const bytes = readFileSync(source);
  assets.set(key, bytes);
  apk.file(key, bytes, { compression: 'DEFLATE', createFolders: false });
}
apk.file('classes.dex', readFileSync(work + '/classes.dex'));
writeFileSync(
  work + '/base.apk',
  await apk.generateAsync({ type: 'nodebuffer' }),
);
tool('zipalign', '-f', '4', work + '/base.apk', file);
if (!release) {
  const key = '.cache/debug.keystore';
  if (!existsSync(key)) {
    java(
      'keytool',
      '-genkeypair',
      '-keystore',
      key,
      '-alias',
      'androiddebugkey',
      '-storepass',
      'android',
      '-keypass',
      'android',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-dname',
      'CN=Android Debug,O=Android,C=US',
    );
  }
  signer('sign', '--ks', key, '--ks-pass', 'pass:android', file);
  signer('verify', '--verbose', file);
}
tool('zipalign', '-c', '4', file);
const packaged = await JSZip.loadAsync(readFileSync(file));
for (const [key, bytes] of assets) {
  const asset = packaged.file(key);
  if (!asset || !bytes.equals(await asset.async('nodebuffer'))) {
    throw new Error('Invalid APK asset: ' + key);
  }
}
console.log('Verified ' + assets.size + ' web assets in ' + path.resolve(file));
