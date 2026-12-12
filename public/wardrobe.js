"use strict";
(() => {
  const byId = (id) => document.getElementById(id);
  const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  let state = null, selected = null, generation = 0;
  let verificationToken = new URLSearchParams(location.hash.slice(1)).get("verify");
  if (verificationToken) history.replaceState(null, "", location.pathname);
  const el = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; };
  function notice(text) { byId("wardrobe-message").textContent = text; byId("wardrobe-message").hidden = !text; }
  function clearAccount() {
    state = null; selected = null;
    for (const id of ["wardrobe-list", "wishlist-items", "notifications", "item-wardrobe"]) byId(id).replaceChildren();
    byId("item-form").reset(); byId("wardrobe-form").reset(); byId("verify-email-form").reset();
    byId("verify-email-form").hidden = true;
    byId("signin-prompt").hidden = false; byId("wardrobe-content").hidden = true; byId("wardrobe-loading").hidden = true; notice("");
  }
  function cents(value) {
    if (!/^\d{1,5}(\.\d{1,2})?$/.test(value)) throw new Error("Enter a USD target with up to two decimal places.");
    const [dollars, fraction = ""] = value.split("."); const result = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
    if (result < 1) throw new Error("Your target must be at least $0.01."); return result;
  }
  async function load() {
    const ticket = ++generation;
    try {
      const response = await fetch("/api/wardrobe/state", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json();
      if (ticket !== generation) return;
      byId("wardrobe-loading").hidden = true;
      if (response.status === 401) { clearAccount(); return; }
      if (!response.ok) throw new Error(result.error || "We couldn’t load your wardrobe.");
      state = result; byId("signin-prompt").hidden = true; byId("wardrobe-content").hidden = false; render();
    } catch (error) { if (ticket === generation) { byId("wardrobe-loading").hidden = true; notice(error.message); } }
  }
  async function change(path, data, button) {
    if (button) button.disabled = true;
    notice("");
    try { await post("/api/wardrobe/" + path, data); await load(); return true; }
    catch (error) { notice(error.message || "That change couldn’t be saved."); return false; }
    finally { if (button) button.disabled = false; }
  }
  function render() {
    if (!state) return;
    byId("item-url").placeholder = byId("item-store").value === "uniqlo" ? "https://www.uniqlo.com/us/en/products/…" : "https://www.hollisterco.com/shop/us/p/…";
    const wardrobes = state.wardrobes || [], items = state.items || [];
    if (selected && !wardrobes.some(w => w.id === selected)) selected = null;
    byId("tracking-label").textContent = state.tracking?.configured ? "Price monitoring connected" : "Price monitoring needs setup";
    byId("tracking-message").textContent = state.tracking?.message || "Automatic price checks are not active. Your saved items and targets are ready for a live pricing source.";
    const list = byId("wardrobe-list"); list.replaceChildren();
    for (const wardrobe of [{ id: null, name: "All pieces" }, ...wardrobes]) {
      const count = items.filter(i => !wardrobe.id || i.wardrobe_id === wardrobe.id).length;
      const button = el("button", `${wardrobe.name} (${count})`); button.type = "button"; button.setAttribute("aria-pressed", String(selected === wardrobe.id));
      button.addEventListener("click", () => { selected = wardrobe.id; render(); }); list.append(button);
    }
    const select = byId("item-wardrobe"), prior = select.value;
    select.replaceChildren(...wardrobes.map(w => { const option = el("option", w.name); option.value = w.id; return option; }));
    if (selected) select.value = selected; else if (wardrobes.some(w => w.id === prior)) select.value = prior;
    byId("save-item").disabled = !wardrobes.length;
    byId("wishlist-heading").textContent = selected ? wardrobes.find(w => w.id === selected).name : "All saved pieces";
    const visible = items.filter(i => !selected || i.wardrobe_id === selected);
    byId("item-count").textContent = `${visible.length} ${visible.length === 1 ? "piece" : "pieces"}`;
    const cards = byId("wishlist-items"); cards.replaceChildren();
    if (!visible.length) {
      const empty = el("div", undefined, "empty-panel"); empty.append(el("h3", "Make room for something you love."), el("p", wardrobes.length ? "Find a piece at Hollister or UNIQLO, then save its link and your target price above." : "Create your first wardrobe, then add a product link and your target price.")); cards.append(empty);
    }
    for (const item of visible) cards.append(itemCard(item));
    renderAlerts();
  }
  function itemCard(item) {
    const card = el("article", undefined, "item-card"), top = el("div", undefined, "item-card-top"), info = el("div");
    info.append(el("p", item.store === "uniqlo" ? "UNIQLO" : "HOLLISTER", "store-tag"), el("h3", item.title), el("p", `${item.color} · Size ${item.size}`, "item-detail"));
    const link = el("a", "View at store", "item-link"); link.href = item.product_url; link.target = "_blank"; link.rel = "noopener noreferrer"; top.append(info, link);
    const prices = el("div", undefined, "price-row");
    for (const [label, value] of [["Your target", money(item.target_cents)], ["Latest verified price", item.current_cents == null ? "Not checked yet" : money(item.current_cents)]]) { const group = el("div"); group.append(el("span", label), el("strong", value)); prices.append(group); }
    const statusText = item.last_checked_at ? `Last checked ${new Date(item.last_checked_at * 1000).toLocaleString()}` : "Saved · awaiting a live pricing source";
    const actions = el("div", undefined, "item-actions"), form = el("form", undefined, "target-edit"), field = el("div"), label = el("label", "Change target (USD)"), input = el("input");
    input.type = "number"; input.min = "0.01"; input.max = "99999.99"; input.step = "0.01"; input.required = true; input.value = (item.target_cents / 100).toFixed(2); input.id = `target-${item.id}`; label.htmlFor = input.id;
    field.append(label, input); const save = el("button", "Save target", "secondary"); save.type = "submit";
    form.append(field, save); form.addEventListener("submit", async event => { event.preventDefault(); try { await change("items/update", { id: item.id, target_cents: cents(input.value) }, save); } catch (error) { notice(error.message); } });
    const remove = el("button", "Remove", "secondary remove"); remove.type = "button"; remove.setAttribute("aria-label", `Remove ${item.title}`); remove.addEventListener("click", () => change("items/delete", { id: item.id }, remove));
    actions.append(form, remove); card.append(top, prices, el("p", statusText, "tracking-note"), actions); return card;
  }
  function renderAlerts() {
    const container = byId("notifications"); container.replaceChildren();
    if (!state.notifications?.length) container.append(el("p", "No target-price alerts yet."));
    for (const notification of state.notifications || []) {
      const card = el("article", undefined, "notification");
      card.append(el("h3", notification.title || "Your target price was reached"), el("p", `${money(notification.price_cents)} · Target ${money(notification.target_cents)}`));
      if (!notification.read_at) { const button = el("button", "Mark read", "secondary"); button.type = "button"; button.addEventListener("click", () => change("notifications/read", { id: notification.id }, button)); card.append(button); }
      else card.append(el("span", "Read", "item-detail")); container.append(card);
    }
    const email = state.email || {};
    byId("email-status").textContent = !email.configured ? "Email sending is not active. A verified sender domain and email service must be connected first." : !email.verified ? "Verify your account email before enabling alerts." : "Your email is verified. Choose whether to receive target-price alerts.";
    byId("email-enabled").disabled = !email.configured || !email.verified; byId("email-enabled").checked = !!email.enabled;
    byId("verify-email").hidden = !email.configured || email.verified;
    if (verificationToken && email.configured && !email.verified) { byId("verify-email-form").hidden = false; byId("email-token").value = verificationToken; verificationToken = null; }
    if (email.verified) byId("verify-email-form").hidden = true;
  }
  byId("wardrobe-signin").addEventListener("click", openAccount);
  byId("wardrobe-form").addEventListener("submit", async event => { event.preventDefault(); if (await change("wardrobes", { name: byId("wardrobe-name").value.trim() }, event.submitter)) byId("wardrobe-name").value = ""; });
  byId("item-form").addEventListener("submit", async event => {
    event.preventDefault(); const form = event.currentTarget, data = Object.fromEntries(new FormData(form));
    try { data.target_cents = cents(data.target); delete data.target; if (await change("items", data, event.submitter)) { form.reset(); render(); byId("item-title").focus(); } }
    catch (error) { notice(error.message); }
  });
  byId("item-store").addEventListener("change", () => { byId("item-url").placeholder = byId("item-store").value === "uniqlo" ? "https://www.uniqlo.com/us/en/products/…" : "https://www.hollisterco.com/shop/us/p/…"; });
  byId("email-enabled").addEventListener("change", async event => { const enabled = event.target.checked; await change("email/settings", { enabled }, event.target); renderAlerts(); });
  byId("verify-email").addEventListener("click", async event => { if (await change("email/request-verification", {}, event.target)) { byId("verify-email-form").hidden = false; notice("Check your email for the verification code."); } });
  byId("verify-email-form").addEventListener("submit", async event => { event.preventDefault(); if (await change("email/verify", { token: byId("email-token").value.trim() }, event.submitter)) byId("email-token").value = ""; });
  document.addEventListener("wardrobewish:account", event => {
    if (event.detail.signedIn) load();
    else { ++generation; clearAccount(); }
  });
  // Read the existing session without issuing another CSRF-rotating bootstrap.
  load();
})();
