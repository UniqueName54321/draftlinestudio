import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

process.chdir(resolve(import.meta.dirname, '..'));
const platform = process.argv[2];
if (process.argv.length !== 3 || !['android', 'ios'].includes(platform)) {
  throw new Error('Usage: npm run mobile:prepare -- android|ios');
}

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const goVersion = readFileSync('../app.go', 'utf8').match(/^const AppVersion = "([^"]+)"/m)?.[1];
if (version !== goVersion || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('package.json version must match MAJOR.MINOR.BUILD in wails/app.go');
}
// BUILD increments across major/minor releases. Strip its display padding for native build numbers.
const build = Number(version.split('.')[2]);
const cli = createRequire(import.meta.url).resolve('@capacitor/cli/bin/capacitor');
const existing = existsSync(platform);
const args = [existing ? 'sync' : 'add', platform];
if (platform === 'ios' && !existing) args.push('--packagemanager', 'SPM');

// `add` runs sync when the web build exists. Reuse local projects on subsequent
// runs so Android Studio settings and Xcode signing teams survive web changes.
if (!existsSync('dist-mobile/index.html')) throw new Error('Run npm run build:mobile first');
execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit' });

if (platform === 'android') {
  const file = 'android/app/build.gradle';
  const gradle = readFileSync(file, 'utf8');
  if (!/versionCode \d+/.test(gradle) || !/versionName "[^"]+"/.test(gradle)) {
    throw new Error(`Cannot find versionCode and versionName in ${file}`);
  }
  writeFileSync(file, gradle.replace(/versionCode \d+/, `versionCode ${build}`)
    .replace(/versionName "[^"]+"/, `versionName "${version}"`));
} else {
  // Use the pinned Capacitor CLI's Xcode project editor to register the app
  // privacy manifest in Copy Bundle Resources, not in the WebView's public/.
  const xcode = createRequire(cli)('xcode');
  const file = 'ios/App/App.xcodeproj/project.pbxproj';
  const project = xcode.project(file);
  project.parseSync();
  project.updateBuildProperty('MARKETING_VERSION', version, undefined, 'App');
  project.updateBuildProperty('CURRENT_PROJECT_VERSION', String(build), undefined, 'App');
  const group = project.findPBXGroupKey({ path: 'App' });
  if (!group) throw new Error(`Missing App group in ${file}`);
  const manifest = 'PrivacyInfo.xcprivacy';
  copyFileSync(`scripts/${manifest}`, `ios/App/App/${manifest}`);
  project.addResourceFile(manifest, { lastKnownFileType: 'text.xml' }, group);
  writeFileSync(file, project.writeSync({ omitEmptyValues: true }));
}

execFileSync('java', ['-Djava.awt.headless=true', 'scripts/MobileIcons.java', platform], { stdio: 'inherit' });
