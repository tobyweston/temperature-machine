// Builds the site into target/site: the landing page, the docs from Markdown, and the assets.
import {cp, glob, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {Marked} from 'marked';

process.chdir(import.meta.dirname);
const OUT = 'target/site';
const menu = JSON.parse(await readFile('docs/menu.json', 'utf8'));

const slug = text => text.toLowerCase().replace(/<[^>]+>|&\w+;/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
const marked = new Marked({renderer: {
  heading({tokens, depth}) {
    const text = this.parser.parseInline(tokens);
    return `<h${depth} id="${slug(text)}">${text}</h${depth}>\n`;
  },
  table(token) {
    const row = (cells, tag) => `<tr>${cells.map(cell => `<${tag}>${this.parser.parseInline(cell.tokens)}</${tag}>`).join('')}</tr>`;
    return `<div class="scroll"><table><thead>${row(token.header, 'th')}</thead><tbody>${token.rows.map(cells => row(cells, 'td')).join('')}</tbody></table></div>\n`;
  }
}});

const pages = menu.flatMap(([title, path, children = []]) => [[title, path], ...children]);

function sidebar(current, root) {
  const item = ([title, path, children]) =>
    `<li><a href="${root}docs/${path}.html"${path === current ? ' aria-current="page"' : ''}>${title}</a>${children ? `<ul>${children.map(item).join('')}</ul>` : ''}</li>`;
  return `<ul>${menu.map(item).join('')}</ul>`;
}

await rm(OUT, {recursive: true, force: true});
await mkdir(OUT, {recursive: true});
await cp('assets', OUT, {recursive: true});
await cp('index.html', join(OUT, 'index.html'));
await writeFile(join(OUT, '.nojekyll'), '');

const layout = await readFile('docs/layout.html', 'utf8');
for (const [index, [title, path]] of pages.entries()) {
  const source = (await readFile(`docs/${path}.md`, 'utf8')).replace(/^---\n[\s\S]*?\n---\n/, '');
  const root = '../'.repeat(path.split('/').length);
  const link = (page, label) => page ? `<a href="${root}docs/${page[1]}.html"><small>${label}</small>${page[0]}</a>` : '<span></span>';
  const values = {
    title, root,
    menu: sidebar(path, root),
    content: marked.parse(source),
    next: link(pages[index - 1], 'Previous') + link(pages[index + 1], 'Next'),
    edit: `https://github.com/tobyweston/temperature-machine/edit/master/site/docs/${path}.md`
  };
  const file = join(OUT, 'docs', `${path}.html`);
  await mkdir(dirname(file), {recursive: true});
  await writeFile(file, layout.replace(/{{(\w+)}}/g, (_, name) => values[name]));
}

// Every link within the site has to lead somewhere, without relying on the site being at the root.
const broken = [];
for await (const file of glob(`${OUT}/**/*.html`)) {
  const html = readFileSync(file, 'utf8');
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
    if (/^(https?|mailto|data):/.test(url)) continue;
    const [path, hash] = url.split('#');
    let target = path ? resolve(dirname(file), path) : resolve(file);
    if (path.endsWith('/')) target = join(target, 'index.html');
    if (url.startsWith('/') || !existsSync(target) || (hash && !readFileSync(target, 'utf8').includes(`id="${hash}"`)))
      broken.push(`${relative(OUT, file)}: ${url || '(empty)'}`);
  }
}
if (broken.length) {
  console.error(`Broken links:\n  ${broken.join('\n  ')}`);
  process.exit(1);
}
console.log(`Built ${pages.length + 1} pages in site/${OUT}`);
