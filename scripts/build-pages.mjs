// Run from the checkout before publishing changes to the page shell or episode data.
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://konfoly.duckdns.org';
const read = file => readFile(resolve(root, file), 'utf8');
const [template, pageScript] = await Promise.all([read('scripts/show.html'),Promise.all(['library.js','site-pages.js'].map(read)).then(parts=>parts.join('\n'))]);
const {shows, episodeDescriptionText} = runInNewContext(pageScript + '\n({shows:allShows,episodeDescriptionText})');
const catalogs = {
  ...Object.fromEntries(shows.filter(s=>s.queryRoutes).map(s=>[s.id,['data/'+s.id+'.js?v=7','story-notes.js?v=1']])),
  mentalist:['episodes.js?v=14','episode-titles-ru.js?v=24','importance.js?v=14','ratings-data.js?v=21'],
  grimm:['grimm-data.js?v=3']
};
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);

const websiteId = origin + '/#website';
const absoluteAsset = path => new URL(path, origin + '/').href;
const websiteSchema = {'@type':'WebSite','@id':websiteId,name:'Konfoly',url:origin + '/',inLanguage:'ru'};
const schemaString = value => JSON.stringify(value).replace(/</g,'\\u003c');

function documentFor(html, path, metadata, schema, image, imageAlt) {
  const canonical = origin + path;
  const social = [
    ['og:site_name','Konfoly'], ['og:locale','ru_RU'], ['og:type','website'],
    ['og:title',metadata.title], ['og:description',metadata.description], ['og:url',canonical],
    ['og:image',absoluteAsset(image)], ['og:image:alt',imageAlt]
  ].map(([name,value]) => `<meta property="${name}" content="${escape(value)}">`);
  social.push('<meta name="twitter:card" content="summary">');
  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${escape(metadata.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, open) => open + escape(metadata.description))
    .replace(/(<link rel="canonical" href=")[^"]*/, (_, open) => open + canonical)
    .replace(/<!-- SEO social metadata -->[\s\S]*?<!-- \/SEO social metadata -->/, () =>
      '<!-- SEO social metadata -->\n' + social.join('\n') + '\n<!-- /SEO social metadata -->')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () =>
      '<script type="application/ld+json">\n' + schemaString(schema) + '\n</script>')
    .replace(/class="skip" href="[^"]*"/, `class="skip" href="${path}#content"`);
}

function showSchema(show, seasons) {
  return {'@context':'https://schema.org','@type':'TVSeries','@id':origin + show.homePath + '#series',
    name:show.name,alternateName:show.original,url:origin + show.homePath,description:show.synopsis,
    image:absoluteAsset(show.poster),genre:show.genre.split(' · '),numberOfSeasons:seasons.size,numberOfEpisodes:show.total()};
}

// Thumbnails are derived from existing local posters. If the source changes, use
// the original until the optional thumbnail maintenance command is rerun. Verify
// once for both the catalogue and the detail-page hero; never trust stale artwork.
const coverManifest = await read('assets/covers/manifest.json').then(JSON.parse).catch(error => {
  if (error.code === 'ENOENT') return {};
  throw error;
});
async function posterInfo(show) {
  const entry = coverManifest[show.id];
  if (entry?.source !== show.poster) return {variants:[]};
  const source = await readFile(resolve(root, show.poster.split('?')[0]));
  if (createHash('sha256').update(source).digest('hex') !== entry.sha256) return {variants:[]};
  const available = await Promise.all(entry.variants.map(async variant => {
    try {
      const file = await stat(resolve(root, variant.path));
      return file.isFile() ? {...variant,bytes:file.size} : null;
    } catch { return null; }
  }));
  return {variants:available.filter(Boolean),sourceBytes:source.length,sourceWidth:entry.sourceWidth};
}
const posters = new Map(await Promise.all(shows.map(async show => [show.id,await posterInfo(show)])));
// The mobile hero uses a 68–128px slot; the desktop slot is 28% of the
// padded content width (~24.1vw, capped at 308px). Preserve the full artwork as
// both the normal fallback and the largest candidate for high-density screens.
// Slight supersampling on wide 1x desktop preserves fine poster textures;
// high-density screens use the actual slot width to avoid selecting full originals unnecessarily.
const heroSizes = '(max-width: 559px) clamp(68px, 27vw, 128px), (min-width: 1000px) and (max-resolution: 1dppx) 360px, (max-width: 1280px) max(135px, 24.1vw), 308px';
function heroPoster(show, width, height) {
  const {variants,sourceBytes,sourceWidth} = posters.get(show.id);
  let srcset = '', backdrop = show.poster;
  // For already-light originals, one original request also supplies the blur.
  // Avoid adding a second image request with negligible byte savings.
  if (sourceBytes > 128*1024 && Number.isInteger(sourceWidth) && variants.length) {
    const smallest = variants[0];
    const reduced = variants.filter(v => v.width < sourceWidth && v.bytes + smallest.bytes < sourceBytes);
    if (reduced.length) {
      const candidates = [...reduced,{path:show.poster,width:sourceWidth}];
      srcset = ' srcset="' + candidates.map(v => escape(v.path) + ' ' + v.width + 'w').join(', ') +
        '" sizes="' + heroSizes + '"';
      backdrop = reduced[0].path;
    }
  }
  return `<div class="hero-poster" style="--poster-art:url('${escape(backdrop)}')"><img class="poster" src="${escape(show.poster)}"${srcset} width="${width}" height="${height}" alt="Постер сериала «${escape(show.name)}»" fetchpriority="high"></div>`;
}

function homeFor(show, seasons) {
  const tiles = [...seasons].map(([season, items]) =>
    `<a class="season-tile" href="${show.path(season)}" data-local-route><strong>${String(season).padStart(2, '0')}</strong><small>Сезон · ${items.length}</small></a>`
  ).join('\n');
  const files = catalogs[show.id].map(src => `<script defer src="${src}"></script>`).join('\n');
  const title = show.queryRoutes ? ['assets/shows/'+show.id+'.png',800,310] : show.id === 'grimm' ? ['assets/grimm-title.png',1144,396] : ['assets/mentalist-title.png?v=17',1450,248];
  const [posterWidth,posterHeight] = show.id === 'grimm' ? [1200,2133] : [620,930];
  const home = documentFor(template, show.homePath, show.homeMetadata(), showSchema(show,seasons),
    show.poster, 'Постер сериала «' + show.name + '»')
    .replace(/data-series="[^"]+"/, `data-series="${show.id}"${show.color ? ' style="--accent:'+show.color+'"' : ''}`)
    .replace(/<!-- Series data -->[\s\S]*?<!-- \/Series data -->/, `<!-- Series data -->\n${files}\n<!-- /Series data -->`)

    .replace('href="/" data-local-route="home"', `href="${show.homePath}" data-local-route="home"`)
    .replaceAll('href="/#', `href="${show.homePath}#`)
    .replaceAll('href="/mentalist/"', `href="${show.path()}"`)
    .replace(/<h1 class="show-wordmark">.*?<\/h1>/, `<h1 class="show-wordmark"><img src="${title[0]}" alt="${show.name}" width="${title[1]}" height="${title[2]}"></h1>`)
    .replace(/<p class="show-title">.*?<\/p>/, `<p class="show-title">${show.original}</p>`)
    .replace(/<p class="eyebrow hero-facts">.*?<\/p>/, `<p class="eyebrow hero-facts">${show.years} · ${show.genre}</p>`)
    .replace(/<p class="synopsis">.*?<\/p>/, `<p class="synopsis">${escape(show.synopsis)}</p>`)
    .replace(/(<p (?:id="continue-info" class="muted"|class="eyebrow catalog-facts")>).*?<\/p>/g, (_, open) => open + show.summary() + '</p>')
    .replace(/<div class="hero-poster".*?<\/div>/, () => heroPoster(show,posterWidth,posterHeight))
    .replace(/(<div id="home-seasons" class="season-tiles">)[\s\S]*?<\/div>/, (_, open) => open + '\n' + tiles + '\n</div>')
    .replace(/(<div class="credits"><a href=")[^"]+/, (_, open) => open + show.tvmaze);
  if (show.id === 'mentalist') return home;
  const dynamic = home
    .replace('<meta name="theme-color" content="#100606">','<meta name="theme-color" content="#09151b">')
    .replace(/<select id="voice">.*?<\/select>/, '<select id="voice"><option value="auto">Автоматически</option></select>')
    .replace('<option value="fullhd">1080p при наличии</option>', '<option value="fullhd">Лучшее доступное</option>')
    .replace('<div id="provider-list"', '<p class="muted" role="status" id="voice-status"></p><div id="provider-list"');
  const credits = /(<div class="credits">.*?)<\/div>/;
  if (show.queryRoutes) {
    const sources = [...seasons.values()].flat().map(item => item.descriptionSource).filter(Boolean);
    const links = [];
    if (sources.some(source => source.name === 'TVmaze')) links.push(`<a href="${escape(show.tvmaze + '/episodes')}" target="_blank" rel="noopener noreferrer">Описания · TVmaze (адаптация на русском) ↗</a>`);
    const wiki = sources.find(source => source.name === 'Wikipedia contributors');
    if (wiki) links.push(`<a href="${escape(wiki.url)}" target="_blank" rel="noopener noreferrer">Сезон 3 · авторы Википедии (адаптация на русском) ↗</a>`);
    links.push('<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>');
    return dynamic.replace(credits, (_, existing) => existing + ' ' + links.join(' ') + '</div>');
  }
  return dynamic.replace('<div id="provider-list"', `
<div class="official-sources muted" aria-label="Официальные площадки">Официальные площадки
  <a href="https://www.peacocktv.com/watch-online/tv/grimm/5771920406804707112" target="_blank" rel="noopener noreferrer">Peacock</a>
  <a href="https://www.ivi.tv/watch/grimm" target="_blank" rel="noopener noreferrer">Иви</a>
</div>
<div id="provider-list"`)
    .replace(credits, '$1 <a href="https://ru.wikipedia.org/wiki/Список_эпизодов_телесериала_«Гримм»" target="_blank" rel="noopener noreferrer">Названия · Википедия ↗</a> <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></div>');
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
      episodeDescriptionText(item) ? `<p class="episode-summary">${escape(episodeDescriptionText(item))}</p>` : '',
      '</div></a></article>'
    ].join('');
  }).join('\n');
  const url = origin + show.path(season);
  const schema = {'@context':'https://schema.org','@type':'CollectionPage',url,name:metadata.heading,
    description:metadata.description,inLanguage:'ru',isPartOf:{'@id':websiteId},
    about:{'@type':'TVSeries','@id':origin + show.homePath + '#series',name:show.name,url:origin + show.homePath},
    mainEntity:{'@type':'ItemList',numberOfItems:items.length,itemListElement:items.map((item,index) => ({
      '@type':'ListItem',position:index+1,name:`${item.season} сезон, ${item.episode} серия — ${show.metadata(item.season,item).heading}`,
      url:origin + show.path(item.season,item.episode)
    }))}};
  return documentFor(home, show.path(season), metadata, schema, show.poster, 'Постер сериала «' + show.name + '»')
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
  const home = homeFor(show, seasons);
  pages.set(show.homePath, home);
  total += episodes.length;
  if (show.queryRoutes) continue;
  pages.set(show.path(), catalogPage(home, show, seasons, 0, episodes));
  for (const [season, items] of seasons) pages.set(show.path(season), catalogPage(home, show, seasons, season, items));
}

async function coverImage(show, index) {
  const {variants} = posters.get(show.id);
  const src = variants[0]?.path || show.poster;
  const srcset = variants.length > 1 ? ' srcset="' + variants.map(v => escape(v.path) + ' ' + v.width + 'w').join(', ') +
    '" sizes="(max-width: 600px) calc((100vw - 44px) / 2), 230px"' : '';
  return `<img src="${escape(src)}"${srcset} alt="" ${index === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"'} width="400" height="600">`;
}
// Confirmed by nativePlaylist: at least one episode, not necessarily a complete season.
// Recheck when changing providers. Twin Peaks has a separate source for season 3.
const availableShows = new Set([
  'dexter','new-blood','resurrection','original-sin','grimm','black-bird','lost','mentalist',
  'sneaky-pete','white-collar','slow-horses','twin-peaks','castle','prodigal-son','person-of-interest','hellsing'
]);
const cards = (await Promise.all(shows.map(async (show,index) => `<article class="cover" data-id="${show.id}" data-catalog="${show.catalogPath}" data-available="${availableShows.has(show.id)}" data-title="${escape(show.name)}" data-year="${show.years.slice(0,4)}" data-imdb="${scores.get(show.id).replace(',','.')}" style="--accent:${show.color || (show.id === 'grimm' ? '#4dbabe' : '#d0454c')}">
  <a href="${show.homePath}">${await coverImage(show,index)}
  <strong>${escape(show.name)}</strong>
  <small class="cover-year">${show.years}<span class="my-score" hidden></span></small>
  <small>${show.summary()}</small></a>
  <div class="cover-actions"><span>IMDb <b>${scores.get(show.id)}</b></span>
    <button class="star" aria-pressed="false" aria-label="В избранное · ${escape(show.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 15 9l6.8.9-4.9 4.8 1.2 6.7-6.1-3.2-6.1 3.2 1.2-6.7-4.9-4.8L9 9Z"/></svg></button>
    <button class="hide-cover" aria-label="Скрыть · ${escape(show.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
  </div>
</article>`))).join('\n');
const landingFooter = template.match(/<footer>[\s\S]*?<\/footer>/)[0]
  .replace(/  <div class="credits">.*?<\/div>\n/, '');
const landingDescription = 'Konfoly — каталог сериалов с сезонами, названиями серий, оценками и личным прогрессом просмотра.';
const landingMetadata = {title:'Konfoly — каталог сериалов',description:landingDescription};
const landingSchema = {'@context':'https://schema.org','@graph':[
  websiteSchema,
  {'@type':'CollectionPage',url:origin + '/',name:landingMetadata.title,description:landingDescription,inLanguage:'ru',
    isPartOf:{'@id':websiteId},mainEntity:{'@type':'ItemList',numberOfItems:shows.length,itemListElement:shows.map((show,index) => ({
      '@type':'ListItem',position:index+1,name:show.name,url:origin+show.homePath
    }))}}
]};
const catalogNav = template.match(/<nav class="navigation"[\s\S]*?<\/nav>/)[0]
  .replace(/<a href="\/" data-local-route="home">[\s\S]*?<\/a>/,
    '<a href="/" data-landing-view="home" aria-current="page"><span aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></span>Сериалы</a>')
  .replace(/<a[^>]*data-local-route="catalog">[\s\S]*?<\/a>\n/, '')
  .replace(/<a[^>]*data-local-route="watch">[\s\S]*?<\/a>\n/, '')
  .replace('href="/#settings" data-local-route="settings"','href="/?view=settings" data-landing-view="settings"');
// A resume is an action, not a third catalogue destination: keep it outside nav.
const catalogResume = `<a id="landing-resume" class="nav-resume ym-hide-content" hidden>
  <span class="nav-resume-icon" aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" class="nav-resume-track"/><circle cx="18" cy="18" r="15" pathLength="100" class="nav-resume-progress"/><path class="nav-resume-play" d="M15 12.5 24 18 15 23.5Z"/></svg></span>
  <span class="nav-resume-copy"><strong class="nav-resume-label">Продолжить воспроизведение</strong><strong class="nav-resume-short">Продолжить</strong><small class="nav-resume-context" id="resume-context"></small><small class="nav-resume-series" id="resume-series"></small><small class="nav-resume-compact" id="resume-compact"></small></span>
</a>`;
// Reuse the global settings cards; sources and sync belong to each series.
const landingSettings = template.slice(template.indexOf('<section id="settings"'),template.indexOf('<footer>'))
  .replace(/<section class="settings-card"><h2>Просмотр<\/h2>[\s\S]*?<\/section>/,
    '<section class="settings-card"><h2>Просмотр</h2><p class="muted">Озвучка и источники настраиваются отдельно в выбранном сериале.</p></section>');
const landing = documentFor(template.slice(0,template.indexOf('<!-- Series data -->')), '/', landingMetadata,
  landingSchema, 'assets/konfoly-icon.png', 'Konfoly')
  .replace('data-series="mentalist"','class="landing"')
  .replace(/^<link rel="stylesheet" href="player\.css\?v=\d+">\n/m, '')
  + '<script defer src="library.js?v=1"></script><script defer src="site-pages.js?v=63"></script><script defer src="video-progress.js?v=22"></script><script defer src="select-ui.js?v=17"></script><script defer src="snow.js?v=2"></script><script defer src="landing.js?v=14"></script><script defer src="metrica.js?v=5"></script></head><body>\n'
  + '<a class="skip" href="/#content">К содержанию</a>\n'
  + template.match(/<header[\s\S]*?<\/header>/)[0].replace(/<a href="\/" class="back-to-shows".*?<\/a>/,'') + '<div class="landing-navigation">' + catalogNav + catalogResume + '</div>'
  + '<div id="snow-field" class="snow-field" hidden aria-hidden="true"></div><main id="content" tabindex="-1"><section id="landing-catalog"><div class="shelf-heading"><h1 class="page-title">Сериалы</h1>'
  + `<div class="select-field shelf-sort"><label for="sort-mode">Сортировка</label>
    <select id="sort-mode">
      <option value="default">По умолчанию</option>
      <option value="available">Доступные на Konfoly</option>
      <option value="recent">Недавно просмотренные</option>
      <option value="imdb">По рейтингу IMDb</option>
      <option value="personal">По моей оценке</option>
      <option value="year">По году выхода</option>
      <option value="title">По названию</option>
    </select></div></div>`
  + '<div class="covers">\n'+cards+'</div>'
  + `<button hidden class="tonal" id="restore" aria-haspopup="dialog" aria-controls="hidden-shows">Скрытые сериалы</button>
    <dialog class="sheet" id="hidden-shows" aria-labelledby="hidden-title">
      <form method="dialog"><h2 id="hidden-title">Скрытые сериалы</h2><button aria-label="Закрыть" class="icon-button">×</button></form>
      <ul id="hidden-list"></ul>
      <button class="tonal" id="restore-all">Вернуть все</button>
    </dialog></section>` + '\n'
  + landingSettings + landingFooter+'\n</main></body></html>\n';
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
// Machine-readable index of public catalogue pages; keep in sync with allShows.
const llms = [
  '# Konfoly',
  '',
  '> Русскоязычный каталог сериалов с сезонами, названиями серий, оценками и личным прогрессом просмотра.',
  '',
  '## Каталог',
  '',
  '- [Главная страница](' + origin + '/): список сериалов.',
  ...shows.map(show => '- [' + show.name + '](' + origin + show.homePath + ')'),
  ''
].join('\n');
await writeFile(resolve(root, 'llms.txt'), llms);
console.log(`Создано ${pages.size} страниц со ссылками на ${total} эпизода.`);
