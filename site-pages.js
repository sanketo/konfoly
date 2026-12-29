// Shared by the static page builder and the browser. Each page loads one show’s catalog.
function episodeDescriptionText(item) {
  const text = item.description?.trim() || '';
  return text && item.descriptionSource?.kind === 'official_teaser' ? 'Анонс: ' + text : text;
}
const seriesPages = {
  homeMetadata() {
    return {
      title: this.name + ' — сезоны и эпизоды | Konfoly',
      description: `Konfoly — каталог сериала «${this.name}» (${this.original}, ${this.years}). ${this.summary()}. С сохранением прогресса просмотра.`
    };
  },
  total() { return this.counts.reduce((sum, count) => sum + count, 0); },
  summary() { return this.counts.length + ' ' + noun(this.counts.length,['сезон','сезона','сезонов']) + ' · ' + this.total() + ' ' + noun(this.total(),['серия','серии','серий']); },
  path(season, episode) {
    if (!season) return this.catalogPath;
    return '/' + this.id + '/season/' + season + '/' + (episode ? '?episode=' + episode : '');
  },
  episodeTitle(item) {
    if (this.hiddenTitle === item.season + ':' + item.episode) return 'Серия ' + item.episode;
    return episodeTitlesRu[item.season - 1]?.[item.episode - 1] || item.title;
  },
  metadata(season, item) {
    if (item) {
      const name = this.episodeTitle(item);
      return {
        heading: name,
        title: `${this.name} · ${item.season} сезон, ${item.episode} серия · ${name} | Konfoly`,
        description: [`${this.name}, сезон ${item.season}, серия ${item.episode}.`, episodeDescriptionText(item)].filter(Boolean).join(' ')
      };
    }
    return {
      heading: season ? `${this.name} · ${season} сезон` : `${this.name} · Все эпизоды`,
      title: season ? `${this.name} — ${season} сезон, список серий | Konfoly` : `${this.name} — все эпизоды | Konfoly`,
      description: season
        ? `Эпизоды ${season}-го сезона сериала «${this.name}». Названия и описания серий.`
        : `Все эпизоды сериала «${this.name}» по сезонам. Названия и описания серий.`
    };
  }
};

const mentalistPages = {
  ...seriesPages,
  id:'mentalist', name:'Менталист', genitive:'Менталиста', original:'The Mentalist',
  episodeNoun:'эпизод', seriesNoun:'серия', years:'2008–2015', genre:'Детектив', counts:[23,23,24,24,22,22,13],
  homePath:'/mentalist/home/', catalogPath:'/mentalist/', hiddenTitle:'6:8',
  tvmaze:'https://www.tvmaze.com/shows/116/the-mentalist',
  poster:'assets/mentalist-poster.webp?v=20',
  synopsis:'Патрик Джейн помогает калифорнийскому бюро расследований раскрывать преступления. Его главный инструмент — умение замечать то, что ускользает от других.'
};

const grimmPages = {
  ...seriesPages,
  id:'grimm', name:'Гримм', genitive:'Гримма', original:'Grimm',
  episodeNoun:'эпизода', seriesNoun:'серии', years:'2011–2017', genre:'Фэнтези · Детектив', counts:[22,22,22,22,22,13],
  homePath:'/grimm/', catalogPath:'/grimm/episodes/',
  tvmaze:'https://www.tvmaze.com/shows/10/grimm',
  // NBC series artwork displayed on the Apple TV listing.
  poster:'assets/grimm-poster.webp?v=2',
  synopsis:'Детектив Ник Бёркхардт видит на улицах Портленда существ из старых сказок. От тёти он узнаёт, что унаследовал дар Гриммов — охотников, которые веками выслеживали этих чудовищ.'
};
function noun(n, forms) {
  return forms[n%100 >= 11 && n%100 <= 14 ? 2 : n%10 === 1 ? 0 : n%10 >= 2 && n%10 <= 4 ? 1 : 2];
}
const allShows = (typeof library === 'undefined' ? [] : library).map(show => ({
  ...seriesPages, ...show, queryRoutes:true,
  homePath:'/'+show.id+'/', catalogPath:'/'+show.id+'/?season=0',
  path(season = 0, episode) {
    return this.homePath + '?season=' + season + (episode ? '&episode='+episode : '');
  }
}));
allShows.splice(4,0,grimmPages);
allShows.splice(8,0,mentalistPages);

// A canonical URL identifies the actual static document, not a query/hash player state.
// This also keeps both hosting mirrors aligned with the canonical in the generated HTML.
function canonicalDocumentPath(pathname, series) {
  const path = pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
  if (series.queryRoutes) return series.homePath;
  if (path === series.catalogPath) return path;
  for (let season = 1; season <= series.counts.length; season++) {
    if (path === series.path(season)) return path;
  }
  return series.homePath;
}
