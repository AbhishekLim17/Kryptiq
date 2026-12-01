// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  // Quotes inside React Native <Text> are plain text; this rule is for HTML.
  { rules: { 'react/no-unescaped-entities': 'off' } },
]);
