// Run from the checkout before publishing changes to the page shell or episode data.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://konfoly.duckdns.org';
const read = file => readFile(resolve(root, file), 'utf8');
const [template, pageScript] = await Promise.all([read('scripts/show.html'),Promise.all(['library.js','site-pages.js'].map(read)).then(parts=>parts.join('\n'))]);
const shows = runInNewContext(pageScript + '\nallShows');
const catalogs = {
  ...Object.fromEntries(shows.filter(s=>s.queryRoutes).map(s=>[s.id,['data/'+s.id+'.js?v=1']])),
  mentalist:['episodes.js?v=13','episode-titles-ru.js?v=24','importance.js?v=14','ratings-data.js?v=21'],
  grimm:['grimm-data.js?v=2']
};
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);

function documentFor(html, path, metadata) {
  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${escape(metadata.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, open) => open + escape(metadata.description))
    .replace(/(<link rel="canonical" href=")[^"]*/, (_, open) => open + origin + path)
    .replace(/class="skip" href="[^"]*"/, `class="skip" href="${path}#content"`);
}

// TVmaze specials have no regular episode number or matching provider key.
const specials = JSON.parse(await read('data/specials.json'));
function specialsFor(show) {
  const entries = specials.filter(item => item.show === show.id);
  if (!entries.length) return '';
  const links = entries.map(({title,airdate,url}) =>
    `<li><time datetime="${airdate}">${airdate.split('-').reverse().join('.')}</time> · <a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(title)} ↗</a></li>`
  ).join('\n');
  return `<details class="official-sources"><summary>Спецвыпуски (${entries.length})</summary><p>Даты и описания на TVmaze · CC BY-SA 4.0</p><ul>${links}</ul></details>`;
}

function homeFor(show, seasons) {
  const tiles = [...seasons].map(([season, items]) =>
    `<a class="season-tile" href="${show.path(season)}" data-local-route><strong>${String(season).padStart(2, '0')}</strong><small>Сезон · ${items.length}</small></a>`
  ).join('\n');
  const files = catalogs[show.id].map(src => `<script defer src="${src}"></script>`).join('\n');
  const title = show.queryRoutes ? ['assets/shows/'+show.id+'.png',800,310] : show.id === 'grimm' ? ['assets/grimm-title.png',1144,396] : ['assets/mentalist-title.png?v=17',1450,248];
  const [posterWidth,posterHeight] = show.id === 'grimm' ? [1200,2133] : [620,930];
  const home = documentFor(template, show.homePath, show.homeMetadata())
    .replace(/data-series="[^"]+"/, `data-series="${show.id}"${show.color ? ' style="--accent:'+show.color+'"' : ''}`)
    .replace(/<!-- Series data -->[\s\S]*?<!-- \/Series data -->/, `<!-- Series data -->\n${files}\n<!-- /Series data -->`)

    .replace('href="/" data-local-route="home"', `href="${show.homePath}" data-local-route="home"`)
    .replaceAll('href="/#', `href="${show.homePath}#`)
    .replaceAll('href="/mentalist/"', `href="${show.path()}"`)
    .replace('<button id="catalog-continue"', () => specialsFor(show) + '<button id="catalog-continue"')
    .replace(/<h1 class="show-wordmark">.*?<\/h1>/, `<h1 class="show-wordmark"><img src="${title[0]}" alt="${show.name}" width="${title[1]}" height="${title[2]}"></h1>`)
    .replace(/<p class="show-title">.*?<\/p>/, `<p class="show-title">${show.original}</p>`)
    .replace(/<p class="eyebrow hero-facts">.*?<\/p>/, `<p class="eyebrow hero-facts">${show.years} · ${show.genre}</p>`)
    .replace(/<p class="synopsis">.*?<\/p>/, `<p class="synopsis">${escape(show.synopsis)}</p>`)
    .replace(/(<p (?:id="continue-info" class="muted"|class="eyebrow catalog-facts")>).*?<\/p>/g, (_, open) => open + show.summary() + '</p>')
    .replace(/<div class="hero-poster".*?<\/div>/, `<div class="hero-poster" style="--poster-art:url('${show.poster}')"><img class="poster" src="${show.poster}" width="${posterWidth}" height="${posterHeight}" alt="Постер сериала «${show.name}»" fetchpriority="high"></div>`)
    .replace(/(<div id="home-seasons" class="season-tiles">)[\s\S]*?<\/div>/, (_, open) => open + '\n' + tiles + '\n</div>')
    .replace(/(<footer>Konfoly <a href=")[^"]+/, (_, open) => open + show.tvmaze);
  if (show.id === 'mentalist') return home;
  const dynamic = home
    .replace('<meta name="theme-color" content="#100606">','<meta name="theme-color" content="#09151b">')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">
${JSON.stringify({'@context':'https://schema.org','@type':'TVSeries',name:show.name,alternateName:show.original,
      url:origin + show.homePath,numberOfSeasons:seasons.size,numberOfEpisodes:show.total()},null,2)}
</script>`)
    .replace(/<select id="voice">.*?<\/select>/, '<select id="voice"><option value="auto">Автоматически</option></select>')
    .replace('<option value="fullhd">1080p при наличии</option>', '<option value="fullhd">Лучшее доступное</option>')
    .replace('<div id="provider-list"', '<p class="muted" role="status" id="voice-status"></p><div id="provider-list"');
  if (show.queryRoutes) return dynamic.replace('</footer>', ' <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></footer>');
  return dynamic.replace('<div id="provider-list"', `
<div class="official-sources muted" aria-label="Официальные площадки">Официальные площадки
  <a href="https://www.peacocktv.com/watch-online/tv/grimm/5771920406804707112" target="_blank" rel="noopener noreferrer">Peacock</a>
  <a href="https://www.ivi.tv/watch/grimm" target="_blank" rel="noopener noreferrer">Иви</a>
</div>
<div id="provider-list"`)
    .replace('</footer>', ' <a href="https://ru.wikipedia.org/wiki/Список_эпизодов_телесериала_«Гримм»" target="_blank" rel="noopener noreferrer">Названия · Википедия ↗</a> <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></footer>');
}

function catalogPage(home, show, seasons, season, items) {
  const metadata = show.metadata(season);
  const tabs = [0, ...seasons.keys()].map(number =>
    `<a class="tonal" href="${show.path(number)}" data-local-route${number === season ? ' aria-current="page"' : ''}>${number ? number + ' сезон' : 'Все'}</a>`
  ).join('\n');
  const cards = items.map(item => {
    const {heading} = show.metadata(item.season, item);
    return [
      `<article class="episode-card"><a class="episode-open" href="${show.path(item.season,item.episode)}" data-local-route>`,
      `<img class="episode-image" src="${escape(item.image)}" alt="" loading="lazy" decoding="async">`,
      `<div class="episode-copy"><strong>С${item.season} · Серия ${item.episode}</strong>`,
      `<h2 class="episode-name">${escape(heading)}</h2>`,
      item.description ? `<p class="episode-summary">${escape(item.description)}</p>` : '',
      '</div></a></article>'
    ].join('');
  }).join('\n');
  return documentFor(home, show.path(season), metadata)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\r?\n/, '')
    .replace('fetchpriority="high"', 'loading="lazy"')
    .replace('<section id="home" class="page home-page">', '<section id="home" class="page home-page" hidden>')
    .replace('<section id="catalog" class="page" hidden>', '<section id="catalog" class="page">')
    .replace('data-local-route="catalog"', 'data-local-route="catalog" aria-current="page"')
    .replace('id="catalog-title" class="page-title">Эпизоды', () => `id="catalog-title" class="page-title">${escape(metadata.heading)}`)
    .replace('aria-label="Сезон"></div>', () => `aria-label="Сезон">\n${tabs}\n</div>`)
    .replace('<div id="episodes" class="episodes"></div>', () => `<div id="episodes" class="episodes">\n${cards}\n</div>`);
}

const scores = new Map();
const pages = new Map();
let total = 0;
for (const {id} of shows) {
  const files = await Promise.all(catalogs[id].map(name => read(name.split('?')[0])));
  const {show, episodes, score} = runInNewContext([...files,pageScript,`({show:allShows.find(s=>s.id==="${id}"), episodes:episodeCatalog,score:externalRatingData.series.imdb.score})`].join('\n'));
  scores.set(id,score.toFixed(1).replace('.',','));
  const seasons = Map.groupBy(episodes, item => item.season);
  if (seasons.size !== show.counts.length || show.counts.some((count,i) => seasons.get(i+1)?.length !== count)) {
    throw Error('Проверь количество эпизодов в каталоге ' + id);
  }
  for (const [season, items] of seasons) {
    if (items.some((item,index) => item.episode !== index + 1)) {
      throw Error(`Пропуск, повтор или неверный порядок серий: ${id}, сезон ${season}`);
    }
  }
  const home = homeFor(show, seasons);
  pages.set(show.homePath, home);
  total += episodes.length;
  if (show.queryRoutes) continue;
  pages.set(show.path(), catalogPage(home, show, seasons, 0, episodes));
  for (const [season, items] of seasons) pages.set(show.path(season), catalogPage(home, show, seasons, season, items));
}

const cards = shows.map(show => `<article class="cover" data-id="${show.id}" data-catalog="${show.catalogPath}" style="--accent:${show.color || (show.id === 'grimm' ? '#4dbabe' : '#d0454c')}">
  <a href="${show.homePath}"><img src="${show.poster}" alt="" loading="lazy" width="400" height="600">
  <strong>${escape(show.name)}</strong>
  <small>${show.years}</small><small>${show.summary()}</small></a>
  <div class="cover-actions"><span>IMDb <b>${scores.get(show.id)}</b></span>
    <button class="star" aria-pressed="false" aria-label="В избранное · ${escape(show.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 15 9l6.8.9-4.9 4.8 1.2 6.7-6.1-3.2-6.1 3.2 1.2-6.7-4.9-4.8L9 9Z"/></svg></button>
    <button class="hide-cover" aria-label="Скрыть · ${escape(show.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
  </div>
</article>`).join('\n');
const landing = template.slice(0,template.indexOf('<!-- Series data -->'))
  .replace('data-series="mentalist"','class="landing"')
  .replace(/<title>.*?<\/title>/,'<title>Сериалы | konfoly</title>')
  .replace(/<meta name="description".*/, '<meta name="description" content="Коллекция сериалов Konfoly. Сезоны, эпизоды и личный прогресс просмотра.">')
  + '<script defer src="snow.js?v=1"></script><script defer src="landing.js?v=2"></script><script defer src="metrica.js?v=3"></script></head><body>\n'
  + template.match(/<header[\s\S]*?<\/header>/)[0]
  + template.match(/<nav class="navigation"[\s\S]*?<\/nav>/)[0].replace('Главная','Сериалы').replace('data-local-route="home"','aria-current="page"')
  + '<div id="snow-field" class="snow-field" hidden aria-hidden="true"></div><main><h1 class="page-title">Сериалы</h1><div class="covers">\n'+cards+'</div><button hidden class="tonal" id="restore">Вернуть скрытые сериалы</button></main></body></html>\n';
pages.set('/',landing);

await Promise.all([...pages].map(async ([path, html]) => {
  const output = resolve(root, '.' + path, 'index.html');
  await mkdir(dirname(output), {recursive:true});
  await writeFile(output, html);
}));
const urls = [...pages.keys()].map(path => origin + path);
await writeFile(resolve(root, 'sitemap.txt'), urls.join('\n') + '\n');
const sitemap = urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n');
await writeFile(resolve(root, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`);
console.log(`Создано ${pages.size} страниц со ссылками на ${total} эпизода.`);
