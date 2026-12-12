import { createModelViewer } from './model-renderer.js';
import { compareFit, getRetailerSizeNote } from './fit.js';

const $ = id => document.getElementById(id);
const clone = value => structuredClone(value);
const DEFAULT = {
  model: { skinTone: '#c58f6c', hairColor: '#2b211c', hairStyle: 'short', bodyShape: 'regular', height: 175 },
  outfit: { top: { style: 'tshirt', color: '#f5f3ed' }, bottom: { style: 'trousers', color: '#252525' }, outerwear: null, shoes: { style: 'sneakers', color: '#f5f3ed' } },
};
const STYLES = {
  top: { tshirt: 'T-shirt', shirt: 'Shirt', sweater: 'Sweater', hoodie: 'Hoodie' },
  bottom: { trousers: 'Trousers', jeans: 'Jeans', shorts: 'Shorts', skirt: 'Skirt' },
  outerwear: { jacket: 'Jacket', coat: 'Coat' },
  shoes: { sneakers: 'Sneakers', boots: 'Boots', loafers: 'Loafers' },
};
const ESSENTIALS = [
  ['White everyday tee', 'top', 'tshirt', '#f5f3ed'], ['Black tailored pants', 'bottom', 'trousers', '#252525'],
  ['Blue Oxford shirt', 'top', 'shirt', '#a5b8c8'], ['Navy knit', 'top', 'sweater', '#354052'],
  ['Heather hoodie', 'top', 'hoodie', '#a6a59e'], ['Classic blue jeans', 'bottom', 'jeans', '#506984'],
  ['Sand shorts', 'bottom', 'shorts', '#c5b18c'], ['Black midi skirt', 'bottom', 'skirt', '#32322e'],
  ['Olive field jacket', 'outerwear', 'jacket', '#6f7756'], ['Camel overcoat', 'outerwear', 'coat', '#b48c61'],
  ['White sneakers', 'shoes', 'sneakers', '#f5f3ed'], ['Brown boots', 'shoes', 'boots', '#6b4833'],
  ['Black loafers', 'shoes', 'loafers', '#292725'],
].map(([name, category, style, color], index) => ({ id: `essential-${index}`, name, category, style, color, essential: true, store_id: 'personal', product_url: '' }));
const SKIN = [['Porcelain', '#f2d7c4'], ['Light', '#e5bb9f'], ['Warm', '#d9a580'], ['Medium', '#c58f6c'], ['Olive', '#ad805c'], ['Brown', '#8b5e3c'], ['Deep brown', '#68412e'], ['Rich brown', '#40291f']];
const BODY_FIELDS = ['chestCm', 'waistCm', 'hipsCm', 'inseamCm', 'shoulderCm'];
const GARMENT_FIELDS = ['chestCm', 'lengthCm', 'shoulderCm', 'sleeveCm', 'waistCm', 'hipsCm', 'inseamCm'];
const wornPiece = piece => ({ style: piece.style, color: piece.color, ...(piece.sizing ? { sizing: clone(piece.sizing) } : {}) });
const storeNames = new Map([...$('piece-store').options].map(option => [option.value, option.textContent]));
let config = clone(DEFAULT), viewer, signedIn = false, dirty = false, catalog = [], presets = [];
let accountKey = null, profileLoaded = false, accountEpoch = 0, loadSequence = 0, pendingAction = null, editingPiece = null, editingPreset = null, deleteAction = null;
let revision = 0, renderFrame = 0;
const notice = message => { $('studio-notice').textContent = message; $('studio-notice').hidden = !message; };
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const button = (text, className, action) => { const node = el('button', className, text); node.type = 'button'; node.addEventListener('click', action); return node; };
function colorDot(value) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32'); svg.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS(svg.namespaceURI, 'circle');
  circle.setAttribute('cx', '16'); circle.setAttribute('cy', '16'); circle.setAttribute('r', '14');
  circle.setAttribute('fill', /^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'); svg.append(circle); return svg;
}
function garmentArt(piece) {
  const svg = colorDot(piece.color); svg.replaceChildren(); svg.setAttribute('viewBox', '0 0 100 100');
  const paths = {
    tshirt: 'M32 18L18 25L7 44L24 53L30 42L30 84L70 84L70 42L76 53L93 44L82 25L68 18Q50 31 32 18Z',
    shirt: 'M35 15L20 24L9 74L25 77L32 43L30 85L70 85L68 43L75 77L91 74L80 24L65 15L50 23Z M50 23V85 M35 15L39 32L50 23L61 32L65 15',
    sweater: 'M35 17L21 25L7 73L23 79L32 46L30 85L70 85L68 46L77 79L93 73L79 25L65 17Q50 29 35 17Z',
    hoodie: 'M35 22Q30 3 50 5Q70 3 65 22L80 30L93 75L77 80L69 47L70 87L30 87L31 47L23 80L7 75L20 30Z M39 22Q50 34 61 22 M38 63H62L67 77H33Z',
    trousers: 'M27 13H73L78 88H56L50 43L44 88H22Z M27 23H73 M50 13V43',
    jeans: 'M27 13H73L78 88H56L50 43L44 88H22Z M27 23H73 M50 13V43 M29 25Q43 37 45 24 M71 25Q57 37 55 24',
    shorts: 'M24 24H76L82 74H56L50 44L44 74H18Z M24 34H76',
    skirt: 'M35 15H65L83 85H17Z M33 25H67 M42 26L33 85 M58 26L67 85',
    jacket: 'M35 17L19 28L7 74L23 80L31 45L30 83H70L69 45L77 80L93 74L81 28L65 17L50 24Z M50 24V83 M35 17L39 35L50 24L61 35L65 17 M37 58H45 M55 58H63',
    coat: 'M35 12L21 23L8 66L23 73L32 41L26 91H74L68 41L77 73L92 66L79 23L65 12L50 24Z M35 12L40 39L50 24L60 39L65 12 M50 24V91 M29 62H71',
    sneakers: 'M12 40L32 44L44 61L48 72H9V59Z M55 40L75 44L87 61L93 72H52V59Z M9 65H46 M53 65H89 M25 49L34 47 M29 54L38 52 M68 49L77 47 M72 54L81 52',
    boots: 'M13 22H34V53L45 62L48 77H9V57Z M56 22H77V53L88 62L91 77H52V57Z M10 70H47 M53 70H90',
    loafers: 'M13 44L34 49L46 63L48 73H9V60Z M56 44L77 49L89 63L91 73H52V60Z M15 55L36 60 M58 55L79 60',
  };
  const shape = document.createElementNS(svg.namespaceURI, 'path'); shape.setAttribute('d', paths[piece.style] || paths.tshirt); shape.setAttribute('fill', piece.color); svg.append(shape); return svg;
}
function syncControls() {
  $('model-shape').value = config.model.bodyShape; $('model-hair').value = config.model.hairStyle;
  $('model-hair-color').value = config.model.hairColor; $('model-height').value = config.model.height;
  $('height-value').textContent = `${config.model.height} cm`;
  for (const key of BODY_FIELDS) if (document.activeElement !== $(`body-${key}`)) $(`body-${key}`).value = config.model.measurements?.[key] ?? '';
  for (const tone of $('skin-tones').children) tone.setAttribute('aria-pressed', String(tone.dataset.color === config.model.skinTone));
}
function syncOutfit() {
  $('wearing-list').replaceChildren(...Object.entries(config.outfit).filter(([, piece]) => piece).map(([category, piece]) => {
    const chip = el('span', 'wearing-chip'); chip.append(colorDot(piece.color), document.createTextNode(`${STYLES[category][piece.style]}${piece.sizing?.size ? ` · ${piece.sizing.size}` : ''}`)); return chip;
  }));
  $('remove-outerwear').hidden = !config.outfit.outerwear;
  $('studio-viewer').setAttribute('aria-label', `Rotatable human model wearing ${Object.entries(config.outfit).filter(([, piece]) => piece).map(([category, piece]) => STYLES[category][piece.style]).join(', ')}`);
  renderFit();
}
function renderFit() {
  const measured = Object.entries(config.outfit).filter(([, piece]) => piece?.sizing);
  if (!measured.length) { $('fit-summary').replaceChildren(el('p', '', 'Add your body measurements and a garment’s dimensions to compare them. A size label alone cannot predict fit.')); return; }
  $('fit-summary').replaceChildren(...measured.map(([category, piece]) => {
    const report = compareFit(config.model, piece, category), section = el('section', report.warning ? 'fit-comparison fit-warning' : 'fit-comparison');
    section.append(el('h3', '', `${STYLES[category][piece.style]} · ${report.title}`), ...report.lines.map(line => el('p', '', line))); return section;
  }));
}
function updateMeasurementLimit() {
  const info = viewer?.getMeasurementInfo?.();
  const messages = [];
  if (info?.displayClamped) messages.push('This garment or body exceeds the preview’s display limits. Affected clothing is shown in neutral colors; compare the measurements below rather than its apparent fit.');
  if (info?.unsupportedFields?.length) messages.push('Some saved dimensions are available for numeric comparison only and do not change the 3D shape.');
  if (config.outfit.top?.sizing?.sleeveCm !== undefined) messages.push('Sleeve length is shown as an approximate vertical extent.');
  $('measurement-limit').hidden = !messages.length;
  $('measurement-limit').textContent = messages.join(' ');
}
function changed() {
  dirty = true; revision++; $('model-save-state').textContent = 'Unsaved changes'; syncControls(); syncOutfit();
  cancelAnimationFrame(renderFrame); renderFrame = requestAnimationFrame(() => { viewer?.update(config); updateMeasurementLimit(); });
}
function applyConfig(value, saved = false) {
  config = clone(value); changed();
  if (saved) { dirty = false; $('model-save-state').textContent = 'Saved to your account'; }
  renderCatalog();
}
function setTab(name, focus = false) {
  for (const tab of document.querySelectorAll('.studio-tabs [role=tab]')) {
    const selected = tab.dataset.tab === name; tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !selected; if (selected && focus) tab.focus();
  }
}
function withAccount(action) {
  if (signedIn) {
    if (profileLoaded) return action();
    const epoch = accountEpoch;
    return loadState({ hydrateProfile: true })
      .then(loaded => { if (loaded && signedIn && epoch === accountEpoch) return action(); })
      .catch(error => { if (epoch === accountEpoch) notice(error.message); });
  }
  pendingAction = action; notice('Sign in with email to keep this preview, your clothes, and presets.'); window.openAccount();
}
async function busy(buttonId, action, errorId) {
  const epoch = accountEpoch, target = $(buttonId); if (target.disabled) return; target.disabled = true;
  if (errorId) { $(errorId).textContent = ''; $(errorId).hidden = true; }
  try { await action(); } catch (error) {
    if (epoch !== accountEpoch) return;
    const message = error.message || 'We couldn’t save that. Please try again.';
    if (errorId) { $(errorId).textContent = message; $(errorId).hidden = false; } else notice(message);
  } finally { target.disabled = false; }
}
async function mutate(path, payload) {
  const epoch = accountEpoch;
  if (!signedIn) throw new Error('Sign in to save to your account.');
  const result = await window.post(`/api/studio/${path}`, payload);
  if (epoch !== accountEpoch || !signedIn) throw new Error('Your account changed. Sign in and try again.');
  return result;
}
async function loadState({ hydrateProfile = false } = {}) {
  if (!signedIn) return false;
  const sequence = ++loadSequence, epoch = accountEpoch;
  const response = await fetch('/api/studio/state', { credentials: 'same-origin', cache: 'no-store' });
  if (sequence !== loadSequence || epoch !== accountEpoch) return false;
  if (response.status === 401) {
    window.showUser(null); void window.bootstrap();
    throw new Error('Your session ended. Sign in again to open your saved wardrobe.');
  }
  const state = await response.json().catch(() => null);
  if (!response.ok || !state) throw new Error(state?.error || 'Your saved wardrobe could not be loaded. Refresh to try again.');
  if (sequence !== loadSequence || epoch !== accountEpoch) return false;
  catalog = state.catalog; presets = state.presets;
  // A catalog refresh must never replace the model currently being previewed.
  if (hydrateProfile && !profileLoaded) {
    if (state.profile && !dirty) applyConfig(state.profile, true);
    profileLoaded = true;
  }
  $('model-account-hint').textContent = 'Saved privately to your account. Changes stay in preview until you save.';
  renderCatalog(); renderPresets();
  return true;
}
async function finishMutation(message, complete) {
  const epoch = accountEpoch;
  let refreshed = false;
  try { refreshed = await loadState(); } catch { /* The write succeeded; do not invite another submission. */ }
  if (epoch !== accountEpoch || !signedIn) return;
  complete();
  notice(refreshed ? message : `${message} Your saved list could not be refreshed. Refresh the page to see the latest changes.`);
}
function renderCatalog() {
  const query = $('catalog-search').value.trim().toLowerCase(), category = $('catalog-category').value, source = $('catalog-source').value;
  const pieces = [...catalog, ...ESSENTIALS].filter(piece => (category === 'all' || piece.category === category)
    && (source === 'all' || (source === 'essentials' ? piece.essential : !piece.essential))
    && `${piece.name} ${storeNames.get(piece.store_id) || ''} ${STYLES[piece.category][piece.style]}`.toLowerCase().includes(query));
  $('catalog-count').textContent = `${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'} · ${catalog.length} saved to your catalog`;
  $('catalog-grid').replaceChildren(...pieces.map(piece => {
    const card = el('article', 'garment-card'), preview = el('div', 'garment-preview'), info = el('div', 'garment-info'); preview.append(garmentArt(piece));
    const current = config.outfit[piece.category], wearing = current?.style === piece.style && current?.color === piece.color && JSON.stringify(current?.sizing || null) === JSON.stringify(piece.sizing || null);
    const wear = button(wearing ? 'Wearing' : 'Try on', 'secondary try-on', () => { config.outfit[piece.category] = wornPiece(piece); changed(); renderCatalog(); });
    wear.setAttribute('aria-pressed', String(wearing)); wear.setAttribute('aria-label', `${wearing ? 'Wearing' : 'Try on'} ${piece.name}`);
    const meta = piece.essential ? 'Starter essential' : `${storeNames.get(piece.store_id) || 'My own clothes'}${piece.sizing?.size ? ` · ${piece.sizing.size}` : ''}`;
    info.append(el('h3', 'garment-name', piece.name), el('p', 'garment-meta', meta), wear);
    if (!piece.essential) {
      const links = el('div', 'garment-links');
      if (piece.product_url) { const link = el('a', '', 'View at store'); link.href = piece.product_url; link.target = '_blank'; link.rel = 'noopener noreferrer'; links.append(link); }
      links.append(button('Edit', '', () => openPiece(piece)), button('Remove', '', () => confirmDelete('catalog', piece))); info.append(links);
    }
    card.append(preview, info); return card;
  }));
  if (!pieces.length) $('catalog-grid').append(el('p', 'catalog-empty', source === 'saved' && !catalog.length ? 'Your saved clothes will live here. Add a piece from your closet or a favorite store.' : 'No pieces match. Try another search or category.'));
}
function renderPresets() {
  $('preset-list').replaceChildren(...presets.map(preset => {
    const card = el('article', 'preset-card'), colors = el('div', 'preset-colors'), actions = el('div', 'preset-actions');
    colors.setAttribute('aria-hidden', 'true');
    for (const piece of Object.values(preset.outfit)) if (piece) colors.append(colorDot(piece.color));
    actions.append(button('Wear this look', 'secondary', () => { applyConfig({ model: preset.model, outfit: preset.outfit }); notice(`“${preset.name}” is on your model. Save model & outfit to make it your default.`); }),
      button('Update from current look', 'secondary', () => openPreset(preset)), button('Remove', 'text-button', () => confirmDelete('presets', preset)));
    card.append(el('h3', '', preset.name), el('p', '', Object.entries(preset.outfit).filter(([, piece]) => piece).map(([category, piece]) => STYLES[category][piece.style]).join(' · ')), colors, actions); return card;
  }));
  if (!presets.length) $('preset-list').append(el('p', 'catalog-empty', signedIn ? 'Your first look is waiting. Try a few pieces, then save the combination here.' : 'Try an outfit, then sign in to save your favorite looks.'));
}
function updateStyles(selected) {
  $('piece-style').replaceChildren(...Object.entries(STYLES[$('piece-category').value]).map(([value, name]) => { const option = el('option', '', name); option.value = value; return option; }));
  if (selected) $('piece-style').value = selected;
  for (const field of document.querySelectorAll('[data-measure-categories]')) {
    const relevant = field.dataset.measureCategories.split(' ').includes($('piece-category').value);
    field.hidden = !relevant; field.querySelector('input').disabled = !relevant;
  }
  $('garment-measurements').hidden = $('piece-category').value === 'shoes';
  updateSizingNote();
}
function updateSizingNote() {
  const note = $('piece-store').value === 'hollister' && $('piece-category').value === 'top' ? getRetailerSizeNote($('piece-url').value.trim(), $('piece-size').value.trim()) : null;
  $('retailer-sizing-note').hidden = !note;
  if (note) { $('retailer-sizing-text').textContent = `${note.text} Reviewed ${note.checkedOn}.`; $('retailer-sizing-source').href = note.sourceUrl; }
  const hasDimensions = GARMENT_FIELDS.some(key => !$(`garment-${key}`).disabled && $(`garment-${key}`).value !== '');
  $('piece-size').required = hasDimensions;
}
function readSizing() {
  const size = $('piece-size').value.trim(); if (!size) return null;
  const sizing = { size };
  for (const key of GARMENT_FIELDS) { const input = $(`garment-${key}`); if (!input.disabled && input.value !== '') sizing[key] = Number(input.value); }
  return sizing;
}
function updatePieceStore() {
  const personal = $('piece-store').value === 'personal'; $('piece-url').disabled = personal;
  if (personal) $('piece-url').value = '';
  $('piece-url-hint').textContent = personal ? 'A piece from your closet doesn’t need a link.' : `Optional: paste an HTTPS product link from ${storeNames.get($('piece-store').value)}.`;
  updateSizingNote();
}
function openPiece(piece = null) {
  withAccount(() => {
    editingPiece = piece?.id || null; $('catalog-form').reset();
    $('catalog-dialog-title').textContent = piece ? 'Edit your piece' : 'Add a piece';
    $('catalog-name').value = piece?.name || ''; $('piece-category').value = piece?.category || 'top'; updateStyles(piece?.style);
    $('piece-color').value = piece?.color || '#f5f3ed'; $('piece-store').value = piece?.store_id || $('browse-store').value;
    updatePieceStore(); $('piece-url').value = piece?.product_url || ''; $('catalog-form-message').hidden = true;
    $('piece-size').value = piece?.sizing?.size || '';
    for (const key of GARMENT_FIELDS) $(`garment-${key}`).value = piece?.sizing?.[key] ?? '';
    $('garment-measurements').open = !!piece?.sizing && Object.keys(piece.sizing).length > 1; updateSizingNote();
    $('catalog-dialog').showModal(); $('catalog-name').focus();
  });
}
function openPreset(preset = null) {
  withAccount(() => {
    editingPreset = preset?.id || null; $('preset-name').value = preset?.name || '';
    $('preset-dialog-title').textContent = preset ? 'Update with your current look.' : 'Name this look.';
    $('preset-form-message').hidden = true; $('preset-dialog').showModal(); $('preset-name').focus();
  });
}
function confirmDelete(kind, item) {
  $('studio-delete-title').textContent = kind === 'catalog' ? 'Remove this saved piece?' : 'Remove this preset?';
  $('studio-delete-copy').textContent = `“${item.name}” will be removed from your ${kind === 'catalog' ? 'catalog. Your current outfit and presets will stay as they are.' : 'saved looks. Your current outfit will stay as it is.'}`;
  deleteAction = async () => {
    await mutate(`${kind}/delete`, { id: item.id });
    await finishMutation(kind === 'catalog' ? 'Piece removed from your catalog.' : 'Preset removed.', () => $('studio-delete-dialog').close());
  };
  $('studio-delete-dialog').showModal();
}
function updateStoreLink() {
  const option = $('browse-store').selectedOptions[0]; $('visit-store').href = option.dataset.url; $('visit-store').textContent = `Visit ${option.textContent}`;
}

for (const [label, value] of SKIN) {
  const tone = button('', '', () => { config.model.skinTone = value; changed(); });
  tone.dataset.color = value; tone.title = label; tone.setAttribute('aria-label', label); tone.append(colorDot(value)); $('skin-tones').append(tone);
}
for (const [id, key] of [['model-shape', 'bodyShape'], ['model-hair', 'hairStyle'], ['model-hair-color', 'hairColor'], ['model-height', 'height']]) {
  $(id).addEventListener('input', () => { config.model[key] = key === 'height' ? Number($(id).value) : $(id).value; changed(); });
}
for (const key of BODY_FIELDS) $(`body-${key}`).addEventListener('input', () => {
  if (BODY_FIELDS.some(field => !$(`body-${field}`).validity.valid)) return;
  const measurements = {};
  for (const field of BODY_FIELDS) if ($(`body-${field}`).value !== '') measurements[field] = Number($(`body-${field}`).value);
  if (Object.keys(measurements).length) config.model.measurements = measurements; else delete config.model.measurements;
  changed();
});
for (const id of ['piece-url', 'piece-size', ...GARMENT_FIELDS.map(key => `garment-${key}`)]) $(id).addEventListener('input', updateSizingNote);
$('model-form').addEventListener('submit', event => {
  event.preventDefault(); withAccount(() => busy('save-model', async () => {
    const snapshot = clone(config), savedRevision = revision; await mutate('profile', snapshot);
    if (savedRevision === revision) { dirty = false; $('model-save-state').textContent = 'Saved to your account'; }
    notice('Your model and outfit are saved. They’ll be here when you return.');
  }));
});
$('reset-model').addEventListener('click', () => { applyConfig(DEFAULT); viewer?.resetView(); notice('Back to a white tee and black pants. Save to keep this as your default.'); });
$('rotate-left').addEventListener('click', () => viewer?.rotate(-1)); $('rotate-right').addEventListener('click', () => viewer?.rotate(1)); $('reset-view').addEventListener('click', () => viewer?.resetView());
for (const tab of document.querySelectorAll('.studio-tabs [role=tab]')) {
  tab.addEventListener('click', () => setTab(tab.dataset.tab));
  tab.addEventListener('keydown', event => {
    const names = ['model', 'clothes', 'presets']; let index = names.indexOf(tab.dataset.tab);
    if (event.key === 'ArrowRight') index = (index + 1) % 3; else if (event.key === 'ArrowLeft') index = (index + 2) % 3;
    else if (event.key === 'Home') index = 0; else if (event.key === 'End') index = 2; else return;
    event.preventDefault(); setTab(names[index], true);
  });
}
$('explore-clothes').addEventListener('click', () => { setTab('clothes', true); if (matchMedia('(max-width:760px)').matches) $('tab-clothes').scrollIntoView({ block: 'start' }); });
for (const id of ['catalog-search', 'catalog-category', 'catalog-source']) $(id).addEventListener('input', renderCatalog);
for (const id of ['add-catalog-item', 'add-catalog-bottom']) $(id).addEventListener('click', () => openPiece());
for (const id of ['new-preset', 'save-preset-from-clothes']) $(id).addEventListener('click', () => openPreset());
$('remove-outerwear').addEventListener('click', () => { config.outfit.outerwear = null; changed(); renderCatalog(); });
$('browse-store').addEventListener('change', updateStoreLink); $('piece-category').addEventListener('change', () => updateStyles()); $('piece-store').addEventListener('change', updatePieceStore);
$('catalog-form').addEventListener('submit', event => {
  event.preventDefault(); busy('save-catalog', async () => {
    const payload = { name: $('catalog-name').value.trim(), category: $('piece-category').value, style: $('piece-style').value, color: $('piece-color').value, store_id: $('piece-store').value, product_url: $('piece-url').value.trim(), sizing: readSizing() };
    const isNew = !editingPiece; await mutate(editingPiece ? 'catalog/update' : 'catalog', editingPiece ? { ...payload, id: editingPiece } : payload);
    if (isNew) { config.outfit[payload.category] = wornPiece(payload); changed(); }
    await finishMutation(isNew ? 'Piece saved to your catalog and added to your preview.' : 'Your saved piece has been updated.', () => {
      $('catalog-dialog').close(); setTab('clothes'); $('catalog-source').value = 'saved'; $('catalog-category').value = 'all'; $('catalog-search').value = ''; renderCatalog();
    });
  }, 'catalog-form-message');
});
$('preset-form').addEventListener('submit', event => {
  event.preventDefault(); busy('save-preset', async () => {
    const payload = { name: $('preset-name').value.trim(), ...clone(config) };
    await mutate(editingPreset ? 'presets/update' : 'presets', editingPreset ? { ...payload, id: editingPreset } : payload);
    await finishMutation('Your outfit preset is saved.', () => { $('preset-dialog').close(); setTab('presets'); });
  }, 'preset-form-message');
});
$('confirm-studio-delete').addEventListener('click', () => busy('confirm-studio-delete', async () => { if (deleteAction) await deleteAction(); }));
for (const close of document.querySelectorAll('.studio-dialog [data-close]')) close.addEventListener('click', () => $(close.dataset.close).close());
async function accountChanged(account) {
  const nextKey = account.signedIn && typeof account.accountKey === 'string' ? account.accountKey : null;
  const previousKey = accountKey, identityChanged = previousKey !== nextKey;
  signedIn = !!nextKey; accountKey = nextKey;
  if (identityChanged) {
    accountEpoch++; loadSequence++; profileLoaded = false; catalog = []; presets = [];
    if (previousKey) {
      pendingAction = null; for (const dialog of document.querySelectorAll('.studio-dialog')) dialog.close();
      $('catalog-form').reset(); $('preset-form').reset(); editingPiece = null; editingPreset = null; deleteAction = null;
      $('catalog-search').value = ''; $('studio-delete-copy').textContent = ''; notice('');
      applyConfig(DEFAULT); dirty = false; $('model-save-state').textContent = 'Ready to style';
    }
    renderCatalog(); renderPresets();
  }
  const epoch = accountEpoch;
  if (signedIn) {
    try {
      const loaded = await loadState({ hydrateProfile: !profileLoaded });
      if (!loaded || epoch !== accountEpoch) return;
      if (pendingAction && signedIn) { const action = pendingAction; pendingAction = null; $('account').close(); notice(''); action(); }
    } catch (error) { if (epoch === accountEpoch) notice(error.message); }
  } else {
    loadSequence++; catalog = []; presets = []; renderCatalog(); renderPresets();
    $('model-account-hint').textContent = 'Try every feature. Sign in when you’re ready to save.';
    if (previousKey) notice('You’re signed out. Your saved wardrobe is private to your account.');
  }
}
document.addEventListener('wardrobewish:account', event => { void accountChanged(event.detail); });
syncControls(); syncOutfit(); renderCatalog(); renderPresets(); updateStoreLink();
try { viewer = createModelViewer($('studio-viewer'), config); $('viewer-loading')?.remove(); }
catch { $('viewer-loading').textContent = 'The 3D preview needs WebGL. Try a browser with hardware acceleration enabled. You can still browse and save clothes.'; for (const id of ['rotate-left', 'rotate-right', 'reset-view']) $(id).disabled = true; }
if (window.wardrobeWishAccount) void accountChanged(window.wardrobeWishAccount);
window.addEventListener('pagehide', event => { if (!event.persisted) { cancelAnimationFrame(renderFrame); viewer?.dispose(); } });
