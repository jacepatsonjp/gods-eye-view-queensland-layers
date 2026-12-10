/**
 * The click-for-detail side panel for special-use airspace
 * (Restricted / Danger / Prohibited), 8 Dec 2026 (Jace): clicking
 * one of the three red types on the overlay opens this window with
 * that area's detail — name, type, altitude limits, NOTAM
 * activation, a plain-language line on what the type means, and the
 * not-authoritative wording, which is in the panel itself because
 * the panel is part of the liability cover.
 *
 * Placement, 9 Dec 2026 (Jace): the panel lives in the app's own
 * left panel stack, in flow directly underneath Personal Overlays —
 * it used to sit fixed on the right, where it covered the app's
 * right data panel. The mounting is the caller's job (see
 * index.mjs); this module only builds the element. `onClose` fires
 * when the panel closes, so the caller can put the menu back.
 *
 * The panel is shared: the flood layer (9 Dec 2026) opens the same
 * panel for a sub-basin, with its own rows (`rows` option: an
 * array of `{key, label}` — the detail object carries one value
 * per key), its own tone (`tone: 'flood'` paints the badge and
 * border flood blue instead of special-use red), its own
 * `aria-label`, and an optional `detail.link` rendered as a real
 * link under the source line (FloodCheck for flood). The defaults
 * are the OpenAIP special-use rows, so the OpenAIP caller passes
 * nothing.
 *
 * This module is DOM-only and is never imported by the Node unit
 * tests (like layers-window.mjs). The detail object it shows comes
 * from `specialUseDetail` in openaip.mjs (or `qfaoClickDetail` in
 * qfao.mjs), which is unit-tested.
 */

/** The OpenAIP special-use rows, the default when no `rows` are passed. */
export const SPECIAL_USE_PANEL_ROWS = Object.freeze([
  Object.freeze({ key: 'typeName', label: 'Type' }),
  Object.freeze({ key: 'limits', label: 'Altitude limits' }),
  Object.freeze({ key: 'notamLine', label: 'NOTAM' }),
  Object.freeze({ key: 'meaning', label: 'What this means' }),
]);

/** The flood rows: sub-basin number and mapping version instead of limits and NOTAM. */
export const QFAO_PANEL_ROWS = Object.freeze([
  Object.freeze({ key: 'typeName', label: 'Type' }),
  Object.freeze({ key: 'subNumber', label: 'Sub-basin' }),
  Object.freeze({ key: 'versionLine', label: 'Mapping version' }),
  Object.freeze({ key: 'meaning', label: 'What this means' }),
]);

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

/**
 * Build the panel. It starts hidden and is filled by `show(detail)`.
 * @param {object} [options]
 * @param {() => void} [options.onClose] Called when the panel is closed.
 * @param {Array<{key: string, label: string}>} [options.rows] Row definitions; defaults to the OpenAIP special-use rows.
 * @param {'special'|'flood'} [options.tone] Accent tone; defaults to 'special' (red). 'flood' paints the badge and border flood blue.
 * @param {string} [options.ariaLabel] Accessible label; defaults to 'Special-use airspace detail'.
 * @returns {{element: HTMLElement, show: (detail: object) => void, hide: () => void, isOpen: () => boolean, destroy: () => void}}
 */
export function createSpecialUsePanel({
  onClose = () => {},
  rows = SPECIAL_USE_PANEL_ROWS,
  tone = 'special',
  ariaLabel = 'Special-use airspace detail',
} = {}) {
  const root = el('section', 'qld-special-panel');
  if (tone === 'flood') root.classList.add('qld-special-panel--flood');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', ariaLabel);
  root.hidden = true;

  const header = el('header', 'qld-special-header');
  const badge = el('span', 'qld-special-badge', 'Special-use airspace');
  const closeButton = el('button', 'qld-special-close', '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Close detail');
  header.append(badge, closeButton);
  root.append(header);

  const title = el('h2', 'qld-special-title', '');
  root.append(title);

  const rowsEl = el('div', 'qld-special-rows');
  const rowValues = new Map();
  for (const row of rows) {
    const rowEl = el('div', 'qld-special-row');
    rowEl.append(el('div', 'qld-special-label', row.label));
    const value = el('div', 'qld-special-value');
    rowEl.append(value);
    rowsEl.append(rowEl);
    rowValues.set(row.key, value);
  }
  root.append(rowsEl);

  const source = el('p', 'qld-special-source', '');
  root.append(source);
  const link = el('a', 'qld-special-link', '');
  link.target = '_blank';
  link.rel = 'noopener';
  link.hidden = true;
  root.append(link);
  const liability = el('p', 'qld-special-liability', '');
  root.append(liability);

  const hide = () => {
    if (root.hidden) return;
    root.hidden = true;
    onClose();
  };
  closeButton.addEventListener('click', hide);
  const onKeyDown = (event) => {
    if (event.key === 'Escape' && !root.hidden) hide();
  };
  document.addEventListener('keydown', onKeyDown);

  return {
    element: root,
    show(detail) {
      if (!detail || typeof detail !== 'object') return;
      badge.textContent = `${detail.typeName ?? 'Special-use'} area`;
      title.textContent = detail.name ?? 'Unnamed airspace';
      for (const [key, value] of rowValues) {
        value.textContent = detail[key] ?? '';
      }
      source.textContent = detail.sourceLine ?? '';
      if (detail.link?.href) {
        link.href = detail.link.href;
        link.textContent = detail.link.text ?? detail.link.href;
        link.hidden = false;
      } else {
        link.hidden = true;
      }
      liability.textContent = detail.liability ?? '';
      root.hidden = false;
    },
    hide,
    isOpen() {
      return !root.hidden;
    },
    destroy() {
      document.removeEventListener('keydown', onKeyDown);
      root.remove();
    },
  };
}
