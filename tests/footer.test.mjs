import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const contacts = [
  ['Правообладателям','konfolydmca@proton.me'],
  ['Сотрудничество','konfolyteam@proton.me']
];

test('each published page has one footer with two matching contact links', () => {
  for (const url of read('sitemap.txt').trim().split('\n')) {
    const html = read(new URL(url).pathname.slice(1) + 'index.html');
    const footers = html.match(/<footer>[\s\S]*?<\/footer>/g);
    assert.equal(footers?.length,1,url);
    const links = [...footers[0].matchAll(/href="mailto:([^"]+)"><strong>([^<]+)<\/strong> ([^<]+)<\/a>/g)];
    assert.equal(html.match(/mailto:/g)?.length,contacts.length,url);
    assert.doesNotMatch(html,/konfolysupport@proton\.me/i,url);
    assert.deepEqual(links.map(([,to,label,address]) => [label,to,address]),
      contacts.map(([label,email]) => [label,email,email]),url);
    assert.equal(footers[0].match(/© .* Konfoly/g)?.length,1,url);
  }
});

test('footer shows the current year after New Year', () => {
  const script = read('index.html').match(/<footer>[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const year = {textContent:'2026'};
  const document = {querySelector:selector => selector === 'footer time' ? year : null};
  for (const value of [2026,2027]) {
    runInNewContext(script,{document,Date:class { getFullYear() { return value; } }});
    assert.equal(String(year.textContent),String(value));
  }
});
