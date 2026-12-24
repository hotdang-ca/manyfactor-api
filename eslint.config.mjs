import tseslint from 'typescript-eslint';

const sdk = ['twilio', 'firebase-admin', 'firebase-admin/*', 'yub', 'mailgun.js', 'mailgun-js'];

export default [
    { ignores: ['dist/**'] },
    {
        files: ['src/**/*.ts'],
        languageOptions: {
            parser: tseslint.parser,
            parserOptions: { projectService: true },
        },
        plugins: { '@typescript-eslint': tseslint.plugin },
        rules: {
            '@typescript-eslint/no-floating-promises': 'error',
            '@typescript-eslint/no-misused-promises': 'error',
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
            'no-console': 'error',
            '@typescript-eslint/no-restricted-imports': ['error', { patterns: [{ group: sdk, allowTypeImports: true }] }],
            'no-restricted-modules': ['error', { patterns: sdk }],
        },
    },
    {
        files: ['src/live-providers.ts'],
        rules: { '@typescript-eslint/no-restricted-imports': 'off', 'no-restricted-modules': 'off' },
    },
    { files: ['src/server.ts'], rules: { 'no-console': 'off' } },
    {
        files: ['test/**/*.js', 'scripts/**/*.{mjs,cjs}', 'eslint.config.mjs'],
        rules: { 'no-unused-vars': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error' },
    },
];
