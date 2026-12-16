import {grimmSeasons} from './grimm-episodes.mjs';

const seriesPath = '/grimm/';
const seasonPath = season => seriesPath + 'season/' + season + '/';
const dateFormat = new Intl.DateTimeFormat('ru-RU', {dateStyle:'long', timeZone:'UTC'});
const episodePlural = new Intl.PluralRules('ru');
const episodeCount = grimmSeasons.reduce((total, items) => total + items.length, 0);

function episodeTotal(count) {
  const noun = {one:'серия', few:'серии', many:'серий', other:'серии'}[episodePlural.select(count)];
  return count + ' ' + noun;
}

function episodeList(items, escape) {
  const rows = items.map(([title, date], index) => {
    const episode = index + 1;
    return `<li id="episode-${episode}">
<a href="#episode-${episode}">Серия ${episode}</a>
<h2 lang="en">${escape(title)}</h2>
<time class="muted" datetime="${date}">${dateFormat.format(new Date(date))}</time>
</li>`;
  });
  return `<ol class="grimm-episodes" aria-label="Список серий">
${rows.join('\n')}
</ol>`;
}

function seasonLinks(active) {
  const all = `<a class="tonal" href="${seriesPath}"${active ? '' : ' aria-current="page"'}>Все сезоны</a>`;
  const seasons = grimmSeasons.map((_, index) => {
    const season = index + 1;
    return `<a class="tonal" href="${seasonPath(season)}"${active === season ? ' aria-current="page"' : ''}>${season} сезон</a>`;
  });
  return [all, ...seasons].join('\n');
}

function grimmPage(origin, escape, season, items) {
  const path = season ? seasonPath(season) : seriesPath;
  const heading = season ? `Гримм · ${season} сезон` : 'Гримм';
  const title = season ? `Гримм — ${season} сезон, список серий` : 'Гримм — сезоны и эпизоды';
  const description = season
    ? `Список серий ${season}-го сезона «Гримма». Оригинальные названия и даты выхода.`
    : `Каталог сериала «Гримм» (2011–2017). Все ${grimmSeasons.length} сезонов и ${episodeTotal(episodeCount)}.`;
  const intro = season ? '' : `
<p class="synopsis">Детектив из Портленда Ник Бёркхардт узнаёт, что способен видеть существ, которые скрываются среди людей, и начинает замечать их следы в своих расследованиях.</p>`;
  const episodes = season ? '\n' + episodeList(items, escape) : '';
  return `<!doctype html>
<html lang="ru" class="grimm-page">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title} | Konfoly</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${origin + path}">
<link rel="icon" type="image/svg+xml" href="/assets/konfoly-icon.svg">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/grimm/catalog.css">
</head>
<body>
<a class="skip" href="#content">К содержанию</a>
<header class="top">
<a class="brand" href="/"><img src="/assets/konfoly-logo.svg?v=2" width="1580" height="211" alt="Konfoly"></a>
<a class="text-action" href="/">Главная</a>
</header>
<main id="content" tabindex="-1">
<p class="eyebrow">${season ? episodeTotal(items.length) : `2011–2017 · ${grimmSeasons.length} сезонов · ${episodeTotal(episodeCount)}`}</p>
<h1 class="page-title">${heading}</h1>${intro}
<nav class="segments grimm-seasons" aria-label="Сезоны сериала «Гримм»">
${seasonLinks(season)}
</nav>${episodes}
<footer><span>Konfoly</span><span>Данные об эпизодах из <a href="https://www.tvmaze.com/shows/10/grimm/episodeguide">TVmaze</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></span></footer>
</main>
</body>
</html>
`;
}

export function buildGrimmPages(origin, escape) {
  return [
    [seriesPath, grimmPage(origin, escape)],
    ...grimmSeasons.map((items, index) => {
      const season = index + 1;
      return [seasonPath(season), grimmPage(origin, escape, season, items)];
    })
  ];
}
