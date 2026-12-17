import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';

export default [
  js.configs.recommended,
  { files: ['**/*.js', '**/*.mjs'], languageOptions: { globals: globals.node } },
  { files: ['e2e/**/*.mjs'], languageOptions: { globals: globals.browser } },
  {
    files: ['**/*.jsx'],
    plugins: { react },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } }, globals: globals.browser },
    rules: { 'react/jsx-uses-vars': 'error', 'react/jsx-key': 'error' },
  },
];
