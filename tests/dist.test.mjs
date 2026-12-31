import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,symlink,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildDist,verifyDist,collectPublicFiles} from '../scripts/build-dist.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const read = path => readFile(resolve(root,path),'utf8');

async function temporary(t) {
  const path = await mkdtemp(resolve(tmpdir(),'konfoly-dist-test-'));
  t.after(() => rm(path,{recursive:true,force:true}));
  return path;
}

test('the allowlist builds the exact public artifact, with all 36 sitemap documents and runtime versions', async t => {
  const output = resolve(await temporary(t),'dist');
  const publicFiles = await collectPublicFiles(root);
  assert.equal(await buildDist(root,output),publicFiles.size);
  assert.equal(await verifyDist(root,output),publicFiles.size);
  const allowlisted = (await read('scripts/public-files.txt')).split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  assert.deepEqual([...publicFiles.keys()].sort(),allowlisted.sort());
  const urls = (await read('sitemap.txt')).trim().split('\n');
  assert.equal(urls.length,36);
  for (const url of urls) {
    const path = new URL(url).pathname.slice(1) + 'index.html';
    const html = await readFile(resolve(output,path),'utf8');
    assert.equal(html,await read(path));
    assert.match(html,/metrica\.js\?v=\d+/);
    assert.ok((await stat(resolve(output,'metrica.js'))).isFile());
    if (path !== 'index.html') {
      assert.match(html,/playback\.js\?v=\d+/);
      assert.match(html,/app\.js\?v=\d+/);
    }
  }
  for (const path of ['404.html','legacy-episode.js','CNAME','.nojekyll','robots.txt','sitemap.xml','sitemap.txt','llms.txt','favicon.ico',
    'assets/konfoly-logo.svg','assets/konfoly-icon.svg','mentalist/home/index.html']) {
    assert.ok(publicFiles.has(path),path);
  }
  for (const path of ['AGENTS.md','README.md','scripts/build-dist.mjs','scripts/build-pages.mjs',
    'tests/metrica.test.mjs','.github/workflows/indexnow.yml','assets/covers/manifest.json',
    '.git/config','.env','app.js.map']) {
    assert.ok(!publicFiles.has(path),path);
    await assert.rejects(stat(resolve(output,path)),{code:'ENOENT'});
  }
  // With the current artifact, ownership verifications must survive byte-for-byte.
  assert.equal(allowlisted.filter(path => /^(?:google[a-f0-9]+|yandex_[a-f0-9]+)\.html$/.test(path)).length,2);
  assert.equal(allowlisted.filter(path => /^[a-f0-9]{32}\.txt$/.test(path)).length,1);
  // A second build cannot erase an unrelated output directory.
  await writeFile(resolve(output,'do-not-delete.txt'),'keep');
  await assert.rejects(buildDist(root,output),{code:'EEXIST'});
  assert.equal(await readFile(resolve(output,'do-not-delete.txt'),'utf8'),'keep');
  await assert.rejects(verifyDist(root,output),/differs from allowlist/);
  await rm(resolve(output,'do-not-delete.txt'));
  await mkdir(resolve(output,'.git'));
  await assert.rejects(verifyDist(root,output),/differs from allowlist/);
});

async function fixture(t) {
  const root = resolve(await temporary(t),'source');
  await mkdir(resolve(root,'scripts'),{recursive:true});
  const files = {
    '.nojekyll':'',
    'CNAME':'example.org\n',
    '404.html':'<!doctype html><meta name="robots" content="noindex"><h1>404</h1>',
    'index.html':'<link rel="canonical" href="https://example.org/"><script src="app.js?v=1"></script>',
    'favicon.ico':'test',
    'robots.txt':'Sitemap: https://example.org/sitemap.xml\n',
    'sitemap.xml':'<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.org/</loc></url></urlset>',
    'sitemap.txt':'https://example.org/\n',
    'app.js':'// Public runtime\n'
  };
  for (const [path,content] of Object.entries(files)) await writeFile(resolve(root,path),content);
  const manifest = resolve(root,'scripts/public-files.txt');
  await writeFile(manifest,Object.keys(files).join('\n')+'\n');
  const add = async path => {
    await writeFile(manifest,(await readFile(manifest,'utf8'))+path+'\n');
  };
  return {root,add,manifest};
}

test('the build rejects disallowed paths, traversal and source map files even if listed', async t => {
  const f = await fixture(t);
  const initial = await readFile(f.manifest,'utf8');
  for (const path of ['AGENTS.md','README.md','.env','tests/leak.js','scripts/internal.js','.github/config.yml',
    '.git/config','../outside.js','assets/example.js.map','data/private/.env','/absolute.js']) {
    await writeFile(f.manifest,initial+path+'\n');
    await assert.rejects(collectPublicFiles(f.root),/Disallowed public path/);
  }
});

test('the build refuses missing local dependencies and unapproved local assets', async t => {
  const f = await fixture(t);
  await writeFile(resolve(f.root,'app.js'),'const picture = "assets/cover.png";');
  await mkdir(resolve(f.root,'assets'));
  await writeFile(resolve(f.root,'assets/cover.png'),'local image');
  await assert.rejects(collectPublicFiles(f.root),/Missing local dependency in app\.js/);
  await f.add('assets/cover.png');
  assert.ok((await collectPublicFiles(f.root)).has('assets/cover.png'));
  await writeFile(resolve(f.root,'app.js'),'// sourceMappingURL=app.js.map');
  await assert.rejects(collectPublicFiles(f.root),/Source map reference/);
});

test('the build refuses symlinks and reports suspected credentials without their values', async t => {
  const f = await fixture(t);
  await mkdir(resolve(f.root,'assets'));
  await symlink(resolve(f.root,'app.js'),resolve(f.root,'assets/link.png'));
  await f.add('assets/link.png');
  await assert.rejects(collectPublicFiles(f.root),/Not a regular in-tree public file/);
  await writeFile(f.manifest,(await readFile(f.manifest,'utf8')).replace('assets/link.png\n',''));
  const fake = 'ghp_'+'a'.repeat(36);
  await writeFile(resolve(f.root,'app.js'),'const token = "'+fake+'";');
  await assert.rejects(collectPublicFiles(f.root),error =>
    error.message === 'Possible private credential in app.js:1' && !error.message.includes(fake));
});
