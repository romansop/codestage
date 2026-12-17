import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Import borders of A-4: shared imports nothing from server or client;
// server and client do not import each other.
const border = (forbidden) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: forbidden.map((f) => ({
        group: [`**/${f}/**`, `**/${f}`],
        message: `This import crosses a module border (docs/ARCHITECTURE.md A-4).`,
      })),
    },
  ],
});

export default tseslint.config(
  { ignores: ['scripts/docs-links.mjs', 'dist/**', 'node_modules/**', 'tests/fixtures/**', 'examples/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  { files: ['src/shared/**'], rules: border(['server', 'client', 'cli']) },
  { files: ['src/server/**'], rules: border(['client', 'cli']) },
  {
    files: ['src/client/**'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...border(['server', 'cli']), ...reactHooks.configs.recommended.rules },
  },
);
