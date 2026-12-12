function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function writeLocal(key,value) {
  try { localStorage.setItem(key,JSON.stringify(value)); } catch {}
}

function createViewerStore({catalog, episodes, providers, rates, read, write, readLast, writeLast, onSave}) {
  const settingsKey = 'mentalist-personal-v1';
  const historyKey = 'mentalist-history-v2';
  const saved = read(settingsKey);
  const viewing = read(historyKey);
  const previousView = readLast();
  if (previousView && !viewing[catalog.key(previousView)]) {
    viewing[catalog.key(previousView)] = previousView;
  }
  const preferences = {
    theme:['auto','dark','light'].includes(saved.theme) ? saved.theme : 'auto',
    newYear: saved.newYear === true,
    spoilers: saved.spoilers === true,
    hideImportance: saved.hideImportance === true,
    sources:saved.sources || {},
    template:saved.template || null,
    alloha:typeof saved.alloha === 'string' ? saved.alloha : '',
    importance:saved.importance || {},
    selected:providers.some(provider => provider.id === saved.selected) ? saved.selected : 'native',
    voice:['ТВ3','Universal Russia','TVShows'].includes(saved.voice) ? saved.voice : 'ТВ3',
    quality:saved.quality === 'hd' ? 'hd' : 'fullhd',
    rate:rates.includes(saved.rate) ? saved.rate : 1,
    volume:typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : 1
  };

  function persist(current) {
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
    const combinedFinale = last.season === 3 && last.episode === 23 && last.source === 'native' && last.voice === 'ТВ3';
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
    preferences, viewing, persist, saveViewing, historyFor, latestView, seasonProgress, merge
  };
}
