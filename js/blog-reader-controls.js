/**
 * Reader controls (fixed, top-right): body typeface + text size.
 *
 * Robustness rules this file sticks to:
 * - Only article body text responds. The controls override exactly two custom
 *   properties on <body> (--font-body-text, --body-font-scale) and those are
 *   only read by .blog-body prose/table/LaTeX sizing. Headings, code blocks,
 *   inline code, the sidebar, and the controls themselves never read them,
 *   so no setting here can distort page chrome or highlight rendering.
 * - Font stacks are a fixed whitelist; nothing user- or storage-derived is
 *   ever written into a style value — storage values are matched by key and
 *   unknown keys fall back to the default. Scale must match a known step.
 * - localStorage access is wrapped (private mode throws on get and set).
 * - With JS disabled the widget simply never appears; the stylesheet already
 *   carries the default font/size, so the page renders identically.
 */
(function () {
  'use strict';

  /* ---- Preferences ---- */

  var FONTS = [
    { key: 'helvetica', label: 'Helvetica', stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
    { key: 'system', label: 'System UI', stack: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" },
    { key: 'georgia', label: 'Georgia', stack: "Georgia, 'Iowan Old Style', 'Times New Roman', Times, serif" },
    { key: 'inter', label: 'Inter', stack: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }
  ];
  var DEFAULT_FONT = 'helvetica';

  /* Bounded steps: 85% keeps prose above ~15px, 145% keeps it well under
     the smallest heading size, so hierarchy never inverts. */
  var SIZES = [0.85, 1, 1.15, 1.3, 1.45];
  var DEFAULT_SIZE_INDEX = 1; /* 100% — the site's current size */

  var FONT_STORE_KEY = 'plbl…Font';
  var SIZE_STORE_KEY = 'plbl…Size';

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (err) {
      /* Storage unavailable (private mode, quota) — preference just won't persist. */
    }
  }

  function findFont(key) {
    for (var i = 0; i < FONTS.length; i++) {
      if (FONTS[i].key === key) return FONTS[i];
    }
    return null;
  }

  function findSizeIndex(raw) {
    var value = parseFloat(raw);
    if (!isFinite(value)) return -1;
    for (var i = 0; i < SIZES.length; i++) {
      if (SIZES[i] === value) return i;
    }
    return -1;
  }

  /* Restore validated state; anything unrecognised falls back to defaults. */
  var fontKey = (findFont(storageGet(FONT_STORE_KEY)) || findFont(DEFAULT_FONT)).key;
  var savedSizeIndex = findSizeIndex(storageGet(SIZE_STORE_KEY));
  var sizeIndex = savedSizeIndex === -1 ? DEFAULT_SIZE_INDEX : savedSizeIndex;

  /* ---- DOM construction (no innerHTML: nothing is ever parsed) ---- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  var root = el('div', 'reader-controls');

  var toggle = el('button', 'reader-toggle', 'Aa');
  toggle.type = 'button';
  toggle.id = 'pl-reader-toggle';
  toggle.setAttribute('aria-label', 'Reading settings');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'pl-reader-panel');

  var panel = el('div', 'reader-panel');
  panel.id = 'pl-reader-panel';
  panel.hidden = true;

  var fontLabel = el('p', 'reader-label', 'Body typeface');
  var fontsWrap = el('div', 'reader-fonts');
  fontsWrap.setAttribute('role', 'group');
  fontsWrap.setAttribute('aria-label', 'Body typeface');

  var fontButtons = {};
  FONTS.forEach(function (font) {
    var btn = el('button', 'reader-font-btn', font.label);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', 'false');
    /* Preview each stack in its own button — the value comes from the
       whitelist constant, never from storage. */
    btn.style.fontFamily = font.stack;
    btn.addEventListener('click', function () {
      fontKey = font.key;
      storageSet(FONT_STORE_KEY, font.key);
      apply();
    });
    fontButtons[font.key] = btn;
    fontsWrap.appendChild(btn);
  });

  var sizeLabel = el('p', 'reader-label', 'Text size');
  var sizeRow = el('div', 'reader-size');

  var minus = el('button', 'reader-step', '\u2212'); /* − */
  minus.type = 'button';
  minus.setAttribute('aria-label', 'Decrease text size');
  minus.addEventListener('click', function () {
    setSizeIndex(sizeIndex - 1);
  });

  var scaleReadout = el('span', 'reader-scale', '');
  scaleReadout.setAttribute('role', 'status');
  scaleReadout.setAttribute('aria-live', 'polite');

  var plus = el('button', 'reader-step', '+');
  plus.type = 'button';
  plus.setAttribute('aria-label', 'Increase text size');
  plus.addEventListener('click', function () {
    setSizeIndex(sizeIndex + 1);
  });

  sizeRow.appendChild(minus);
  sizeRow.appendChild(scaleReadout);
  sizeRow.appendChild(plus);

  panel.appendChild(fontLabel);
  panel.appendChild(fontsWrap);
  panel.appendChild(sizeLabel);
  panel.appendChild(sizeRow);
  root.appendChild(toggle);
  root.appendChild(panel);

  /* ---- State -> page + UI ---- */

  function apply() {
    var font = findFont(fontKey) || findFont(DEFAULT_FONT);
    document.body.style.setProperty('--font-body-text', font.stack);
    document.body.style.setProperty('--body-font-scale', String(SIZES[sizeIndex]));

    for (var key in fontButtons) {
      if (Object.prototype.hasOwnProperty.call(fontButtons, key)) {
        fontButtons[key].setAttribute('aria-pressed', key === font.key ? 'true' : 'false');
      }
    }
    scaleReadout.textContent = Math.round(SIZES[sizeIndex] * 100) + '%';
    minus.disabled = sizeIndex === 0;
    plus.disabled = sizeIndex === SIZES.length - 1;
  }

  function setSizeIndex(next) {
    var clamped = Math.min(Math.max(next, 0), SIZES.length - 1);
    if (clamped === sizeIndex) return;
    sizeIndex = clamped;
    storageSet(SIZE_STORE_KEY, String(SIZES[sizeIndex]));
    apply();
  }

  /* ---- Panel open/close ---- */

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  toggle.addEventListener('click', function () {
    setOpen(panel.hidden);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });

  document.addEventListener('pointerdown', function (e) {
    if (!panel.hidden && !root.contains(e.target)) setOpen(false);
  });

  document.body.appendChild(root);

  /* Paint the persisted state before first interaction. */
  apply();
})();
