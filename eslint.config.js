import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// The simulation must give identical results everywhere: no browser, no clock,
// no unseeded randomness, and no maths that browsers may round differently.
const unsafeMath = ['random', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'exp', 'expm1',
  'log', 'log2', 'log10', 'log1p', 'pow', 'sinh', 'cosh', 'tanh', 'cbrt', 'hypot'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.claude', 'playwright-report', 'test-results'] },
  { files: ['tools/**/*.mjs'], languageOptions: { globals: { console: 'readonly', process: 'readonly' } } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['**/*.{ts,tsx}'], plugins: { 'react-hooks': hooks }, rules: {
    'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error', 'no-undef': 'off',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  } },
  { files: ['src/sim/**/*.ts'], rules: {
    'no-restricted-imports': ['error', { patterns: ['phaser*', 'react*', 'zustand*', 'idb*', '**/ui/**', '**/map/**', '**/runtime/**'] }],
    'no-restricted-globals': ['error', 'window', 'document', 'self', 'performance', 'setTimeout', 'setInterval', 'fetch', 'localStorage', 'indexedDB', 'Date', 'crypto'],
    'no-restricted-properties': ['error', ...unsafeMath.map((property) => ({ object: 'Math', property }))],
    'no-restricted-syntax': ['error', { selector: "BinaryExpression[operator='**']", message: 'Powers may round differently between browsers.' }],
  } },
);
