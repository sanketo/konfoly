import {mkdir,readFile,lstat,realpath,readdir,writeFile,rm} from 'node:fs/promises';
import {dirname,resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const repository = fileURLToPath(new URL('../',import.meta.url));
const required = ['.nojekyll','CNAME','404.html','index.html','favicon.ico','robots.txt','sitemap.xml','sitemap.txt'];
const blocked = /(?:^|\/)(?:scripts|tests|dist|node_modules|\.git|\.github|\.env[^/]*|AGENTS\.md|README\.md)(?:\/|$)/i;
const isIndex = path => path === 'index.html' || /\/index\.html$/.test(path);

function legalPath(path) {
  if (path === '.nojekyll') return true;
  if (!/^[A-Za-z0-9._/-]+$/.test(path) || path.split('/').some(part => !part || part.startsWith('.')) || blocked.test(path)) return false;
  return required.includes(path) || path === 'llms.txt' ||
    /^[a-z0-9-]+\.(?:js|css)$/.test(path) ||
    /^data\/[a-z0-9-]+\.js$/.test(path) ||
    /^assets\/[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp|svg|ico)$/.test(path) ||
    /^(?:google[a-f0-9]+|yandex_[a-f0-9]+)\.html$/.test(path) ||
    /^[a-f0-9]{32}\.txt$/.test(path) ||
    /^(?:[a-z0-9-]+\/)+index\.html$/.test(path);
}

const credentialPatterns = [
  /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{35,})\b/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bsk-(?:proj-|ant-|svcacct-)?[A-Za-z0-9_-]{30,}\b/,
  /\b(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{15,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{15,}/,
  /\b[0-9]{7,12}:[A-Za-z0-9_-]{35}\b/,
  /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/,
  /https?:\/\/[^\s/"':]+:[^\s/@"'<>]+@/i,
  /\b(?:password|passwd|passphrase|api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|secret[_-]?key)\b["']?\s*[:=]\s*["'][^"'\n]{8,}["']/i,
  /\b(?:bearer|basic)\s+[A-Za-z0-9_./+\-=]{12,}/i,
  /[?&](?:access_token|auth_token|api_key|password|signature|secret)=[A-Za-z0-9_./+%-]{8,}/i
];
const textual = path => /\.(?:html|css|js|xml|txt|svg)$/.test(path) || path === 'CNAME';

function assertPublicText(path,text) {
  for (const [index,line] of text.split('\n').entries()) {
    if (/sourceMappingURL\s*=/i.test(line)) throw Error('Source map reference in ' + path + ':' + (index + 1));
    if (credentialPatterns.some(pattern => pattern.test(line))) {
      // Do not echo a suspected credential into build logs.
      throw Error('Possible private credential in ' + path + ':' + (index + 1));
    }
  }
  // These are intentionally public ownership-verification files, not private API keys.
  if (/^[a-f0-9]{32}\.txt$/.test(path) && text.trim() !== path.slice(0,-4)) {
    throw Error('IndexNow verification mismatch: ' + path);
  }
  if (/^google[a-f0-9]+\.html$/.test(path) && text.trim() !== 'google-site-verification: ' + path) {
    throw Error('Google verification mismatch: ' + path);
  }
  if (/^yandex_[a-f0-9]+\.html$/.test(path) && !text.includes('Verification: ' + path.slice(7,-5))) {
    throw Error('Yandex verification mismatch: ' + path);
  }
}

export async function collectPublicFiles(sourceRoot = repository) {
  const root = await realpath(sourceRoot);
  const allowlist = (await readFile(resolve(root,'scripts/public-files.txt'),'utf8'))
    .split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  if (!allowlist.length || new Set(allowlist).size !== allowlist.length) throw Error('Missing or duplicate public allowlist paths');
  for (const name of required) if (!allowlist.includes(name)) throw Error('Missing required public file: ' + name);
  const files = new Map();
  for (const path of allowlist) {
    if (!legalPath(path)) throw Error('Disallowed public path: ' + path);
    const absolute = resolve(root,path);
    if ((await realpath(absolute)) !== absolute || !(await lstat(absolute)).isFile()) {
      throw Error('Not a regular in-tree public file: ' + path);
    }
    const data = await readFile(absolute);
    if (textual(path)) assertPublicText(path,data.toString('utf8'));
    files.set(path,data);
  }
  checkDocuments(files);
  return files;
}

const unescapeHtml = text => text.replace(/&amp;/g,'&');
function checkDocuments(files) {
  const read = path => files.get(path).toString('utf8');
  const host = read('CNAME').trim();
  if (!/^[a-z0-9.-]+$/.test(host)) throw Error('Invalid public hostname');
  const origin = 'https://' + host;
  const urls = read('sitemap.txt').trim().split(/\r?\n/);
  const xmlUrls = Array.from(read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g),match => unescapeHtml(match[1]));
  if (!urls.length || new Set(urls).size !== urls.length || urls.join('\n') !== xmlUrls.join('\n')) {
    throw Error('Sitemap files disagree or contain duplicate URLs');
  }
  const pages = urls.map(value => {
    const url = new URL(value);
    if (url.origin !== origin || url.search || url.hash || !url.pathname.endsWith('/') || value !== url.href) {
      throw Error('Invalid public sitemap route');
    }
    const path = url.pathname.slice(1) + 'index.html';
    if (!files.has(path)) throw Error('Missing sitemap page: ' + path);
    const canonical = [...read(path).matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(match => match[1]);
    if (canonical.length !== 1 || canonical[0] !== value) throw Error('Unexpected public canonical: ' + path);
    return path;
  });
  const publishedPages = [...files.keys()].filter(isIndex).sort();
  if (publishedPages.join('\n') !== pages.sort().join('\n')) throw Error('Public index pages are not exactly the sitemap');
  if (!read('robots.txt').split(/\r?\n/).includes('Sitemap: ' + origin + '/sitemap.xml')) throw Error('Incorrect robots sitemap URL');

  function checkReference(raw,from,base) {
    const value = unescapeHtml(raw.trim());
    if (!value || value.startsWith('#')) return;
    const url = new URL(value,base);
    if (url.origin !== origin) return; // Never fetch external media or scripts.
    const path = decodeURIComponent(url.pathname.slice(1));
    const candidates = url.pathname.endsWith('/') ? [path + 'index.html'] : [path,path + '/index.html'];
    if (!candidates.some(candidate => files.has(candidate))) throw Error('Missing local dependency in ' + from + ': ' + path);
  }

  for (const [path,buffer] of files) {
    if (!/\.(?:html|css|js)$/.test(path)) continue;
    const text = buffer.toString('utf8');
    const pageUrl = new URL(isIndex(path) ? path.slice(0,-10) : path,origin + '/');
    const baseTag = /\.html$/.test(path) ? text.match(/<base\b[^>]*href=["']([^"']+)["']/i)?.[1] : null;
    const base = baseTag ? new URL(baseTag,pageUrl) : pageUrl;
    if (/\.html$/.test(path)) {
      for (const tag of text.matchAll(/<(?:script|link|img|source|video|audio|a|iframe)\b[^>]*>/gi)) {
        for (const attr of tag[0].matchAll(/\s(?:src|href|poster)=["']([^"']+)["']/gi)) checkReference(attr[1],path,base);
        for (const attr of tag[0].matchAll(/\ssrcset=["']([^"']+)["']/gi)) {
          for (const image of attr[1].split(',')) checkReference(image.trim().split(/\s+/)[0],path,base);
        }
      }
    }
    if (!/\.js$/.test(path)) {
      for (const match of text.matchAll(/url\(\s*["']?([^)"'\s]+)["']?\s*\)/gi)) checkReference(match[1],path,base);
      for (const match of text.matchAll(/@import\s+["']([^"']+)["']/gi)) checkReference(match[1],path,base);
    }
    // Literal local assets also appear in JSON-LD, the generated data scripts
    // and the library. Those paths are root-relative under the page's base href.
    for (const match of text.matchAll(/\bassets\/[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp|svg|ico)\b/gi)) {
      checkReference(match[0],path,origin + '/');
    }
  }
}

async function listEntries(directory,base = directory) {
  const entries = [];
  for (const child of await readdir(directory,{withFileTypes:true})) {
    const path = resolve(directory,child.name);
    const name = relative(base,path).split('\\').join('/');
    if (child.isDirectory()) entries.push(name + '/',...await listEntries(path,base));
    else if (child.isFile()) entries.push(name);
    else throw Error('Unexpected non-file artifact entry: ' + relative(base,path));
  }
  return entries;
}

export async function verifyDist(sourceRoot = repository,outputDir = resolve(sourceRoot,'dist')) {
  const expected = await collectPublicFiles(sourceRoot);
  if (!(await lstat(outputDir)).isDirectory()) throw Error('Not a regular output directory');
  const actual = (await listEntries(outputDir)).sort();
  const expectedEntries = new Set(expected.keys());
  for (const path of expected.keys()) {
    const parts = path.split('/');
    for (let i=1;i<parts.length;i++) expectedEntries.add(parts.slice(0,i).join('/') + '/');
  }
  if (actual.join('\n') !== [...expectedEntries].sort().join('\n')) throw Error('Public artifact differs from allowlist');
  for (const [path,data] of expected) if (!(await readFile(resolve(outputDir,path))).equals(data)) {
    throw Error('Artifact file differs from source: ' + path);
  }
  return expected.size;
}

export async function buildDist(sourceRoot = repository,outputDir = resolve(sourceRoot,'dist')) {
  const files = await collectPublicFiles(sourceRoot);
  // Never delete an existing dist directory; it may belong to another
  // checkout/build. A normal CI checkout starts with no dist directory.
  await mkdir(outputDir);
  try {
    for (const [path,data] of files) {
      const target = resolve(outputDir,path);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,data,{flag:'wx'});
    }
    return await verifyDist(sourceRoot,outputDir);
  } catch (error) {
    // Only remove the fresh directory created by this invocation.
    await rm(outputDir,{recursive:true,force:true});
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const count = process.argv[2] === '--check' ? await verifyDist() :
      process.argv.length === 2 ? await buildDist() : (() => {throw Error('Usage: node scripts/build-dist.mjs [--check]')})();
    console.log('Публичный артефакт: ' + count + ' проверенных файлов в dist/.');
  } catch (error) {
    // EEXIST is intentionally not destructive.
    console.error(error.code === 'EEXIST' ? 'dist/ уже существует; сохрани или убери прежний результат сборки перед новым запуском.' : error.message);
    process.exitCode = 1;
  }
}
