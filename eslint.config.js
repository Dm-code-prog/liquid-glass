import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

export default defineConfig(
	includeIgnoreFile(path.resolve(import.meta.dirname, '.gitignore')),
	js.configs.recommended,
	ts.configs.recommendedTypeChecked,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: {
			parserOptions: { projectService: true },
			globals: { ...globals.browser, ...globals.node }
		},
		// TypeScript knows what is defined better than this rule does.
		rules: { 'no-undef': 'off' }
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: {
			parserOptions: { projectService: true, extraFileExtensions: ['.svelte'], parser: ts.parser }
		}
	},
	// The tests' scripts, the build's and these settings run in Node as they are, outside the TypeScript project.
	{
		files: ['tests/**/*.mjs', 'scripts/*.mjs', '*.config.js'],
		extends: [ts.configs.disableTypeChecked]
	},
	// Node's `test()` hands back a promise that its runner waits for, not the file.
	{ files: ['tests/**/*.test.ts'], rules: { '@typescript-eslint/no-floating-promises': 'off' } }
);
