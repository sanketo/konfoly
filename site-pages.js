// Shared by the static page builder and the browser. Each page loads one show’s catalog.
const seriesPages = {
  homeMetadata() {
    return {
      title: this.name + ' — сезоны и эпизоды | Konfoly',
      description: `Konfoly — каталог сериала «${this.name}» (${this.original}, ${this.years}). Все ${this.counts.length} сезонов и ${this.total()} ${this.episodeNoun} с описаниями, оценками и сохранением прогресса просмотра.`
    };
  },
  total() { return this.counts.reduce((sum, count) => sum + count, 0); },
  summary() { return this.counts.length + ' сезонов · ' + this.total() + ' ' + this.seriesNoun; },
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
        description: [`${this.name}, сезон ${item.season}, серия ${item.episode}.`, item.description].filter(Boolean).join(' ')
      };
    }
    return {
      heading: season ? `${this.name} · ${season} сезон` : `Все эпизоды «${this.genitive}»`,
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
  homePath:'/', catalogPath:'/mentalist/', hiddenTitle:'6:8',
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
