// Static data is indexed once. History, spoiler preferences and overrides change at runtime.
function createCatalog(episodes, titlesRu, importance) {
  const counts = [];
  const byId = new Map();
  const id = (season, episode) => season + ':' + episode;
  const key = item => id(item.season, item.episode);
  const normalize = text => text.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');
  const title = item => titlesRu[item.season - 1]?.[item.episode - 1] || item.title;
  const hidden = (item, spoilers) => !spoilers && item.season === 6 && item.episode === 8;

  const index = episodes.map(item => {
    counts[item.season - 1] = (counts[item.season - 1] || 0) + 1;
    byId.set(key(item), item);
    return {
      item,
      names: [...new Set([title(item), item.title].filter(Boolean))].map(normalize),
      description: normalize(item.description || '')
    };
  });

  function classify(item, overrides) {
    const base = importance[key(item)];
    const override = overrides[key(item)];
    return {
      importance: override || base?.importance || 'unconfirmed',
      importanceReason: base?.importanceReason,
      source: base?.source,
      confidence: override ? 'manual' : base?.confidence || 'unknown'
    };
  }

  function matcher(query, spoilers) {
    const text = normalize(query.trim());
    if (!text) return () => true;
    const code = /^s(\d+)\s*e(\d+)$/.exec(text) || /^(\d+)\s*[xх×:]\s*(\d+)$/.exec(text);
    if (code) {
      const target = byId.get(id(Number(code[1]), Number(code[2])));
      return entry => entry.item === target;
    }
    const number = /^(?:серия\s*)?(\d+)$/.exec(text);
    if (number) {
      const episode = Number(number[1]);
      return entry => entry.item.episode === episode;
    }
    return ({item, names, description}) => description.includes(text) ||
      (!hidden(item, spoilers) && names.some(name => name.includes(text)));
  }

  function search({query = '', season = 0, importantOnly, unwatchedOnly,
                   spoilers, history = {}, overrides = {}} = {}) {
    const matches = matcher(query, spoilers);
    const rows = [];
    let otherCount = 0;
    for (const entry of index) {
      const {item} = entry;
      if (!matches(entry)) continue;
      if (unwatchedOnly && history[key(item)]?.completed) continue;
      if (importantOnly && !['key', 'important'].includes(classify(item, overrides).importance)) continue;
      if (season && item.season !== season) otherCount++;
      else rows.push(item);
    }
    return {rows, otherCount, total: season ? counts[season - 1] || 0 : episodes.length};
  }

  return {
    counts, byId, id, key, classify, search,
    visibleTitle: (item, spoilers) => hidden(item, spoilers) ? '' : title(item)
  };
}
