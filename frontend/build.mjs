// Runs on Vercel at every deploy (see "buildCommand" in vercel.json). You never need to run it.
//
// app.html loads about 70 small files, and Vercel's free plan counts every one of them as a
// request. This makes a copy of the site in dist/ where those files are joined into 5. The files
// you edit in js/ and css/ stay separate, and local testing still uses them directly.
//
// Joined files have a code in their name that changes when their content changes, so browsers
// keep them for good and only download them again after an update.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = dirname(fileURLToPath(import.meta.url)), OUT = join(SRC, 'dist');
// privacy.html and terms.html are kept but not published for now (Jan 2027). README, "Privacy and Terms pages", says how to bring them back.
const SKIP = new Set(['privacy.html', 'terms.html', 'dist', 'build.mjs', 'vercel.json', 'node_modules', '.vercel', '.gitignore']);
const read = (p) => readFileSync(join(SRC, p), 'utf8').replace(/^\uFEFF/, '');
const code = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const name of readdirSync(SRC)) if (!SKIP.has(name)) cpSync(join(SRC, name), join(OUT, name), { recursive: true });
mkdirSync(join(OUT, 'build'));

function save(name, ext, text) {
  const file = `build/${name}.${code(text)}.${ext}`;
  writeFileSync(join(OUT, file), text);
  return '/' + file;
}

let html = read('app.html');
const own = (path) => /^\/?(css|js)\//.test(path);
const clean = (path) => path.replace(/^\//, '').replace(/\?.*$/, '');

// ---- styles: joined in the same order. Pictures they use get a full address, because the joined
// file sits in another folder.
const cssTag = /[ \t]*<link rel="stylesheet" href="([^"]+)">\r?\n?/g;
const css = [...html.matchAll(cssTag)].filter((m) => own(m[1]));
const cssText = css.map((m) => {
  const file = clean(m[1]);
  return `/* ${file} */\n` + read(file).replace(/url\((['"]?)(?!['"]?(?:data:|https?:|\/|#))([^'")]+)\1\)/g,
    (_, q, u) => `url(${q}${new URL(u, 'http://x/' + file).pathname}${q})`);
}).join('\n');

// ---- scripts at the end of the page: joined in the same order, as three files. app.js stays on
// its own, because the files before and after it check whether its variables exist yet.
const jsTag = /[ \t]*<script src="([^"]+)"><\/script>\r?\n?/g;
const headEnd = html.indexOf('</head>');
const js = [...html.matchAll(jsTag)].filter((m) => own(m[1]) && m.index > headEnd);
const names = js.map((m) => clean(m[1])), at = names.indexOf('js/app.js');
if (!css.length || at < 1) throw new Error('app.html changed: could not find its styles or js/app.js');
const before = names.slice(0, at), after = names.slice(at + 1);
// Every file after app.js keeps its variables to itself, so one that fails must not stop the others,
// exactly as when they were separate.
for (const f of after) {
  if (/^(const|let|class|var|function|async function)\s/m.test(read(f)))
    throw new Error(`${f} has a variable or function outside its (function(){ … })(). Put it inside, or load the file before js/app.js.`);
}
const join1 = (files) => files.map((f) => `/* ${f} */\n${read(f)}\n;`).join('\n');
const join2 = (files) => files.map((f) => `/* ${f} */\ntry {\n${read(f)}\n} catch (e) { setTimeout(() => { throw e; }); }`).join('\n');

const tags = {
  css: `<link rel="stylesheet" href="${save('app', 'css', cssText)}">\n`,
  js: [save('1-core', 'js', join1(before)), save('2-app', 'js', read('js/app.js')), save('3-features', 'js', join2(after))]
    .map((u) => `<script src="${u}"></script>\n`).join(''),
};
html = html.replace(cssTag, (tag, u) => own(u) ? (u === css[0][1] ? tags.css : '') : tag);
const end = html.indexOf('</head>');
html = html.slice(0, end) + html.slice(end).replace(jsTag, (tag, u) => own(u) ? (u === js[0][1] ? tags.js : '') : tag);
writeFileSync(join(OUT, 'app.html'), html);

// ---- a new version of the offline copy for every new build
const sw = read('sw.js');
if (!sw.includes("'fb-v1'")) throw new Error("sw.js changed: could not find VERSION = 'fb-v1'");
writeFileSync(join(OUT, 'sw.js'), sw.replace("'fb-v1'", `'fb-${code(html + sw)}'`));

if (!existsSync(join(OUT, 'index.html'))) throw new Error('index.html is missing');
console.log(`FreeBoard: joined ${css.length} styles and ${js.length} scripts into 4 files.`);
