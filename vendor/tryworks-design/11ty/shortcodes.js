import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function esc(value = "") {
	return String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

/* The masthead, for a page that needs it outside the base layout:
   {% masthead %} marks the page's own `tool` as current, {% masthead "loomings" %}
   names it. masthead.njk has one kind of tag only, {% if tool == "x" %}...{% endif %},
   so it is resolved here without a template engine. */
export function renderMasthead(tool = "") {
	const source = fs.readFileSync(path.join(here, "includes/masthead.njk"), "utf8");
	const html = source.replace(/\{%-?\s*if tool == "([^"]+)"\s*-?%\}([\s\S]*?)\{%-?\s*endif\s*-?%\}/g, (_, name, inner) => (name === tool ? inner : ""));
	if (/\{[%{#]/.test(html)) throw new Error("masthead.njk has a template tag that renderMasthead does not know");
	return html;
}

// Eleventy passes "" when the tag has no argument.
export function mastheadShortcode(tool) {
	return renderMasthead(tool || this?.ctx?.tool || "");
}

/* {% figure "src", "alt", "caption", "fig-id" %} */
export function figureShortcode(src, alt, caption, id) {
	const idAttr = id ? ` id="${esc(id)}"` : "";
	const cap = caption ? `<figcaption>${esc(caption)}</figcaption>` : "";
	return `<figure class="figure"${idAttr}><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">${cap}</figure>`;
}

/* {% callout "note", "Title" %}...{% endcallout %} */
export function calloutShortcode(content, type = "note", title = "") {
	const kind = ["note", "tip", "warning"].includes(type) ? type : "note";
	const head = title ? `<p class="callout-title">${esc(title)}</p>` : "";
	return `<div class="callout callout-${kind}" role="note">${head}${content}</div>`;
}

/* {% tabs %}{% tab "R" %}...{% endtab %}{% endtabs %}
   A tab wraps its content in two comments that carry the label. The tab set
   then splits on the comments, so a tab may hold any markup, divs included.
   Outside a tab set the comments are invisible and the content shows. */
const TAB = /<!--tryworks-tab ([^\s>]*)-->([\s\S]*?)<!--\/tryworks-tab-->/g;

export function tabShortcode(content, label = "") {
	return `<!--tryworks-tab ${encodeURIComponent(label)}-->${content}<!--/tryworks-tab-->`;
}

export function tabsShortcode(content) {
	const tabs = [...content.matchAll(TAB)].map((m) => ({ label: decodeURIComponent(m[1]), body: m[2] }));
	if (!tabs.length) return `<div class="tabs">${content}</div>`;
	const id = `tabs-${createHash("sha1").update(content).digest("hex").slice(0, 8)}`;
	const buttons = tabs
		.map((tab, i) => `<button type="button" role="tab" id="${id}-t${i}" aria-controls="${id}-p${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(tab.label)}</button>`)
		.join("");
	const panels = tabs
		.map((tab, i) => `<div class="tab-panel" id="${id}-p${i}" role="tabpanel" aria-labelledby="${id}-t${i}" tabindex="0"${i === 0 ? "" : " hidden"}>${tab.body}</div>`)
		.join("");
	return `<div class="tabs" data-tabs><div class="tablist" role="tablist">${buttons}</div>${panels}</div>`;
}

/* {% refs %}...{% endrefs %}: a container a build transform fills. */
export function refsShortcode(content = "") {
	return `<div id="refs" class="refs">${content}</div>`;
}

export function registerShortcodes(eleventyConfig) {
	eleventyConfig.addShortcode("masthead", mastheadShortcode);
	eleventyConfig.addShortcode("figure", figureShortcode);
	eleventyConfig.addPairedShortcode("callout", calloutShortcode);
	eleventyConfig.addPairedShortcode("tab", tabShortcode);
	eleventyConfig.addPairedShortcode("tabs", tabsShortcode);
	eleventyConfig.addPairedShortcode("refs", refsShortcode);
}
