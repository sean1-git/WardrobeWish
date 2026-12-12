import { STORES } from "./stores";

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const storeOptions = STORES.filter(store => store.id !== "personal").map(store => `<option value="${escape(store.id)}" data-url="${escape(store.url)}">${escape(store.name)}</option>`).join("");

export const studioHtml = `
<section class="studio" aria-label="Your 3D fitting room">
  <div class="store-browser">
    <div><label for="browse-store">Find your next piece</label><select id="browse-store">${storeOptions}</select></div>
    <a class="secondary store-visit" id="visit-store" target="_blank" rel="noopener noreferrer">Visit store</a>
    <p>Browse a store, then bring the product link back to your catalog.</p>
    <button class="primary" id="add-catalog-item" type="button">Add a piece</button>
  </div>
  <div id="studio-notice" class="studio-notice" role="status" aria-live="polite" hidden></div>
  <div class="studio-layout">
    <section class="model-panel" aria-labelledby="model-stage-title">
      <div class="stage-heading"><div><p class="eyebrow">THE FITTING ROOM</p><h2 id="model-stage-title">Your look, in 3D.</h2></div><span class="draft-label" id="model-save-state">Ready to style</span></div>
      <div class="model-viewport" id="studio-viewer" role="img" aria-label="Rotatable human model wearing a white tee, black pants, and white sneakers"><p class="viewer-loading" id="viewer-loading" role="status">Preparing your model…</p></div>
      <div class="view-controls" aria-label="Model view"><button type="button" id="rotate-left" class="secondary" aria-label="Rotate model left">Turn left</button><button type="button" id="reset-view" class="secondary">Front view</button><button type="button" id="rotate-right" class="secondary" aria-label="Rotate model right">Turn right</button></div>
      <p class="viewer-hint">Drag to rotate · Scroll or pinch to zoom</p>
      <div id="wearing-list" class="wearing-list" aria-label="Current outfit"></div>
      <p class="fit-note">Proportional preview · Fabric stretch and drape are not simulated.</p><div id="fit-summary" class="fit-summary" aria-live="polite"></div><p id="measurement-limit" class="fit-note" hidden></p>
    </section>
    <section class="studio-workbench" aria-label="Style your model">
      <div class="studio-tabs" role="tablist" aria-label="Fitting room tools">
        <button id="tab-model" type="button" role="tab" aria-selected="true" aria-controls="panel-model" data-tab="model">Model</button>
        <button id="tab-clothes" type="button" role="tab" aria-selected="false" aria-controls="panel-clothes" tabindex="-1" data-tab="clothes">Clothes</button>
        <button id="tab-presets" type="button" role="tab" aria-selected="false" aria-controls="panel-presets" tabindex="-1" data-tab="presets">Presets</button>
      </div>
      <div id="panel-model" class="studio-tab-panel" role="tabpanel" aria-labelledby="tab-model">
        <div class="workbench-heading"><h2>Make it your own.</h2><p>Start with your features. Then find your outfit.</p></div>
        <form id="model-form" class="model-form">
          <fieldset class="skin-field"><legend>Skin tone</legend><div id="skin-tones" class="skin-tones" role="group" aria-label="Skin tone"></div></fieldset>
          <div class="field-pair"><div><label for="model-shape">Build</label><select id="model-shape"><option value="regular">Regular</option><option value="slim">Slim</option><option value="broad">Broad</option><option value="curvy">Curvy</option></select></div><div><label for="model-hair">Hair style</label><select id="model-hair"><option value="short">Short</option><option value="bob">Bob</option><option value="long">Long</option><option value="curly">Curly</option><option value="bald">Shaved</option></select></div></div>
          <div class="field-pair"><div><label for="model-hair-color">Hair color</label><select id="model-hair-color"><option value="#2b211c">Dark brown</option><option value="#171717">Black</option><option value="#6b422e">Brown</option><option value="#b88b49">Blonde</option><option value="#8b4030">Auburn</option><option value="#b5b0a8">Silver</option></select></div><div><label for="model-height">Height <output id="height-value" for="model-height">175 cm</output></label><input id="model-height" type="range" min="140" max="210" step="1" value="175"></div></div>
          <details class="measurement-details"><summary>Your body measurements <span>Optional · cm</span></summary><p class="studio-helper">Measure around your body for chest, waist, and hips. Measure inseam from crotch to floor and shoulder width across the back. Add only measurements you know.</p><div class="measurement-grid">
            <div><label for="body-chestCm">Chest / bust</label><input id="body-chestCm" type="number" min="40" max="200" step="0.1" inputmode="decimal" placeholder="cm"></div>
            <div><label for="body-waistCm">Waist</label><input id="body-waistCm" type="number" min="40" max="200" step="0.1" inputmode="decimal" placeholder="cm"></div>
            <div><label for="body-hipsCm">Hips</label><input id="body-hipsCm" type="number" min="40" max="200" step="0.1" inputmode="decimal" placeholder="cm"></div>
            <div><label for="body-inseamCm">Inseam</label><input id="body-inseamCm" type="number" min="35" max="110" step="0.1" inputmode="decimal" placeholder="cm"></div>
            <div><label for="body-shoulderCm">Shoulder width</label><input id="body-shoulderCm" type="number" min="25" max="70" step="0.1" inputmode="decimal" placeholder="cm"></div>
          </div><p class="studio-helper">Your measurements stay in your account. Unmeasured areas use generic proportions.</p></details>
          <div class="model-save-actions"><button class="primary" type="submit" id="save-model">Save model &amp; outfit</button><button class="text-button" type="button" id="reset-model">Reset to default</button></div>
          <p class="studio-helper" id="model-account-hint">Try every feature. Sign in when you’re ready to save.</p>
        </form>
        <div class="next-step"><p class="eyebrow">A FRESH START</p><h3>White tee. Black pants.<br>Endless possibilities.</h3><p>A few everyday pieces are ready to try.</p><button class="secondary" id="explore-clothes" type="button">Explore clothes</button></div>
      </div>
      <div id="panel-clothes" class="studio-tab-panel" role="tabpanel" aria-labelledby="tab-clothes" hidden>
        <div class="workbench-heading"><h2>Your clothes catalog</h2><p>Try a piece on your model, or save your own.</p></div>
        <label class="visually-hidden" for="catalog-search">Search your catalog</label><input id="catalog-search" type="search" maxlength="120" placeholder="Search pieces or stores…">
        <div class="catalog-filters"><div><label for="catalog-category">Category</label><select id="catalog-category"><option value="all">All pieces</option><option value="top">Tops</option><option value="bottom">Bottoms</option><option value="outerwear">Outerwear</option><option value="shoes">Shoes</option></select></div><div><label for="catalog-source">Collection</label><select id="catalog-source"><option value="all">All clothes</option><option value="saved">My saved clothes</option><option value="essentials">Starter essentials</option></select></div></div>
        <p id="catalog-count" class="catalog-count" aria-live="polite"></p><div id="catalog-grid" class="catalog-grid"></div>
        <button class="secondary full-width" id="add-catalog-bottom" type="button">Add a piece to my catalog</button>
        <div class="outfit-actions"><button class="primary full-width" id="save-preset-from-clothes" type="button">Save this outfit as a preset</button><button class="text-button" id="remove-outerwear" type="button" hidden>Remove outerwear</button></div>
      </div>
      <div id="panel-presets" class="studio-tab-panel" role="tabpanel" aria-labelledby="tab-presets" hidden>
        <div class="workbench-heading"><h2>Looks worth keeping.</h2><p>Save your model and outfit together. Bring a look back in one click.</p></div>
        <button class="primary full-width" id="new-preset" type="button">Save current outfit</button><div id="preset-list" class="preset-list"></div>
      </div>
    </section>
  </div>
</section>
<dialog id="catalog-dialog" class="studio-dialog" aria-labelledby="catalog-dialog-title">
  <button type="button" class="dialog-close" data-close="catalog-dialog" aria-label="Close clothing form">×</button><p class="eyebrow">YOUR CATALOG</p><h2 id="catalog-dialog-title">Add a piece</h2><p class="studio-helper">Choose the closest style and color for your 3D preview.</p>
  <form id="catalog-form" class="catalog-form">
    <div class="wide"><label for="catalog-name">Piece name</label><input id="catalog-name" required maxlength="120" placeholder="e.g. Everyday Oxford shirt"></div>
    <div><label for="piece-category">Category</label><select id="piece-category"><option value="top">Top</option><option value="bottom">Bottom</option><option value="outerwear">Outerwear</option><option value="shoes">Shoes</option></select></div>
    <div><label for="piece-style">Preview style</label><select id="piece-style"></select></div>
    <div><label for="piece-color">Color</label><input id="piece-color" type="color" value="#f5f3ed" required></div>
    <div><label for="piece-store">Store</label><select id="piece-store"><option value="personal">My own clothes</option>${storeOptions}</select></div>
    <div class="wide"><label for="piece-url">Product link <span class="optional">(optional)</span></label><input id="piece-url" type="url" maxlength="1800" placeholder="https://…"><p class="studio-helper" id="piece-url-hint">Choose a store to attach its product link.</p></div>
    <div class="wide"><label for="piece-size">Size and length <span class="optional">(optional)</span></label><input id="piece-size" maxlength="20" list="clothing-sizes" placeholder="e.g. L Regular"><datalist id="clothing-sizes"><option value="XS"><option value="S"><option value="M"><option value="L"><option value="XL"><option value="XXL"><option value="L Regular"><option value="L Tall"></datalist></div>
    <div id="retailer-sizing-note" class="retailer-sizing-note wide" hidden><h3>Published sizing</h3><p id="retailer-sizing-text"></p><a id="retailer-sizing-source" target="_blank" rel="noopener noreferrer">View retailer size guide</a></div>
    <details id="garment-measurements" class="measurement-details wide"><summary>Garment measurements <span>Optional · cm</span></summary><p class="studio-helper">Enter measurements of this exact size and length, not the size chart’s body range. For a flat chest, waist, or hip width, multiply by 2 to get circumference. These values are entered by you; automatic retailer import is not connected.</p><div class="measurement-grid">
      <div data-measure-categories="top outerwear"><label for="garment-chestCm">Chest circumference</label><input id="garment-chestCm" type="number" min="40" max="250" step="0.1" inputmode="decimal" placeholder="cm"></div>
      <div data-measure-categories="top outerwear bottom"><label for="garment-lengthCm">Body length</label><input id="garment-lengthCm" type="number" min="20" max="180" step="0.1" inputmode="decimal" placeholder="cm"></div>
      <div data-measure-categories="top outerwear"><label for="garment-shoulderCm">Shoulder width</label><input id="garment-shoulderCm" type="number" min="15" max="90" step="0.1" inputmode="decimal" placeholder="cm"></div>
      <div data-measure-categories="top outerwear"><label for="garment-sleeveCm">Sleeve length</label><input id="garment-sleeveCm" type="number" min="0" max="110" step="0.1" inputmode="decimal" placeholder="cm"></div>
      <div data-measure-categories="bottom"><label for="garment-waistCm">Waist circumference</label><input id="garment-waistCm" type="number" min="40" max="250" step="0.1" inputmode="decimal" placeholder="cm"></div>
      <div data-measure-categories="bottom"><label for="garment-hipsCm">Hip circumference</label><input id="garment-hipsCm" type="number" min="40" max="250" step="0.1" inputmode="decimal" placeholder="cm"></div>
      <div data-measure-categories="bottom"><label for="garment-inseamCm">Inseam length</label><input id="garment-inseamCm" type="number" min="10" max="120" step="0.1" inputmode="decimal" placeholder="cm"></div>
    </div><p class="studio-helper">Missing dimensions stay unknown. A size label alone does not resize the garment.</p></details>
    <p class="studio-form-message wide" id="catalog-form-message" role="status" hidden></p>
    <button class="primary wide" type="submit" id="save-catalog">Save piece</button>
  </form>
</dialog>
<dialog id="preset-dialog" class="studio-dialog" aria-labelledby="preset-dialog-title"><button type="button" class="dialog-close" data-close="preset-dialog" aria-label="Close preset form">×</button><p class="eyebrow">OUTFIT PRESET</p><h2 id="preset-dialog-title">Name this look.</h2><p>Your current model and all four clothing layers will be saved.</p><form id="preset-form"><label for="preset-name">Outfit name</label><input id="preset-name" required maxlength="80" placeholder="e.g. Weekend coffee"><p class="studio-form-message" id="preset-form-message" role="status" hidden></p><button class="primary full-width" type="submit" id="save-preset">Save preset</button></form></dialog>
<dialog id="studio-delete-dialog" class="studio-dialog" aria-labelledby="studio-delete-title"><h2 id="studio-delete-title">Remove this saved piece?</h2><p id="studio-delete-copy"></p><div class="delete-actions"><button class="secondary" type="button" data-close="studio-delete-dialog">Keep it</button><button class="primary" id="confirm-studio-delete" type="button">Remove</button></div></dialog>
`;
