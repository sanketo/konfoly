function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function writeLocal(key,value) {
  try { localStorage.setItem(key,JSON.stringify(value)); } catch {}
}

function createViewerStore({catalog, episodes, providers, rates, read, write, readLast, writeLast, onSave}) {
  const {seriesId} = catalog;
  const settingsKey = seriesId + '-personal-v1';
  const historyKey = seriesId + '-history-v2';
  const saved = read(settingsKey);
  const appearance = read('konfoly-appearance-v1');
  const legacy = seriesId === 'mentalist' ? saved : read('mentalist-personal-v1');
  const theme = appearance.theme ?? legacy.theme;
  const validVoice = voice => seriesId === 'mentalist'
    ? ['ТВ3','Universal Russia','TVShows'].includes(voice)
    : typeof voice === 'string' && voice.length > 0 && voice.length <= 100;
  const viewing = read(historyKey);
  const previousView = readLast();
  if (previousView && catalog.byId.has(catalog.key(previousView)) && !viewing[catalog.key(previousView)]) {
    viewing[catalog.key(previousView)] = previousView;
  }
  const preferences = {
    theme:['auto','dark','light'].includes(theme) ? theme : 'auto',
    newYear: (appearance.newYear ?? legacy.newYear) === true,
    spoilers: (appearance.spoilers ?? legacy.spoilers) === true,
    hideImportance: saved.hideImportance === true,
    sources:saved.sources || {},
    template:saved.template || null,
    alloha:typeof saved.alloha === 'string' ? saved.alloha : '',
    importance:saved.importance || {},
    selected:providers.some(provider => provider.id === saved.selected) ? saved.selected : 'native',
    voice:validVoice(saved.voice) ? saved.voice : (seriesId === 'mentalist' ? 'ТВ3' : 'auto'),
    quality:nativeQualityPreference(saved.quality),
    rate:rates.includes(saved.rate) ? saved.rate : 1,
    volume:typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : 1
  };

  function persist(current) {
    preferences.quality = nativeQualityPreference(preferences.quality);
    const {theme, newYear, spoilers} = preferences;
    if (theme !== appearance.theme || newYear !== appearance.newYear || spoilers !== appearance.spoilers) {
      Object.assign(appearance,{theme,newYear,spoilers});
      write('konfoly-appearance-v1',appearance);
    }
    write(settingsKey,{...saved,...preferences,season:current.season,episode:current.episode});
  }
  function refreshHistory() {
    // Another tab may have saved since this store was opened.
    for (const [id, entry] of Object.entries(read(historyKey))) {
      if (entry && (!viewing[id] || (viewing[id].updatedAt || 0) <= (entry.updatedAt || 0))) {
        viewing[id] = entry;
      }
    }
  }
  function saveViewing(entry) {
    entry = { ...entry, updatedAt:entry.updatedAt || Date.now() };
    refreshHistory();
    viewing[catalog.key(entry)] = entry;
    write(historyKey,viewing);
    onSave(entry);
  }
  function historyFor(item) { return viewing[catalog.key(item)] || {}; }
  function latestView() {
    const last = readLast();
    if (last && !last.completed && catalog.byId.has(catalog.key(last))) return last;
    if (!last) return null;
    const completed = catalog.byId.get(catalog.key(last));
    const combinedFinale = seriesId === 'mentalist' && last.season === 3 && last.episode === 23 && last.source === 'native' && last.voice === 'ТВ3';
    const next = completed && episodes[episodes.indexOf(completed) + (combinedFinale ? 2 : 1)];
    return next ? {...next,time:0} : null;
  }

  function seasonProgress() {
    const seasons = catalog.counts.map(total => ({total, completed:0, fraction:0}));
    let completed = 0;
    for (const item of episodes) {
      const entry = viewing[catalog.key(item)];
      if (!entry) continue;
      const season = seasons[item.season - 1];
      if (entry.completed) {
        season.completed++;
        completed++;
      } else if (Number.isFinite(entry.time) && entry.time > 0 &&
                 Number.isFinite(entry.duration) && entry.duration > 0) {
        season.fraction += Math.min(1, entry.time / entry.duration);
      }
    }
    for (const season of seasons) {
      season.fraction = (season.completed + season.fraction) / season.total;
    }
    return {seasons, completed, total:episodes.length};
  }

  function merge(entries) {
    refreshHistory();
    const previousLast = readLast();
    let last = previousLast;
    let changed = false;
    for (const entry of entries) {
      const id = catalog.key(entry);
      if (!catalog.byId.has(id) || (viewing[id]?.updatedAt || 0) >= entry.updatedAt) continue;
      viewing[id] = entry;
      changed = true;
      if (!last || (last.updatedAt || 0) < entry.updatedAt) last = entry;
    }
    if (changed) write(historyKey, viewing);
    if (last !== previousLast) writeLast(last);
  }

  return {
    initial: catalog.byId.get(catalog.key(saved)) || episodes[0],
    preferences, viewing, persist, validVoice, saveViewing, historyFor, latestView, seasonProgress, merge
  };
}
