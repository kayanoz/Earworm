// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Bundle the Basic Pitch model and the demo track as assets.
for (const ext of ['tflite', 'wav']) {
  if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext);
}

// The Next.js web app lives in web/ with its own dependencies; keep Metro out of it.
const webDir = require('path').join(__dirname, 'web').replace(/[\\/]/g, '[\\\\/]');
config.resolver.blockList = [...[].concat(config.resolver.blockList ?? []), new RegExp(`^${webDir}[\\\\/].*`)];

module.exports = config;
