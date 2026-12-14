(() => {
  const { labels, fields, routes, stationName, stationLabel } = questCards;
  const root = document.getElementById("quest-settings");
  const search = root.querySelector("[data-search]");
  const categoryFilter = root.querySelector("[data-category-filter]");
  const statusButtons = root.querySelectorAll("[data-status]");
  const results = root.querySelector("[data-results]");
  const feedback = root.querySelector("[data-feedback]");
  const list = root.querySelector("[data-cards]");
  const empty = root.querySelector("[data-empty]");
  const more = root.querySelector("[data-more]");
  const editor = root.querySelector("[data-editor]");
  const form = root.querySelector("[data-editor-form]");
  const titleInput = form.elements.namedItem("title");
  const stationInput = form.elements.namedItem("station");
  const stationPreview = form.querySelector("[data-station-preview]");
  const resetButton = form.querySelector("[data-reset]");
  const removeButton = form.querySelector("[data-remove]");
  const saveButton = form.querySelector("[type=submit]");
  const error = form.querySelector("[data-error]");

  const pageSize = 24;
  let visibleCount = pageSize;
  let status = "active";
  let cards = questCards.list();
  let editing;
  let pending = false;

  for (const [kind, label] of Object.entries(labels)) categoryFilter.add(new Option(label, kind));
  for (const station of Object.keys(routes).sort((first, second) => first.localeCompare(second, "zh-CN"))) {
    stationInput.add(new Option(stationName(station), station));
  }

  function normalize(text) {
    return text.normalize("NFKC").trim().toLowerCase();
  }

  function matchingCards() {
    const query = normalize(search.value);
    const category = categoryFilter.value;
    return cards.filter(card => {
      if (card.removed !== (status === "removed")) return false;
      if (category !== "all" && card.kind !== category) return false;
      const originalTitle = card.id.slice(card.kind.length + 1);
      const searchable = [card.title, originalTitle, card.place, card.station, card.note];
      return !query || searchable.some(value => value && normalize(value).includes(query));
    });
  }

  function makeRow(card) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const description = document.createElement("span");
    const title = document.createElement("strong");
    const detail = document.createElement("span");
    const action = document.createElement("span");
    button.type = "button";
    button.className = "settings-row";
    button.dataset.cardId = card.id;
    title.textContent = card.title;
    detail.className = "settings-row-detail";
    detail.textContent = [
      labels[card.kind],
      card.station && stationName(card.station),
      card.place,
      card.edited && "已修改"
    ].filter(Boolean).join(" · ");
    action.className = "settings-row-action";
    action.textContent = "编辑";
    description.append(title, detail);
    button.append(description, action);
    item.append(button);
    return item;
  }

  function renderList() {
    const filtered = matchingCards();
    results.textContent = filtered.length + " 张卡片";
    for (const button of statusButtons) button.setAttribute("aria-pressed", String(button.dataset.status === status));
    list.replaceChildren(...filtered.slice(0, visibleCount).map(makeRow));
    list.hidden = filtered.length === 0;
    empty.hidden = filtered.length > 0;
    empty.textContent = search.value.trim()
      ? "没有找到符合条件的卡片。"
      : status === "removed" ? "这里还没有移除的卡片。" : "这个范围里暂时没有可抽的卡片。";
    more.hidden = filtered.length <= visibleCount;
  }

  function filterChanged() {
    visibleCount = pageSize;
    feedback.hidden = true;
    renderList();
  }

  function showStation() {
    const station = stationInput.value;
    const [minutes, travel] = routes[station];
    stationPreview.textContent = minutes
      ? stationLabel({ station, minutes }) + " · " + travel
      : travel;
  }

  function openEditor(card) {
    editing = card;
    form.querySelector("[data-editor-category]").textContent = labels[card.kind] + (card.removed ? " · 已移除" : "");
    form.querySelector("[data-title-label]").textContent = card.kind === "films" ? "影视名称" : "卡片名称";
    for (const label of form.querySelectorAll("[data-edit-field]")) {
      const field = label.dataset.editField;
      const control = form.elements.namedItem(field);
      label.hidden = !fields[card.kind].includes(field);
      control.disabled = label.hidden;
      control.value = card[field] ?? "";
    }
    if (card.kind === "outings") showStation();
    titleInput.setCustomValidity("");
    resetButton.hidden = !card.edited;
    removeButton.textContent = card.removed ? "恢复到抽签池" : "从抽签池移除";
    removeButton.classList.toggle("editor-remove", !card.removed);
    error.hidden = true;
    editor.showModal();
    editor.scrollTop = 0;
  }

  async function apply(change, message) {
    if (pending) return;
    const id = editing.id;
    pending = true;
    saveButton.disabled = true;
    resetButton.disabled = true;
    removeButton.disabled = true;
    error.hidden = true;
    try {
      await questCards.update(id, change);
    } catch {
      error.textContent = "保存失败。请确认浏览器允许此网站保存数据后重试。";
      error.hidden = false;
      return;
    } finally {
      pending = false;
      saveButton.disabled = false;
      resetButton.disabled = false;
      removeButton.disabled = false;
    }
    editor.close();
    cards = questCards.list();
    renderList();
    feedback.textContent = message;
    feedback.hidden = false;
    const row = [...list.querySelectorAll("button")].find(button => button.dataset.cardId === id);
    (row ?? search).focus({ preventScroll: true });
  }

  search.addEventListener("input", filterChanged);
  categoryFilter.addEventListener("change", filterChanged);
  for (const button of statusButtons) {
    button.addEventListener("click", () => {
      status = button.dataset.status;
      filterChanged();
    });
  }

  more.addEventListener("click", () => {
    const firstNew = visibleCount;
    visibleCount += pageSize;
    renderList();
    list.children[firstNew]?.querySelector("button").focus();
  });

  list.addEventListener("click", event => {
    const row = event.target.closest("button[data-card-id]");
    if (row) openEditor(cards.find(card => card.id === row.dataset.cardId));
  });

  stationInput.addEventListener("change", showStation);
  titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
  form.querySelector("[data-close]").addEventListener("click", () => {
    if (!pending) editor.close();
  });
  editor.addEventListener("cancel", event => {
    if (pending) event.preventDefault();
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    const edits = {};
    for (const field of fields[editing.kind]) {
      let value = form.elements.namedItem(field).value.trim();
      if (field === "title" && editing.kind === "films" && value.startsWith("《") && value.endsWith("》")) {
        value = value.slice(1, -1).trim();
      }
      if (value !== editing[field]) edits[field] = value;
    }
    if (edits.title === "") {
      titleInput.setCustomValidity("请输入卡片名称。");
      titleInput.reportValidity();
      return;
    }
    apply({ edits }, "已保存卡片修改。");
  });
  resetButton.addEventListener("click", () => apply({ reset: true }, "已恢复原始内容。"));
  removeButton.addEventListener("click", () => {
    const removed = !editing.removed;
    apply({ removed }, removed ? "已从抽签池移除。可在「已移除」中恢复。" : "已恢复到抽签池。");
  });

  function refresh() {
    cards = questCards.list();
    renderList();
  }

  window.addEventListener("storage", event => {
    if (questCards.isCustomizationKey(event.key)) refresh();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) refresh();
  });

  renderList();
})();
