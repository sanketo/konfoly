const $ = id => document.getElementById(id);
const series = allShows.find(show => show.id === document.documentElement.dataset.series);
try {
  localStorage.setItem('konfoly-last-series',series.id);
  localStorage.setItem(series.id+'-opened-v1',JSON.stringify({time:Date.now()}));
} catch {}
const providers = providersFor(series.id);
const progressKey = series.id + '-progress-v1';
const catalog = createCatalog(episodeCatalog, episodeTitlesRu, importanceCatalog, series);
const {counts, byId: episodeById, id: episodeId, key} = catalog;
let telegramSync;
const viewer = createViewerStore({
  catalog, episodes: episodeCatalog, providers, rates: playbackRates,
  read: readLocal, write: writeLocal, readLast: () => readPlaybackMemory(progressKey).last,
  writeLast: last => writeLocal(progressKey, {last}),
  onSave: entry => telegramSync?.queue(entry)
});
const {preferences, viewing, saveViewing, historyFor, latestView} = viewer;
let current = viewer.initial;
let catalogSeason = current.season;
let page = 'home';
let shelf = 'all';
const favoritesKey = series.id + '-favorites-v1';
let favorites = readLocal(favoritesKey);
let browserAddress = location.href;
let editEpisode;
function persist() { viewer.persist(current); }
function episodePath(item) { return series.path(item.season,item.episode); }

const player = createPlayback({
  getEpisode: () => current, catalog, preferences, persist, openSources,
  saveViewing, historyFor, onProgress() { refreshHome(); updateWatched(); },
  onGoal: goal => window.konfolyMetricaGoal?.(goal)
});
const {clearMedia, startPlayback, launch, configuredSource} = player;

function setSelectValue(id,value) {
  $(id).value = value;
  window.refreshKinosalSelect?.(id);
}
function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}
const homeMetadata = series.homeMetadata();

function route() {
  browserAddress = location.href;
  const next = chooseRoute(location, platform.start, catalog, series);
  const switchedPage = next.page !== page;
  const changedEpisode = next.item && key(next.item) !== key(current);
  if (next.page !== page || changedEpisode) clearMedia();
  if (next.page !== 'watch' && document.fullscreenElement === $('screen')) document.exitFullscreen().catch(()=>{});
  if (changedEpisode) player.setPosition(0);
  if (next.item) current = next.item;
  if (next.season != null) catalogSeason = next.season;
  page = next.page;
  const canonical = document.querySelector('link[rel="canonical"]');
  const meta = document.querySelector('meta[name="description"]');
  const publicPath = page === 'watch' ? series.path(current.season)
    : page === 'catalog' ? series.path(catalogSeason) : series.homePath;
  const metadata = page === 'watch' ? series.metadata(current.season,current)
    : page === 'catalog' ? series.metadata(catalogSeason) : homeMetadata;
  document.title = metadata.title;
  meta.content = metadata.description;
  // Only change the document identity after client-side navigation to another static
  // page. Direct query/hash views must keep the original HTML canonical.
  const canonicalUrl = new URL(canonicalDocumentPath(location.pathname, series),canonical.href).href;
  if (canonical.href !== canonicalUrl) canonical.href = canonicalUrl;
  const publicView = next.item ? episodePath(next.item) : publicPath;
  window.konfolyMetricaPage?.(page,location.pathname === publicPath ? publicView : null,true);
  for (const panel of document.querySelectorAll('.page')) {
    panel.hidden = panel.id !== page;
    if (switchedPage && !panel.hidden) panel.animate?.(
      [{opacity:.55,transform:'translateY(9px)'},{opacity:1,transform:'translateY(-1px)',offset:.75},{opacity:1,transform:'none'}],
      {duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 330,easing:'cubic-bezier(.22,1,.36,1)'});
  }
  for (const link of document.querySelectorAll('.navigation a')) {
    if (link.dataset.localRoute === 'watch') link.href = episodePath(current);
    if (link.dataset.localRoute === page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  platform.showBack(page !== 'home');
  if (page === 'catalog') renderCatalog();
  else if ($('details-dialog').open) $('details-dialog').close();
  if (page === 'watch') renderWatch();
  else clearEpisodeDisclosure();

  refreshHome();
  persist();
  window.scrollTo(0, page === 'catalog' ? history.state?.catalogY || 0 : 0);
}
function navigate(path) {
  const url = navigationUrl(path, location);
  if (url.href === location.href) return false;
  if (page === 'catalog') {
    history.replaceState({...history.state, catalogY: window.scrollY, shelf}, '');
  }
  history.pushState(null,'',url);
  route();
  return true;
}
function openEpisode(item, time = 0) {
  clearMedia();
  current = item;
  player.setPosition(time);
  if (!navigate(episodePath(item))) route();
}
function renderSeasonProgress(last) {
  const {seasons, completed, total} = viewer.seasonProgress();
  const rail = $('home-seasons');
  const started = seasons.some(season => season.fraction > 0);
  rail.classList.toggle('has-progress', started);
  $('library-summary').textContent = completed ? 'ПРОСМОТРЕНО · ' + completed + ' ИЗ ' + total : 'КАТАЛОГ';
  for (const [index, season] of seasons.entries()) {
    const tile = rail.children[index];
    const done = season.completed === season.total;
    const resume = started && !done && last?.season === index + 1;
    const label = season.completed + ' из ' + season.total;
    tile.classList.toggle('is-complete', done);
    tile.classList.toggle('is-current', resume);
    tile.style.setProperty('--watched', (season.fraction * 100) + '%');
    tile.querySelector('small').textContent = started ? label : 'Сезон · ' + season.total;
    tile.setAttribute('aria-label', 'Сезон ' + (index + 1) + (started ? ', просмотрено ' + label : '') +
      (resume ? ', продолжить с серии ' + last.episode : ''));
    if (resume) {
      const rect = tile.getBoundingClientRect();
      const bounds = rail.getBoundingClientRect();
      if (rect.left < bounds.left || rect.right > bounds.right) {
        rail.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
      }
    }
  }
}

function refreshHome() {
  const last = latestView();
  if (page === 'home') renderSeasonProgress(last);
  $('continue-button').textContent = last ? '▶ Продолжить просмотр' : '▶ Открыть плеер';
  $('continue-info').textContent = last
    ? 'Сезон ' + last.season + ' · Серия ' + last.episode + ' · ' + playbackTime(last.time)
    : series.summary();
  for (const id of ['watch-continue','catalog-continue']) {
    $(id).hidden = !last;
    if (last) $(id).textContent = 'Продолжить просмотр · ' + last.season + '×' + last.episode + ' · ' + playbackTime(last.time);
  }
}
function continueViewing() {
  const last = latestView();
  if (last && ['native','file','custom'].includes(last.source)) preferences.selected = last.source;
  if (last && viewer.validVoice(last.voice)) preferences.voice = last.voice;
  openEpisode(last ? episodeById.get(episodeId(last.season,last.episode)) : current,last?.time || 0);
  if (last && preferences.selected !== 'file') startPlayback();
}
$('continue-button').onclick = continueViewing;
$('watch-continue').onclick = continueViewing;
$('catalog-continue').onclick = continueViewing;
function classification(item) {
  return catalog.classify(item, preferences.importance);
}
function selectShelf(value) {
  shelf = value;
  for (const button of document.querySelectorAll('[data-shelf]')) {
    button.setAttribute('aria-pressed', button.dataset.shelf === value);
  }
}
for (const button of document.querySelectorAll('[data-shelf]')) {
  button.onclick = () => {
    selectShelf(button.dataset.shelf);
    renderCatalog();
  };
}

function paintFavorite(button, item) {
  const saved = Boolean(favorites[key(item)]);
  button.setAttribute('aria-pressed', saved);
  if (button.id === 'save-episode') {
    button.textContent = saved ? 'В избранном' : 'В избранное';
  } else {
    button.setAttribute('aria-label', 'Избранное · сезон ' + item.season + ', серия ' + item.episode);
    button.title = saved ? 'Убрать из избранного' : 'В избранное';
  }
}
function toggleFavorite(button, item) {
  const id = key(item);
  const updated = {...favorites};
  if (updated[id]) delete updated[id];
  else updated[id] = true;
  try {
    localStorage.setItem(favoritesKey, JSON.stringify(updated));
  } catch {
    $(page === 'watch' ? 'source-status' : 'results').textContent = 'Не удалось сохранить избранное в браузере.';
    return;
  }
  favorites = updated;
  paintFavorite(button, item);
  if (page === 'catalog' && shelf === 'saved') {
    const index = [...document.querySelectorAll('.save-card')].indexOf(button);
    renderCatalog();
    const remaining = document.querySelectorAll('.save-card');
    (remaining[Math.min(index, remaining.length - 1)] || document.querySelector('.catalog-recovery button'))?.focus();
  }
}
$('save-episode').onclick = () => toggleFavorite($('save-episode'), current);
window.addEventListener('storage', event => {
  if (event.key !== favoritesKey && event.key !== null) return;
  favorites = readLocal(favoritesKey);
  if (page === 'catalog') renderCatalog();
  if (page === 'watch') paintFavorite($('save-episode'), current);
});

function renderCatalog() {
  $('catalog-title').textContent = series.metadata(catalogSeason).heading;
  const rail = $('seasons');
  if (!rail.childElementCount) {
    for (let season = 0; season <= counts.length; season++) {
      const link = make('a','tonal',season ? season + ' сезон' : 'Все');
      link.href = series.path(season);
      link.dataset.localRoute = '';
      rail.append(link);
    }
  }
  const active = rail.children[catalogSeason];
  if (!active.hasAttribute('aria-current')) {
    rail.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active.setAttribute('aria-current','page');
  }
  if (page === 'catalog') {
    const box = rail.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) {
      rail.scrollLeft += tab.left - box.left + (tab.width - box.width) / 2;
    }
  }
  renderSeasonRatings(catalogSeason);
  $('toggle-important').setAttribute('aria-pressed',preferences.hideImportance);
  $('toggle-important').textContent = preferences.hideImportance ? 'Показать пометки' : 'Скрыть пометки';
  const importantOnly = $('important-filter').checked;
  const unwatchedOnly = $('unwatched-filter').checked;
  const {rows, otherCount, total} = catalog.search({
    shelf, favorites, query: $('search').value, season: catalogSeason, importantOnly, unwatchedOnly,
    spoilers: preferences.spoilers, history: viewing, overrides: preferences.importance
  });
  $('results').textContent = rows.length + ' из ' + total;
  if (rows.length) {
    $('episodes').replaceChildren(...rows.map(episodeCard));
    return;
  }

  const empty = make('section','empty catalog-empty');
  const actions = make('div','catalog-recovery');
  let hint = 'Попробуй другое название или номер серии, например S02E03.';
  const filtered = importantOnly || unwatchedOnly || shelf !== 'all';
  if (otherCount) {
    hint = 'Совпадения в других сезонах: ' + otherCount + '.';
    const all = make('a','filled','Искать во всех сезонах');
    all.href = series.path(0);
    all.dataset.localRoute = '';
    actions.append(all);
  } else if (shelf === 'saved' && !Object.keys(favorites).length) {
    hint = 'Нажми на закладку в углу карточки. Избранное хранится в этом браузере.';
  } else if (shelf === 'started' && !$('search').value && !importantOnly) {
    hint = 'Здесь появятся серии, которые ты начал смотреть и ещё не закончил.';
  } else if (filtered) {
    hint = 'Сними один из фильтров или сбрось их вместе с поиском.';
  }
  const reset = make('button',otherCount ? 'tonal' : 'filled',
    filtered ? 'Сбросить поиск и фильтры' : 'Очистить поиск');
  reset.onclick = () => {
    selectShelf('all');
    $('important-filter').checked = $('unwatched-filter').checked = false;
    $('search').value = '';
    $('search').dispatchEvent(new Event('input'));
    $('search').focus();
  };
  actions.append(reset);
  empty.append(make('h2',null,'Серии не найдены'),make('p','muted',hint),actions);
  $('episodes').replaceChildren(empty);
}
function visibleTitle(item) {
  return catalog.visibleTitle(item, preferences.spoilers);
}
function episodeCard(item) {
  const card = make('article','episode-card');
  const link = make('a','episode-open');
  link.href = episodePath(item);
  link.dataset.localRoute = '';
  link.setAttribute('aria-label','Открыть сезон ' + item.season + ', серия ' + item.episode);
  if (key(item) === key(current)) link.setAttribute('aria-current','true');
  const image = make('img','episode-image');
  image.classList.add('pending');
  image.onload = () => image.classList.remove('pending');
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.onerror = () => image.replaceWith(make('div','episode-placeholder',String(item.episode).padStart(2,'0')));
  image.src = item.image;
  link.append(image);
  const copy = make('div','episode-copy');
  const record = historyFor(item);
  copy.append(make('strong',null,'С' + item.season + ' · Серия ' + item.episode));
  const name = visibleTitle(item);
  copy.append(make('h2','episode-name',name || 'Название скрыто'));
  const summary = episodeDescriptionText(item);
  if (summary) copy.append(make('p','episode-summary',summary));
  const timeToResume = catalog.resumeTime(record);
  const time = record.duration > 0 ? Math.max(1,Math.round(record.duration/60)) + ' мин' : '≈ 43 мин';
  const durationLabel = timeToResume ? 'Продолжить с ' + playbackTime(timeToResume)
    : time + (record.completed ? ' · Просмотрено' : '');
  copy.append(make('p','episode-duration', durationLabel));
  if (record.duration > 0 && (record.time > 0 || record.completed)) {
    const progress = make('progress');
    progress.max = record.duration;
    progress.value = record.completed ? record.duration : record.time;
    progress.setAttribute('aria-label','Прогресс серии');
    copy.append(progress);
  }
  link.append(copy);
  const meta = make('div','episode-meta');
  const importance = classification(item).importance;
  const button = make('button','importance-button ' + importance,['key','important'].includes(importance) ? importanceLabels[importance] : 'О серии');
  button.onclick = () => showImportance(item);
  if (!preferences.hideImportance) meta.append(button);
  const rating = ratingBadge(episodeRatingSource,externalRatingData.episodes[key(item)]);
  if (rating) meta.append(rating);
  const save = make('button','save-card');
  save.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 4Q6 3 7 3H17Q18 3 18 4V21L12 17L6 21Z"/></svg>';
  paintFavorite(save, item);
  save.onclick = () => toggleFavorite(save, item);
  if (timeToResume) {
    link.setAttribute('aria-label', link.getAttribute('aria-label') + ', продолжить с ' + playbackTime(timeToResume));
    link.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openEpisode(item, timeToResume);
    });
  }
  card.append(link, save, meta);
  return card;
}
$('toggle-important').onclick = () => {
  preferences.hideImportance = !preferences.hideImportance;
  persist();
  renderCatalog();
};
for (const id of ['search','important-filter','unwatched-filter']) $(id).addEventListener('input',renderCatalog);
let importanceRevealed = false;
function showImportance(item) {
  editEpisode = item;
  setSelectValue('importance-override',preferences.importance[key(item)] || '');
  renderImportance(preferences.spoilers);
  openSheet('details-dialog');
}
function renderImportance(reveal = importanceRevealed) {
  const info = classification(editEpisode);
  importanceRevealed = Boolean(reveal && info.importanceReason);
  const details = $('importance-details');
  const confidence = {high:'Высокая',medium:'Средняя',unknown:'Недостаточно данных',manual:'Ручная отметка'};
  details.replaceChildren(make('strong',null,importanceLabels[info.importance]),make('p','muted','Уверенность · ' + confidence[info.confidence]));
  if (importanceRevealed) {
    details.append(make('p',null,info.importanceReason));
    if (info.source) details.append(plotSource(info.source,'Синопсис в TVmaze ↗'));
  }
  const revealButton = $('reveal-details');
  revealButton.hidden = !info.importanceReason;
  revealButton.textContent = importanceRevealed ? 'Скрыть сюжетное обоснование' : 'Показать сюжетное обоснование';
  revealButton.setAttribute('aria-expanded',String(importanceRevealed));
}
$('reveal-details').onclick = () => renderImportance(!importanceRevealed);
$('details-dialog').addEventListener('close',() => {
  importanceRevealed = false;
  editEpisode = null;
  $('importance-details').replaceChildren();
  $('reveal-details').setAttribute('aria-expanded','false');
});
$('importance-override').onchange = event => {
  const value = event.target.value;
  if (value) preferences.importance[key(editEpisode)] = value;
  else delete preferences.importance[key(editEpisode)];
  persist();
  renderImportance();
  renderCatalog();
};

function moveEpisode(direction) {
  let index = episodeCatalog.indexOf(current);
  const combined = series.id === 'mentalist' && preferences.selected === 'native' && preferences.voice === 'ТВ3';
  if (combined && current.season === 3 && current.episode >= 23) {
    index = episodeCatalog.indexOf(episodeById.get(direction > 0 ? '3:24' : '3:23'));
  }
  let item = episodeCatalog[index + direction];
  if (direction < 0 && combined && key(current) === '4:1') item = episodeById.get('3:23');
  if (item) openEpisode(item);
}
$('previous').onclick = () => moveEpisode(-1);
$('next').onclick = () => moveEpisode(1);
function updateWatched() {
  const completed = historyFor(current).completed;
  $('mark-watched').textContent = completed ? '✓ Просмотрено' : 'Отметить просмотренной';
  $('mark-watched').setAttribute('aria-pressed',Boolean(completed));
}
$('mark-watched').onclick = () => {
  saveViewing({...historyFor(current),season:current.season,episode:current.episode,completed:!historyFor(current).completed});
  updateWatched();
  revealState($('mark-watched'));
};
const episodeRecaps = {
  '4:11': {
    source:'https://en.wikipedia.org/wiki/The_Mentalist_season_4#Episodes',
    paragraphs:[
      'Адвокат Олтон Крик обращается к команде после угроз. Когда детективы приходят на встречу, его лодка взрывается. Под подозрение попадают деловой партнёр Крика и люди, связанные с его подпольными покерными играми. Чо обращается за помощью к Саммер, которая знала Крика.',
      'Параллельно агент Дарси расследует убийство Панзера. Джейн получает запись слежки за ней и понимает, что Красный Джон посылает ему предупреждение. Дарси отказывается отступить. Чтобы увести её со следа, Джейн подбрасывает улики и подделывает признание Тома Майера, отца первой жертвы Панзера, который к этому моменту уже погиб.',
      'Дело Крика приводит к его коллеге Колетт. Финансовые улики и её реакция на разговор о Саммер выдают мотив. Колетт убила Крика из ревности, и её арестовывают.'
    ]
  }
};
// Keep real spoiler text out of the rendered DOM until the corresponding disclosure is open.
let plotEntry = null;
let revealedTitle = null;
function plotSource(url,label) {
  const link = make('a',null,label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}
function renderEpisodeTitle(item) {
  if (revealedTitle !== key(item)) revealedTitle = null;
  const title = catalog.visibleTitle(item,preferences.spoilers || revealedTitle === key(item));
  $('episode-title').textContent = title || 'Серия ' + item.episode;
  const original = $('episode-title-original');
  original.hidden = !title || title === item.title;
  original.textContent = original.hidden ? '' : item.title;
  const button = $('reveal-episode-title');
  button.hidden = preferences.spoilers || key(item) !== series.hiddenTitle;
  button.textContent = revealedTitle ? 'Скрыть название' : 'Показать название (спойлер)';
  button.setAttribute('aria-expanded',String(revealedTitle === key(item)));
}
$('reveal-episode-title').onclick = () => {
  revealedTitle = revealedTitle === key(current) ? null : key(current);
  renderEpisodeTitle(current);
};
function paintEpisodePlot() {
  const plot = $('episode-plot');
  const content = $('plot-content');
  content.replaceChildren();
  $('plot-warning').textContent = plot.open && !plot.hidden ? 'Спойлеры · скрыть' : 'Спойлеры · показать';
  if (plot.hidden || !plot.open || !plotEntry) return;
  const {reason,reasonSource,paragraphs,recapSource} = plotEntry;
  if (reason) {
    if (paragraphs.length) content.append(make('strong',null,'Почему серия важна'));
    content.append(make('p',null,reason));
    if (reasonSource) content.append(plotSource(reasonSource,'Синопсис в TVmaze ↗'));
  }
  if (paragraphs.length) {
    if (reason) content.append(make('strong',null,'Пересказ'));
    content.append(...paragraphs.map(text => make('p',null,text)));
    if (recapSource) content.append(plotSource(recapSource,'Источник пересказа ↗'));
  }
}
function clearEpisodeDisclosure() {
  revealedTitle = null;
  $('episode-title').textContent = '';
  $('episode-title-original').textContent = '';
  $('episode-title-original').hidden = true;
  $('reveal-episode-title').hidden = true;
  $('reveal-episode-title').setAttribute('aria-expanded','false');
  const plot = $('episode-plot');
  plotEntry = null;
  plot.open = false;
  plot.hidden = true;
  delete plot.dataset.episode;
  paintEpisodePlot();
}
function renderEpisodePlot(item) {
  const plot = $('episode-plot');
  const changed = plot.dataset.episode !== key(item);
  const recap = series.id === 'mentalist' ? episodeRecaps[key(item)] : null;
  const paragraphs = (recap?.paragraphs || item.recap || []).filter(text => typeof text === 'string' && text.trim());
  const info = classification(item);
  const reason = info.importanceReason?.trim();
  plotEntry = {paragraphs,reason,reasonSource:info.source,recapSource:recap?.source};
  plot.dataset.episode = key(item);
  plot.hidden = !paragraphs.length && !reason;
  $('plot-heading').textContent = paragraphs.length ? 'Сюжет и развязка' : 'Сюжетная значимость';
  if (plot.hidden) plot.open = false;
  else if (changed) plot.open = preferences.spoilers;
  paintEpisodePlot();
}
$('episode-plot').addEventListener('toggle',paintEpisodePlot);
function renderWatch() {
  paintFavorite($('save-episode'), current);
  const index = episodeCatalog.indexOf(current);
  $('episode-number').textContent = 'СЕЗОН ' + current.season + ' · СЕРИЯ ' + current.episode;
  renderEpisodeTitle(current);
  const description = $('episode-description');
  description.textContent = episodeDescriptionText(current);
  description.hidden = !description.textContent;
  if (!description.hidden && current.descriptionSource) {
    const sourceInfo = current.descriptionSource;
    const source = make('a','muted',sourceInfo.name === 'Wikipedia contributors' ? 'Википедия ↗' : 'TVmaze ↗');
    source.href = sourceInfo.url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.title = 'Источник · Краткое изложение на русском · ' + sourceInfo.license;
    const credit = make('small');
    credit.append(source);
    description.append(' ',credit);
  }
  renderEpisodeRatings(current);
  renderEpisodePlot(current);
  $('episode-season-link').href = series.path(current.season);
  $('share-link').href = episodePath(current);
  $('share-link').onclick = async event => {
    if (!navigator.clipboard?.writeText) return;
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(new URL(episodePath(current),location.href).href);
      $('source-status').textContent = 'Ссылка на серию скопирована';
    } catch { $('source-status').textContent = 'Ссылку можно скопировать из адресной строки'; }
  };
  $('previous').disabled = index === 0;
  $('next').disabled = index === episodeCatalog.length-1;
  updateWatched();
  player.showIdle();
  $('watch-voice').parentElement.querySelector('details').open = false;
  if (series.id === 'mentalist') { setSelectValue('voice',preferences.voice); syncWatchVoice(); }
  else void loadVoices();
  if (!player.active && preferences.selected === 'native' && missingFromPlaylist(series.id,current)) {
    $('source-status').textContent = 'При последней проверке серии не было у поставщика. Можно повторить запрос, выбрать свой файл или ссылку.';
  }
}
function openSheet(id) {
  const sheet = $(id);
  if (!sheet.open) sheet.showModal();
  platform.showBack(true);
}
function showSourceForm(id) {
  $('source-form').hidden = id !== 'custom';
  $('alloha-form').hidden = id !== 'alloha';
  if (id === 'custom') $('source-url').focus();
  if (id === 'alloha') $('alloha-url').focus();
}
function syncWatchVoice() {
  const target = $('watch-voice');
  target.replaceChildren(...Array.from($('voice').options,option => option.cloneNode(true)));
  setSelectValue('watch-voice',preferences.voice);
}
$('watch-voice').onchange = event => {
  setSelectValue('voice',event.target.value);
  $('voice').dispatchEvent(new Event('change',{bubbles:true}));
};
let voiceRequest;
async function loadVoices() {
  voiceRequest?.abort();
  const controller = new AbortController();
  voiceRequest = controller;
  const episode = current;
  const timeout = setTimeout(() => controller.abort(),12000);
  const announce = text => {
    $('voice-status').textContent = text;
    $('watch-voice-status').textContent = text;
  };
  const select = $('voice');
  function fill(voices) {
    const options = [new Option('Автоматически','auto')];
    if (preferences.voice !== 'auto' && !voices.includes(preferences.voice)) {
      options.push(new Option(preferences.voice,preferences.voice));
    }
    for (const voice of voices) options.push(new Option(voice,voice));
    select.replaceChildren(...options);
    setSelectValue('voice',preferences.voice);
    syncWatchVoice();
  }
  fill([]);
  announce('Проверяем озвучки…');
  try {
    const {items} = await nativePlaylist({...episode,seriesId:series.id},controller.signal);
    if (voiceRequest !== controller || episode !== current) return;
    const voiceNames = series.id !== 'mentalist' ? items.map(nativeVoiceName) : items.map(item => item.voiceStudio);
    const voices = [...new Set(voiceNames.filter(viewer.validVoice))];
    fill(voices);
    announce(preferences.voice !== 'auto' && !voices.includes(preferences.voice)
      ? 'Выбранной озвучки у этой серии нет. Выбери другую или включи автоматический подбор.'
      : voices.length ? '' : 'Источник не указал название озвучки этой серии.');
  } catch {
    if (voiceRequest === controller) announce('Список озвучек недоступен. Повторить можно в «Источниках».');
  } finally {
    clearTimeout(timeout);
    if (voiceRequest === controller) voiceRequest = null;
  }
}
$('sources-dialog').addEventListener('close',() => {
  voiceRequest?.abort();
  voiceRequest = null;
});
function openSources(form = null) {
  $('source-form').hidden = form !== 'custom';
  $('alloha-form').hidden = form !== 'alloha';
  $('alloha-url').value = preferences.alloha;
  $('source-error').textContent = '';
  if (series.id !== 'mentalist') void loadVoices();
  else setSelectValue('voice',preferences.voice);

  const source = configuredSource();
  setSelectValue('source-kind',source?.kind || 'video');
  $('source-url').value = source?.url || '';
  $('provider-list').replaceChildren(...providers.map(provider => {
    const row = make('div','provider-item');
    row.append(make('strong',null,provider.title + (provider.id === preferences.selected ? ' · выбрано' : '')),make('p','muted',provider.detail));
    const action = make('button','tonal',provider.id === 'alloha' && preferences.alloha ? 'Открыть' : provider.action);
    action.onclick = () => {
      if (provider.id === 'custom' || (provider.id === 'alloha' && !preferences.alloha)) {
        showSourceForm(provider.id);
        return;
      }
      const time = player.position;
      $('sources-dialog').close();
      if (page !== 'watch') openEpisode(current);
      launch(provider.id,time);
    };
    row.append(action);
    if (provider.id === 'alloha' && preferences.alloha) {
      const change = make('button','text-action','Сменить ссылку');
      change.onclick = () => showSourceForm('alloha');
      row.append(change);
    }
    return row;
  }));
  openSheet('sources-dialog');
  if (form) showSourceForm(form);
}
$('open-sources').onclick = () => openSources();
$('settings-sources').onclick = () => openSources();
$('voice').onchange = event => {
  if ($('voice-status')) $('voice-status').textContent = '';
  $('watch-voice-status').textContent = '';
  preferences.voice = event.target.value;
  syncWatchVoice();
  persist();
  if (page === 'watch' && preferences.selected === 'native' && player.active) {
    player.relaunch('native',player.position);
  }
};
$('alloha-form').onsubmit = event => {
  event.preventDefault();
  const value = $('alloha-url').value.trim();
  if (!mediaAddress(value,current.season,current.episode)) {
    shakeField($('alloha-url'));
    $('source-error').textContent = 'Введи действительную HTTPS-ссылку для вставки Alloha.';
    return;
  }
  preferences.alloha = value;
  const time = player.position;
  $('sources-dialog').close();
  if (page !== 'watch') openEpisode(current);
  launch('alloha',time);
};
$('source-form').onsubmit = event => {
  event.preventDefault();
  const url = $('source-url').value.trim();
  if (!mediaAddress(url,current.season,current.episode)) {
    shakeField($('source-url'));
    $('source-error').textContent = 'Введи действительный HTTPS-адрес.';
    return;
  }
  const source = {url,kind:$('source-kind').value};
  if (/{season}|{episode}/.test(url)) {
    preferences.template = source;
    delete preferences.sources[key(current)];
  } else preferences.sources[key(current)] = source;
  const time = player.position;
  $('sources-dialog').close();
  if (page !== 'watch') openEpisode(current);
  launch('custom',time);
};
$('file').onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  const time = player.position;
  if (page !== 'watch') openEpisode(current);
  player.openFile(file, time);
  event.target.value = '';
};
function applyTheme() {
  const theme = preferences.theme === 'auto'
    ? platform.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : preferences.theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
  platform.applyChrome();
}
setSelectValue('theme',preferences.theme);
$('theme').onchange = event => {preferences.theme=event.target.value;persist();applyTheme()};
$('theme-toggle').onclick = () => {
  setSelectValue('theme',document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  $('theme').onchange({target:$('theme')});
};
const design = readDesign(preferences.newYear);
function paintDesign() {
  for (const id of ['accent','seasonal','playerStyle']) setSelectValue(id,design[id]);
  $('effects').checked = design.effects;
  applyDesign(design);
  applyTheme();
}
function saveDesign() {
  try { localStorage.setItem('konfoly-design-v1',JSON.stringify(design)); } catch {}
  paintDesign();
}
for (const id of Object.keys(appearanceDefaults)) {
  $(id).onchange = event => {
    design[id] = id === 'effects' ? event.target.checked : event.target.value;
    saveDesign();
  };
}
$('reset-design').onclick = () => {
  Object.assign(design,appearanceDefaults);
  setSelectValue('theme','auto');
  preferences.theme = 'auto';
  preferences.newYear = false;
  persist();
  saveDesign();
};
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    // The global catalogue settings may have changed while this page was cached.
    const appearance = readLocal('konfoly-appearance-v1');
    const legacy = readLocal('mentalist-personal-v1');
    const theme = appearance.theme ?? legacy.theme;
    const spoilers = (appearance.spoilers ?? legacy.spoilers) === true;
    const changed = preferences.spoilers !== spoilers;
    preferences.theme = ['auto','light','dark'].includes(theme) ? theme : 'auto';
    preferences.newYear = (appearance.newYear ?? legacy.newYear) === true;
    preferences.spoilers = spoilers;
    setSelectValue('theme',preferences.theme);
    $('spoilers').checked = spoilers;
    Object.assign(design,readDesign(preferences.newYear));
    paintDesign();
    if (changed) {
      clearEpisodeDisclosure();
      if (page === 'watch') renderWatch();
      if (page === 'catalog') renderCatalog();
      else $('episodes').replaceChildren();
    }
  }
});
$('spoilers').checked = preferences.spoilers;
$('spoilers').onchange = event => {
  preferences.spoilers = event.target.checked;
  // Changing the default must discard a previously opened one-episode disclosure.
  clearEpisodeDisclosure();
  if (page === 'watch') renderWatch();
  if (page === 'catalog') renderCatalog();
  else $('episodes').replaceChildren();
  persist();
};
matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyTheme);
for (const sheet of document.querySelectorAll('dialog')) sheet.addEventListener('close',() => platform.showBack(page !== 'home'));
platform.configure(() => {
  const sheet = document.querySelector('dialog[open]');
  if (sheet) sheet.close();
  else navigate(page === 'watch' ? series.path(current.season) : series.homePath);
},applyTheme,telegram => {
  if (!location.hash || location.hash.startsWith('#tgWebApp')) route();
  else platform.showBack(page !== 'home');
  if (!telegram.isVersionAtLeast?.('6.9') || !telegram.CloudStorage) return;
  telegramSync = createTelegramSync(telegram.CloudStorage,{
    seriesId:series.id, limits:counts,
    onStatus(message){ $('sync-status').textContent = message; },
    onMerge(entries){
      viewer.merge(entries);
      refreshHome();
      if (page === 'catalog') renderCatalog();
      if (page === 'watch') updateWatched();
    }
  });
  void telegramSync.pull();
  telegram.onEvent('activated',() => void telegramSync.pull());
  telegram.onEvent('deactivated',() => void telegramSync.flush());
  document.addEventListener('visibilitychange',() => {
    if (document.visibilityState === 'hidden') void telegramSync.flush();
  });
});
document.querySelector('.skip').onclick = event => {event.preventDefault();$('content').focus()};
document.addEventListener('click',event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.('a[data-local-route]');
  if (!link) return;
  event.preventDefault();
  if (link.closest('.season-tiles, .segments')) platform.tap();
  navigate(link.getAttribute('href'));
});
function browserRoute() {
  if (location.href === browserAddress) return;
  if (history.state?.shelf) selectShelf(history.state.shelf);
  route();
}
window.addEventListener('popstate',browserRoute);
window.addEventListener('hashchange',browserRoute);
paintDesign();
renderSeriesRatings();
const initialRoute = chooseRoute(location,platform.start,catalog,series);
const savedResume = resumeRecordFor(series);
const matchingResume = initialRoute.page === 'watch' && initialRoute.item && savedResume &&
  key(initialRoute.item) === key(savedResume) ? savedResume : null;
const explicitResume = consumeCatalogueResume(matchingResume);
if (matchingResume) {
  current = initialRoute.item;
  player.setPosition(matchingResume.time);
  // Ordinary links prepare the saved position but preserve the user's current
  // source/voice. Only an explicit resume restores the previous playback setup.
  if (explicitResume) {
    preferences.selected = matchingResume.source;
    if (viewer.validVoice(matchingResume.voice)) preferences.voice = matchingResume.voice;
  }
}
route();
if (explicitResume && page === 'watch' && preferences.selected !== 'file') startPlayback();

// Animate only changes initiated after the initial render.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function revealState(element) {
  if (reduceMotion.matches || !element.animate) return;
  element.animate([
    {opacity:.35,filter:'blur(4px)',translate:'0 4px'},
    {opacity:1,filter:'blur(0)',translate:'0 0'}
  ],{duration:230,easing:'ease-out'});
}
function shakeField(input) {
  if (!reduceMotion.matches && input.animate) {
    input.animate([0,-6,5,-3,2,0].map(x => ({translate:x + 'px 0'})),300);
  }
}
for (const id of ['source-url','alloha-url']) {
  $(id).addEventListener('invalid', event => shakeField(event.target));
}
for (const id of ['source-status','sync-status']) {
  const status = $(id);
  new MutationObserver(() => revealState(status)).observe(status,{childList:true});
}
let lastSearch = $('search').value;
$('search').addEventListener('input',event => {
  if (lastSearch && !event.target.value) revealState(event.target);
  lastSearch = event.target.value;
});

const posterFrame = document.querySelector('.hero-poster');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
posterFrame.addEventListener('pointermove',event => {
  if (reduceMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
  const box = posterFrame.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  posterFrame.style.setProperty('--tilt-x',(0.5-y)*9 + 'deg');
  posterFrame.style.setProperty('--tilt-y',(x-0.5)*9 + 'deg');
  posterFrame.style.setProperty('--glint',x*100 + '% ' + y*100 + '%');
});
