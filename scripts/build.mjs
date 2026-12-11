// Builds the package as it is published (`dist/`): the sources as plain script with
// their types, and the Svelte component as written, for its user's own compiler.
import { execFileSync } from 'node:child_process';
import { glob, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');

/** Addresses of sources beside this one (`.ts`), as those of what is built from them (`.js`). */
const built = (text) =>
	text
		.replace(/(\bfrom '\.{1,2}\/[^']+)\.ts'/g, "$1.js'")
		.replace(/(\bimport\("\.{1,2}\/[^"]+)\.ts"\)/g, '$1.js")');

async function copy(from, to, change) {
	const text = await readFile(new URL(from, root), 'utf8');
	const changed = change(text);
	if (changed === text) throw new Error(`${from}: nothing to change`);
	await writeFile(new URL(to, root), changed);
}

await rm(new URL('dist', root), { recursive: true, force: true });
execFileSync(process.execPath, [tsc, '-p', 'tsconfig.build.json'], {
	cwd: fileURLToPath(root),
	stdio: 'inherit'
});
// The compiler turns imported addresses from `.ts` to `.js` in its script only:
// not in the types, the worker's address (no import to it) or a Svelte file.
for await (const file of glob('dist/**/*.d.ts', { cwd: fileURLToPath(root) })) {
	const text = await readFile(new URL(file, root), 'utf8');
	await writeFile(new URL(file, root), built(text));
}
await copy('dist/tab-bar/glass.js', 'dist/tab-bar/glass.js', (text) =>
	text.replace("'./worker.ts'", "'./worker.js'")
);
await copy('src/svelte/TabBar.svelte', 'dist/svelte/TabBar.svelte', built);
await copy('src/svelte/Button.svelte', 'dist/svelte/Button.svelte', built);
