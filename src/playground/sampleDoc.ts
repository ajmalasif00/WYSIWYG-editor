/** Sample content for the playground: one of everything. */
export const SAMPLE_DOC = `
<h1>Welcome to Compose</h1>
<p>A calm place to write. Select text to format it, type <code>/</code> on an empty line to insert anything, or hover a block and use the handle on the left to move it.</p>
<div data-callout data-variant="info"><div class="cx-callout-body"><p>Everything you can do lives in one place: the top bar, the selection bar, the <strong>/</strong> menu and the block menu all use the same names.</p></div></div>
<h2>Text</h2>
<p>Text can be <strong>bold</strong>, <em>italic</em>, <u>underlined</u>, <s>struck through</s>, <code>inline code</code>, <kbd>Ctrl</kbd> + <kbd>K</kbd>, H<sub>2</sub>O, E = mc<sup>2</sup>, <span data-text-color="blue">coloured</span>, <mark data-color="yellow">highlighted</mark> or <a href="https://example.com">linked</a>.</p>
<h2>Lists</h2>
<ul><li><p>Bulleted lists</p><ul><li><p>nest with Tab</p></li></ul></li><li><p>and come in styles</p></li></ul>
<ol><li><p>Numbered lists</p></li><li><p>count for you</p></li></ol>
<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked><span></span></label><div><p>Checklists track work</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Click to tick</p></div></li></ul>
<h2>Blocks</h2>
<blockquote><p>Quotes stand apart with a quiet rule.</p></blockquote>
<pre><code class="language-ts">const greeting = "Code blocks keep their spacing";</code></pre>
<div data-columns><div data-column><p><strong>Columns</strong> sit side by side</p></div><div data-column><p>and stack when the editor is narrow.</p></div></div>
<table><tbody><tr><th><p>Feature</p></th><th><p>Shortcut</p></th></tr><tr><td><p>Bold</p></td><td><p>Mod + B</p></td></tr><tr><td><p>Link</p></td><td><p>Mod + K</p></td></tr></tbody></table>
<p>The meeting is on <time data-date datetime="2026-12-18">18 Dec 2026</time> and the formula is <span data-equation data-latex="a^2 + b^2 = c^2">a^2 + b^2 = c^2</span>.</p>
<hr>
<p></p>
`;
