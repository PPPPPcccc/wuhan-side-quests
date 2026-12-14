const questCards = (() => {
  const labels = { outings: "外出", campus: "校园", films: "影视", other: "其他" };
  const fields = {
    outings: ["title", "station", "place", "note", "visit"],
    campus: ["title", "place", "duration", "note"],
    films: ["title"],
    other: ["title", "duration", "note"]
  };
  const entryNotes = {
    华师: "桂子山校区可持本人身份证，从开放校门刷证步行入校。",
    华科: "主校区先在校门扫码登记，再刷本人身份证。",
    武理: "可持本人身份证，从开放校门刷证步行入校。",
    华农: "文治街站出站后乘公交至珞狮南路华中农大站。西大门可刷本人身份证步行入校。",
    华农博: "文治街站出站后乘公交至珞狮南路华中农大站。西大门可刷本人身份证步行入校。另查华农博物馆开放与预约。",
    财大: "带本人身份证，从开放主校门刷证步行入校。",
    馆: "先查看场馆当日开放、预约和证件要求。",
    门: "先查看当天开放时间与入场方式。",
    票: "入场前查看当天票务和开放时段。"
  };

  const rows = text => text.trim().split(/\r?\n/);
  const defaults = [];
  let station = "";
  for (const line of rows(questData.outing)) {
    if (line.startsWith("@")) {
      station = line.slice(1);
      continue;
    }
    const [place, title, note, entry = ""] = line.split("｜");
    defaults.push({ kind: "outings", station, place, title, note, visit: entryNotes[entry] ?? entry });
  }
  for (const line of rows(questData.campus)) {
    const [place, duration, title, note] = line.split("｜");
    defaults.push({ kind: "campus", place, duration, title, note });
  }
  for (const title of rows(questData.film)) defaults.push({ kind: "films", title });
  for (const line of rows(questData.other)) {
    const [duration, title, note] = line.split("｜");
    defaults.push({ kind: "other", duration, title, note });
  }
  for (const card of defaults) card.id = card.kind + "/" + card.title;

  const routes = questData.routes;
  const defaultById = new Map(defaults.map(card => [card.id, card]));
  const keyPrefix = "wuhan-side-quests/card/";

  function overridesFor(original, values) {
    const overrides = {};
    for (const field of fields[original.kind]) {
      const value = values?.[field];
      if (typeof value !== "string" || value === original[field]) continue;
      if (field === "title" && !value.trim()) continue;
      if (field === "station" && !Object.hasOwn(routes, value)) continue;
      overrides[field] = value;
    }
    return overrides;
  }

  function readCustomization(original) {
    try {
      const data = JSON.parse(localStorage.getItem(keyPrefix + original.id));
      return { overrides: overridesFor(original, data?.overrides), removed: data?.removed === true };
    } catch {
      return { overrides: {}, removed: false };
    }
  }

  function list() {
    return defaults.map(original => {
      const { overrides, removed } = readCustomization(original);
      const card = {
        ...original,
        ...overrides,
        removed,
        edited: Object.keys(overrides).length > 0
      };
      if (card.kind === "outings") {
        [card.minutes, card.travel] = routes[card.station];
        card.range = card.minutes <= 30 ? "near" : card.minutes <= 45 ? "medium" : "far";
      }
      return card;
    });
  }

  async function update(id, { edits, removed, reset }) {
    const original = defaultById.get(id);
    const key = keyPrefix + id;
    const write = () => {
      const saved = readCustomization(original);
      const overrides = reset ? {} : overridesFor(original, { ...saved.overrides, ...edits });
      const isRemoved = removed ?? saved.removed;
      if (isRemoved || Object.keys(overrides).length) {
        localStorage.setItem(key, JSON.stringify({ overrides, removed: isRemoved }));
      } else {
        localStorage.removeItem(key);
      }
    };
    if (navigator.locks) await navigator.locks.request(key, write);
    else write();
  }

  function stationName(station) {
    return station.endsWith("站") ? station : station + "站";
  }

  function stationLabel(card) {
    return stationName(card.station) + " · " + (card.minutes ? "地铁约 " + card.minutes + " 分钟" : "本站步行");
  }

  function isCustomizationKey(key) {
    return key === null || key.startsWith(keyPrefix);
  }

  return {
    labels, fields, routes, stationName, stationLabel, list, update, isCustomizationKey
  };
})();
