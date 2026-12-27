// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const contractServerImportPattern = '(?:^|\\/)\\.\\.\\/(?:.*\\/)?server(?:\\/|$)';
const contractServerImportMessage = 'src/contract must not import from src/server; move shared facts to src/shared.';

export default defineConfig(
  { ignores: ['dist/', 'test-results/', 'playwright-report/'] },
  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    // The code the leader iPad and the band's phones run. Safari before iPadOS 15.4 has no
    // Array.prototype.at, findLast or findLastIndex, and a call to one blanked the leader page
    // (setlist-controller#45, setlist-controller#403). toReversed and its
    // like came with iPadOS 16.
    files: ['web/**/*.{ts,tsx}', 'src/shared/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { property: 'at', message: 'Index the array instead: Safari before iPadOS 15.4 has no Array.prototype.at.' },
        { property: 'findLast', message: 'Loop over the array instead: Safari before iPadOS 15.4 has no Array.prototype.findLast.' },
        { property: 'findLastIndex', message: 'Loop over the array instead: Safari before iPadOS 15.4 has no Array.prototype.findLastIndex.' },
        { property: 'toReversed', message: 'Reverse a copy instead: Safari before iPadOS 16 has no Array.prototype.toReversed.' },
        { property: 'toSorted', message: 'Sort a copy instead: Safari before iPadOS 16 has no Array.prototype.toSorted.' },
        { property: 'toSpliced', message: 'Splice a copy instead: Safari before iPadOS 16 has no Array.prototype.toSpliced.' },
      ],
    },
  },
  {
    // The hand-run AbletonOSC contract check stays independent of src/server (setlist-controller#221).
    files: ['src/contract/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ regex: contractServerImportPattern, message: contractServerImportMessage }],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: `ImportExpression[source.value=/${contractServerImportPattern}/]`,
          message: contractServerImportMessage,
        },
        {
          selector: `ImportExpression > TemplateLiteral.source > TemplateElement[value.cooked=/${contractServerImportPattern}/]`,
          message: contractServerImportMessage,
        },
        {
          selector: `TSImportType[source.value=/${contractServerImportPattern}/]`,
          message: contractServerImportMessage,
        },
      ],
    },
  },
);
