// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'server/*', 'src/db/migrations/*', 'content/build/*', 'assets/seed/*'],
  },
  {
    // Keep the domain layer pure: no React Native, Expo or database imports.
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-native', 'react-native-*', 'expo', 'expo-*'],
              message: 'domain/ must stay pure TypeScript.',
            },
            {
              group: ['@/db/*', '@/repositories/*', '@/services/*', '@/stores/*', '@/ui/*', '@/features/*'],
              message: 'domain/ may only import domain/ and lib/.',
            },
          ],
        },
      ],
    },
  },
]);
