const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

// Every way into the app (npm start, expo export, EAS) loads this file, so this is
// the one place where the generated view cannot be forgotten.
execFileSync(process.execPath, [join(__dirname, 'tools/build-view.mjs'), '--if-stale'], {
  cwd: __dirname,
  // stdout belongs to Expo CLI: some of its commands print JSON there.
  stdio: ['ignore', 2, 2],
});

const config = getDefaultConfig(__dirname);

// The whole view is one HTML document shipped as an asset, not as JavaScript.
config.resolver.assetExts.push('html');

module.exports = config;
