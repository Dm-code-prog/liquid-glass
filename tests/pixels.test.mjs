// The bar as drawn against photographs of Apple's own, pixel by pixel (see README.md here).
import { test as run, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve, chrome, open, hasSymbols } from './serve.mjs';

// Without Apple's symbols here there is nothing to compare with its bar: the tests are skipped.
const test = hasSymbols ? run : run.skip;

const read = (name) =>
	JSON.parse(readFileSync(new URL(`./reference/${name}`, import.meta.url), 'utf8'));
const rest = read('cases.json');
const languages = read('languages.json');
const held = read('held.json');
const heldThree = read('held-three.json');
const dragged = read('dragged.json');
const rim = read('rim.json');

/**
 * The most a case may differ from Apple's: the mean over the bar's pixels of the greatest
 * difference of red, green and blue (of 255). The sawtooth, the tabs bent at the lens's rim
 * and the rim's thin line get more: a third of a point out of place is a hard edge missed.
 */
const LIMIT = {
	rest: 4,
	saw: 9,
	restMean: 1.6,
	restNames: 2.1,
	languageMean: 0.9,
	languageNames: 1.8,
	held: 12.5,
	heldMean: 7.2,
	heldThree: 11.5,
	heldThreeMean: 9.8,
	dragged: 19,
	draggedMean: 16,
	rim: 24,
	rimMean: 14.5,
	// Pixels covered only in part, and the shadow: the worst case, and the means over each set.
	edge: 39,
	edgeMean: { rest: 12, languages: 7, held: 20, dragged: 19.5 },
	shadowMean: 0.9
};

let server;
let browser;
before(async () => {
	if (!hasSymbols) return;
	server = await serve();
	browser = await chrome();
});
after(async () => {
	await browser?.close();
	await server?.close();
});

function queryOf(one) {
	const query = { bg: one.bg, tab: one.tab, scheme: one.scheme, worker: 0, raise: 32 };
	if (one.hold !== undefined) query.hold = one.hold;
	if (one.drag !== undefined) query.drag = one.drag;
	if (one.mark) query.mark = one.mark;
	if (one.tint) query.tint = one.tint;
	if (one.names) query.names = one.names;
	return query;
}

async function measure(one, names, box) {
	const { page, context, errors } = await open(browser, server.base, queryOf(one));
	const result = await page.evaluate(
		([url, names, box]) => window.compare(url, undefined, names, box),
		[`./reference/${one.name}.png`, names, box ?? null]
	);
	const withNames = names
		? result
		: await page.evaluate(
				([url]) => window.compare(url, undefined, true),
				[`./reference/${one.name}.png`]
			);
	await context.close();
	assert.deepEqual(
		errors.filter((error) => !error.includes('404')),
		[]
	);
	return { mean: result.mean, withNames: withNames.mean };
}

test(
	'at rest, over every calibration picture, the bar is Apple’s',
	{ timeout: 600_000 },
	async (t) => {
		const means = [];
		const named = [];
		for (const one of rest) {
			await t.test(one.name, async () => {
				const { mean, withNames } = await measure(one, false);
				means.push(mean);
				named.push(withNames);
				const limit = one.name.includes('saw') ? LIMIT.saw : LIMIT.rest;
				assert.ok(mean < limit, `${one.name}: ${mean.toFixed(2)} of 255, the limit is ${limit}`);
			});
		}
		const mean = means.reduce((a, b) => a + b, 0) / means.length;
		const withNames = named.reduce((a, b) => a + b, 0) / named.length;
		t.diagnostic(
			`mean difference ${mean.toFixed(3)} of 255 (${withNames.toFixed(3)} with the tabs' names)`
		);
		assert.ok(mean < LIMIT.restMean, `the mean over all cases is ${mean.toFixed(3)}`);
		assert.ok(withNames < LIMIT.restNames, `with the names it is ${withNames.toFixed(3)}`);
	}
);

test(
	'with French and Russian names, whose tabs are unequal, the bar at rest is Apple’s',
	{ timeout: 600_000 },
	async (t) => {
		const means = [];
		const named = [];
		for (const one of languages) {
			await t.test(one.name, async () => {
				const { mean, withNames } = await measure(one, false);
				means.push(mean);
				named.push(withNames);
				assert.ok(
					mean < LIMIT.rest,
					`${one.name}: ${mean.toFixed(2)} of 255, the limit is ${LIMIT.rest}`
				);
			});
		}
		const mean = means.reduce((a, b) => a + b, 0) / means.length;
		const withNames = named.reduce((a, b) => a + b, 0) / named.length;
		t.diagnostic(
			`mean difference ${mean.toFixed(3)} of 255 (${withNames.toFixed(3)} with the tabs' names)`
		);
		assert.ok(mean < LIMIT.languageMean, `the mean over all cases is ${mean.toFixed(3)}`);
		assert.ok(withNames < LIMIT.languageNames, `with the names it is ${withNames.toFixed(3)}`);
	}
);

test('under a finger, the lifted lens is Apple’s', { timeout: 600_000 }, async (t) => {
	const means = [];
	for (const one of held) {
		await t.test(one.name, async () => {
			const { mean } = await measure(one, true, one.box);
			means.push(mean);
			assert.ok(
				mean < LIMIT.held,
				`${one.name}: ${mean.toFixed(2)} of 255, the limit is ${LIMIT.held}`
			);
		});
	}
	const mean = means.reduce((a, b) => a + b, 0) / means.length;
	t.diagnostic(`mean difference round the lens ${mean.toFixed(3)} of 255`);
	assert.ok(mean < LIMIT.heldMean, `the mean over all cases is ${mean.toFixed(3)}`);
});

test(
	'on a bar of three tabs, which is narrower and its lens wider, the lifted lens is Apple’s',
	{ timeout: 600_000 },
	async (t) => {
		const means = [];
		for (const one of heldThree) {
			await t.test(one.name, async () => {
				const { mean } = await measure(one, true, one.box);
				means.push(mean);
				assert.ok(
					mean < LIMIT.heldThree,
					`${one.name}: ${mean.toFixed(2)} of 255, the limit is ${LIMIT.heldThree}`
				);
			});
		}
		const mean = means.reduce((a, b) => a + b, 0) / means.length;
		t.diagnostic(`mean difference round the lens ${mean.toFixed(3)} of 255`);
		assert.ok(mean < LIMIT.heldThreeMean, `the mean over all cases is ${mean.toFixed(3)}`);
	}
);

test(
	'dragged between two tabs, the tabs at the lens’s rim are bent and coloured as Apple’s',
	{ timeout: 600_000 },
	async (t) => {
		const means = [];
		for (const one of dragged) {
			await t.test(one.name, async () => {
				const { mean } = await measure(one, true, one.box);
				means.push(mean);
				assert.ok(
					mean < LIMIT.dragged,
					`${one.name}: ${mean.toFixed(2)} of 255, the limit is ${LIMIT.dragged}`
				);
			});
		}
		const mean = means.reduce((a, b) => a + b, 0) / means.length;
		t.diagnostic(`mean difference round the dragged lens ${mean.toFixed(3)} of 255`);
		assert.ok(mean < LIMIT.draggedMean, `the mean over all cases is ${mean.toFixed(3)}`);
	}
);

test(
	'a thin line for every symbol, under the lens’s rim, is bent and coloured as Apple’s',
	{ timeout: 600_000 },
	async (t) => {
		const means = [];
		for (const one of rim) {
			await t.test(one.name, async () => {
				const { mean } = await measure(one, true, one.box);
				means.push(mean);
				assert.ok(
					mean < LIMIT.rim,
					`${one.name}: ${mean.toFixed(2)} of 255, the limit is ${LIMIT.rim}`
				);
			});
		}
		const mean = means.reduce((a, b) => a + b, 0) / means.length;
		t.diagnostic(`mean difference at the rim over the line ${mean.toFixed(3)} of 255`);
		assert.ok(mean < LIMIT.rimMean, `the mean over all cases is ${mean.toFixed(3)}`);
	}
);

test(
	'the bar’s edge, where it covers a pixel only in part, and its shadow are Apple’s',
	{ timeout: 600_000 },
	async (t) => {
		for (const [set, cases] of Object.entries({ rest, languages, held, dragged })) {
			await t.test(set, async () => {
				let edge = 0;
				let shadow = 0;
				for (const one of cases) {
					const { page, context } = await open(browser, server.base, queryOf(one));
					const found = await page.evaluate(
						(url) => window.edge(url),
						`./reference/${one.name}.png`
					);
					await context.close();
					assert.ok(
						found.edge < LIMIT.edge,
						`${one.name}: ${found.edge.toFixed(2)} of 255, the limit is ${LIMIT.edge}`
					);
					edge += found.edge / cases.length;
					shadow += found.shadow / cases.length;
				}
				t.diagnostic(
					`${set}: mean difference at the edge ${edge.toFixed(3)} of 255, in the shadow ${shadow.toFixed(3)}`
				);
				assert.ok(edge < LIMIT.edgeMean[set], `${set}: the edge's mean is ${edge.toFixed(3)}`);
				assert.ok(shadow < LIMIT.shadowMean, `${set}: the shadow's mean is ${shadow.toFixed(3)}`);
			});
		}
	}
);
