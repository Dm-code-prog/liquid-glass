// Builds the package as it is published (`dist/`): the sources as plain
// script with their types beside them, and the Svelte component as it is
// written, for the Svelte compiler of whoever uses it.
//
//   node scripts/build.mjs
import { execFileSync } from 'node:child_process';
import { glob, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');

/** The address of a source beside this one, as the address of what is built from it. */
const built = (text) =>
	text
		.replace(/(\bfrom '\.{1,2}\/[^']+)\.ts'/g, "$1.js'")
		.replace(/(\bimport\("\.{1,2}\/[^"]+)\.ts"\)/g, '$1.js")');

/** Writes `from` as `to`, changed by `change`, which must change something. */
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
// The compiler turns the addresses of what is imported from `.ts` to `.js`
// in the script it writes. It leaves them in the types, in the worker's
// address, which is not an import to it, and in a Svelte file.
for await (const file of glob('dist/**/*.d.ts', { cwd: fileURLToPath(root) })) {
	const text = await readFile(new URL(file, root), 'utf8');
	await writeFile(new URL(file, root), built(text));
}
await copy('dist/tab-bar/glass.js', 'dist/tab-bar/glass.js', (text) =>
	text.replace("'./worker.ts'", "'./worker.js'")
);
await copy('src/svelte/TabBar.svelte', 'dist/svelte/TabBar.svelte', built);
