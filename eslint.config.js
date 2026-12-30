import tseslint from 'typescript-eslint';
export default tseslint.config({
  files: ['src/**/*.{ts,tsx}', 'scripts/**/*.mjs', 'frontend/**/*.js', 'test/**/*.mjs'],
  languageOptions: { parser: tseslint.parser },
  rules: {
    'no-unreachable': 'error',
    'no-duplicate-case': 'error',
    'no-dupe-keys': 'error',
    'no-constant-condition': 'error',
    'no-fallthrough': 'error',
    'no-unsafe-finally': 'error',
    'no-async-promise-executor': 'error',
    'no-var': 'error',
    'prefer-const': 'error'
  }
});
