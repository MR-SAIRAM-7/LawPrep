const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Bundle Drizzle's generated SQL migrations.
config.resolver.sourceExts.push('sql');

// Web preview (npx expo start --web): expo-sqlite runs SQLite as WebAssembly, which needs the
// .wasm asset and a cross-origin-isolated page for SharedArrayBuffer. No effect on Android.
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhanced = enhanceMiddleware ? enhanceMiddleware(middleware, metroServer) : middleware;
  return (req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    return enhanced(req, res, next);
  };
};

module.exports = config;
