/**
 * Puts a component's stylesheet in the document, once however many of the
 * component there are.
 */
const adopted = new Set<string>();

export function adopt(css: string) {
	if (adopted.has(css)) return;
	adopted.add(css);
	try {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(css);
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
	} catch {
		// An older browser, where a stylesheet cannot be made by script.
		const style = document.createElement('style');
		style.textContent = css;
		document.head.append(style);
	}
}
