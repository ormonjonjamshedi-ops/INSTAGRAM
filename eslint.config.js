import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.next/**', '**/next-env.d.ts', '**/node_modules/**', '**/generated/**', '.claude/**', 'scripts/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // All visible text comes from locales/ (R-048).
      'no-restricted-syntax': [
        'error',
        { selector: 'JSXText[value=/[A-Za-z\\u0400-\\u04FF]/]', message: 'Text belongs in locales/, use t().' },
        {
          selector: 'JSXAttribute[name.name=/^(aria-label|title|placeholder|alt)$/] Literal[value=/[A-Za-z\\u0400-\\u04FF]/]:not(CallExpression Literal)',
          message: 'Text belongs in locales/, use t().',
        },
        { selector: 'JSXElement > JSXExpressionContainer > Literal[value=/[A-Za-z\\u0400-\\u04FF]/]', message: 'Text belongs in locales/, use t().' },
      ],
    },
  },
);
