(() => {
  const root = document.getElementById("wuhan-quest-pool");
  const { labels, stationLabel } = questCards;
  const kinds = Object.keys(labels);
  const pools = { outings: [], campus: [], films: [], other: [] };
  const rangeLabels = {
    all: "不限",
    near: "约 30 分钟内",
    medium: "约 31–45 分钟",
    far: "约 46 分钟以上"
  };
  const total = root.querySelector("[data-total]");
  const tabs = [...root.querySelectorAll("[data-kind]")];
  const timePicker = root.querySelector("[data-time]");
  const drawButton = root.querySelector("[data-draw]");
  const randomButton = root.querySelector("[data-draw-any]");
  const distance = root.querySelector("[data-distance]");
  const transitNote = root.querySelector("[data-transit-note]");
  const library = root.querySelector("[data-library]");
  const libraryLabel = root.querySelector("[data-library-label]");
  const libraryContent = root.querySelector("[data-library-content]");
  const meta = root.querySelector("[data-meta]");
  const title = root.querySelector("[data-title]");
  const place = root.querySelector("[data-place]");
  const route = root.querySelector("[data-route]");
  const note = root.querySelector("[data-note]");
  const visit = root.querySelector("[data-visit]");

  let range = "all";
  let currentKind = "outings";
  let current;
  let libraryKey = "";

  function refreshPools() {
    const active = questCards.list().filter(card => !card.removed);
    for (const kind of kinds) pools[kind] = active.filter(card => card.kind === kind);
    pools.outings.sort((first, second) => first.minutes - second.minutes);
    total.textContent = active.length;
    for (const tab of tabs) tab.querySelector("[data-count]").textContent = pools[tab.dataset.kind].length;
    for (const option of timePicker.options) {
      const count = pools.outings.filter(card => option.value === "all" || card.range === option.value).length;
      option.textContent = rangeLabels[option.value] + " · " + count + " 项";
    }
    libraryKey = "";
  }

  function getPool(kind) {
    return kind === "outings" && range !== "all"
      ? pools.outings.filter(card => card.range === range)
      : pools[kind];
  }

  function draw(pool) {
    const alternatives = pool.filter(card => card.id !== current?.id);
    return alternatives[Math.floor(Math.random() * alternatives.length)] ?? pool[0];
  }

  function setText(node, value) {
    node.textContent = value ?? "";
    node.hidden = !value;
  }

  function show(kind, card) {
    currentKind = kind;
    current = card;
    root.dataset.category = kind;
    const outing = kind === "outings";
    const cardTitle = card && (kind === "films" ? "《" + card.title + "》" : card.title);
    const emptyNote = outing && range !== "all"
      ? "试试换一个到站时间，或去卡片设置恢复卡片。"
      : "可以切换类别，或去卡片设置恢复卡片。";
    setText(meta, card && (outing ? stationLabel(card) : card.duration));
    setText(title, cardTitle || "这里暂时没有可抽的卡片");
    setText(place, card?.place);
    setText(route, outing && card?.minutes ? "街道口站出发 · " + card.travel : "");
    setText(note, card ? card.note : emptyNote);
    setText(visit, card?.visit);
    updateView();
  }

  function make(tag, message, className) {
    const node = document.createElement(tag);
    if (message) node.textContent = message;
    if (className) node.className = className;
    return node;
  }

  function makeTaskList(cards) {
    const list = make("ul");
    for (const card of cards) {
      const item = make("li");
      item.append(make("strong", card.title));
      const context = card.kind === "outings" ? card.place : [card.place, card.duration].filter(Boolean).join(" · ");
      item.append(make("p", context, "text-small text-muted"), make("p", card.note));
      if (card.visit) item.append(make("p", card.visit, "text-small text-muted"));
      list.append(item);
    }
    return list;
  }

  function renderLibrary() {
    const key = currentKind === "outings" ? currentKind + "/" + range : currentKind;
    if (library.hidden || !library.open || libraryKey === key) return;
    libraryKey = key;
    const cards = getPool(currentKind);
    if (currentKind === "films") {
      const list = make("ol", "", "quest-film-list");
      for (const card of cards) list.append(make("li", card.title));
      libraryContent.replaceChildren(list);
      return;
    }
    if (currentKind !== "outings") {
      libraryContent.replaceChildren(makeTaskList(cards));
      return;
    }

    const byStation = new Map();
    for (const card of cards) {
      if (!byStation.has(card.station)) byStation.set(card.station, []);
      byStation.get(card.station).push(card);
    }
    const stations = document.createDocumentFragment();
    for (const group of byStation.values()) {
      const first = group[0];
      const section = make("details");
      const heading = stationLabel(first) + " · " + group.length + " 项";
      section.append(make("summary", heading, "cursor-interaction"));
      if (first.minutes) section.append(make("p", "街道口站出发 · " + first.travel, "text-small text-muted"));
      section.append(makeTaskList(group));
      stations.append(section);
    }
    libraryContent.replaceChildren(stations);
  }

  function updateView() {
    for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.kind === currentKind));
    const outing = currentKind === "outings";
    timePicker.value = range;
    distance.hidden = !outing;
    transitNote.hidden = !outing;
    const count = getPool(currentKind).length;
    libraryLabel.textContent = "查看" + labels[currentKind] + "清单 · " + count + (currentKind === "films" ? " 部" : " 项");
    library.hidden = count === 0;
    drawButton.disabled = count === 0;
    randomButton.disabled = !kinds.some(kind => getPool(kind).length);
    renderLibrary();
  }

  const storageKey = "wuhan-side-quests-v1";

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ cardId: current?.id, kind: currentKind, range }));
    } catch {
      // Drawing still works when the browser disables local storage.
    }
  }

  function restore() {
    try {
      const snapshot = JSON.parse(localStorage.getItem(storageKey));
      range = Object.hasOwn(rangeLabels, snapshot?.range) ? snapshot.range : "all";
      const savedKind = snapshot?.kind ?? snapshot?.cardId?.split("/")?.[0];
      if (Object.hasOwn(labels, savedKind)) currentKind = savedKind;
      return snapshot?.cardId;
    } catch {
      return undefined;
    }
  }

  function refresh(cardId) {
    refreshPools();
    const available = getPool(currentKind);
    show(currentKind, available.find(card => card.id === cardId) ?? available[0]);
  }

  for (const tab of tabs) {
    const kind = tab.dataset.kind;
    tab.addEventListener("click", () => {
      if (kind === currentKind) return;
      show(kind, draw(getPool(kind)));
      save();
    });
  }

  timePicker.addEventListener("change", () => {
    range = timePicker.value;
    const available = getPool("outings");
    show("outings", available.includes(current) ? current : draw(available));
    save();
  });
  drawButton.addEventListener("click", () => {
    show(currentKind, draw(getPool(currentKind)));
    save();
  });
  randomButton.addEventListener("click", () => {
    const availableKinds = kinds.filter(kind => getPool(kind).length);
    const kind = availableKinds[Math.floor(Math.random() * availableKinds.length)];
    show(kind, draw(getPool(kind)));
    save();
  });
  library.addEventListener("toggle", renderLibrary);
  window.addEventListener("storage", event => {
    if (questCards.isCustomizationKey(event.key)) refresh(current?.id);
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) refresh(current?.id);
  });

  refresh(restore());
})();
