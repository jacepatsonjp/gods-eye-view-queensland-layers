/**
 * The Queensland layers window: one row per layer in the pack, each row
 * with its own on/off toggle and an expandable variables section that
 * stays collapsed by default. A layer's variables are scoped to that
 * layer only — there are no global settings in this window.
 *
 * This module is DOM-only and is never imported by the Node unit tests.
 */

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

/**
 * @typedef {object} QueenslandWindowLayer
 * @property {string} id
 * @property {string} title
 * @property {string} blurb
 * @property {Array<{key: string, label: string, kind: 'checkbox'|'select', options?: string[]}>} variables
 */

/**
 * Build the window. It renders from `state` and reports every change
 * through the callbacks; the caller owns persistence.
 * @param {object} options
 * @param {QueenslandWindowLayer[]} options.layers
 * @param {{layers: Record<string, {on: boolean, variables: object}>}} options.state
 * @param {(id: string, on: boolean) => void} options.onToggle
 * @param {(id: string, key: string, value: boolean|string) => void} options.onVariableChange
 * @param {(id: string) => void} options.onRefresh
 * @param {string} [options.disclaimerText] Full disclaimer shown before
 *   the layers can be used. When empty the disclaimer step is skipped.
 * @param {boolean} [options.disclaimerAccepted] Whether the disclaimer
 *   was already accepted (remembered from an earlier visit).
 * @param {() => void} [options.onDisclaimerAccepted] Called when the
 *   disclaimer is accepted; the caller owns remembering it.
 * @returns {{element: HTMLElement, open: () => void, close: () => void,
 *   setStatus: (id: string, text: string) => void, destroy: () => void}}
 */
export function createQueenslandLayersWindow({
  layers,
  state,
  onToggle,
  onVariableChange,
  onRefresh,
  disclaimerText = '',
  disclaimerAccepted = false,
  onDisclaimerAccepted = () => {},
}) {
  const root = el('section', 'qld-layers-window');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Queensland layers');
  root.hidden = true;

  const header = el('header', 'qld-layers-header');
  header.append(el('h2', 'qld-layers-title', 'Queensland layers'));
  const disclaimerButton = el('button', 'qld-layers-disclaimer-link', 'Disclaimer');
  disclaimerButton.type = 'button';
  disclaimerButton.setAttribute('aria-label', 'Read the disclaimer again');
  header.append(disclaimerButton);
  const closeButton = el('button', 'qld-layers-close', '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Close Queensland layers');
  header.append(closeButton);
  root.append(header);
  root.append(
    el(
      'p',
      'qld-layers-note',
      'A local add-on pack — free public feeds, no accounts, no keys. ' +
        'Each layer switches on its own; its options belong to it alone.',
    ),
  );

  // The disclaimer comes first and gates the layers: until it is
  // accepted, the layer rows stay hidden and cannot be switched.
  // The acceptance is remembered (the caller stores it), so it only
  // appears on the first visit — or again on demand via the header
  // "Disclaimer" button.
  const hasDisclaimer = disclaimerText.trim().length > 0;
  let accepted = disclaimerAccepted === true || !hasDisclaimer;
  const disclaimer = el('section', 'qld-disclaimer');
  disclaimer.setAttribute('role', 'alertdialog');
  disclaimer.setAttribute('aria-label', 'Disclaimer — please read first');
  disclaimer.append(el('h3', 'qld-disclaimer-title', 'Please read this first'));
  for (const paragraph of disclaimerText.split(/\n\n+/)) {
    if (paragraph.trim()) {
      disclaimer.append(el('p', 'qld-disclaimer-text', paragraph.trim()));
    }
  }
  const acceptButton = el(
    'button',
    'qld-disclaimer-accept',
    'I understand — show the layers',
  );
  acceptButton.type = 'button';
  disclaimer.append(acceptButton);
  if (hasDisclaimer) root.append(disclaimer);

  const statusNodes = new Map();
  const body = el('div', 'qld-layers-body');
  body.hidden = !accepted;
  if (hasDisclaimer) disclaimer.hidden = accepted;

  const acceptDisclaimer = () => {
    accepted = true;
    disclaimer.hidden = true;
    body.hidden = false;
    onDisclaimerAccepted();
  };
  acceptButton.addEventListener('click', acceptDisclaimer);
  disclaimerButton.addEventListener('click', () => {
    if (!hasDisclaimer) return;
    disclaimer.hidden = false;
    body.hidden = true;
  });

  for (const layer of layers) {
    const layerState = state.layers[layer.id] ?? {
      on: false,
      variables: {},
    };
    const row = el('div', 'qld-layer');
    row.dataset.layer = layer.id;

    const head = el('div', 'qld-layer-head');
    const switchLabel = el('label', 'qld-switch');
    const toggle = el('input', 'qld-switch-input');
    toggle.type = 'checkbox';
    toggle.checked = layerState.on === true;
    toggle.setAttribute('aria-label', `${layer.title}: on or off`);
    const slider = el('span', 'qld-switch-slider');
    switchLabel.append(toggle, slider);
    toggle.addEventListener('change', () => onToggle(layer.id, toggle.checked));

    const titles = el('div', 'qld-layer-titles');
    titles.append(el('div', 'qld-layer-title', layer.title));
    titles.append(el('div', 'qld-layer-blurb', layer.blurb));
    const status = el('div', 'qld-layer-status', 'Not loaded yet');
    statusNodes.set(layer.id, status);
    titles.append(status);

    const optionsButton = el('button', 'qld-layer-options', 'Options');
    optionsButton.type = 'button';
    optionsButton.setAttribute('aria-expanded', 'false');

    head.append(switchLabel, titles, optionsButton);
    row.append(head);

    const vars = el('div', 'qld-layer-vars');
    vars.hidden = true;
    optionsButton.addEventListener('click', () => {
      vars.hidden = !vars.hidden;
      optionsButton.setAttribute(
        'aria-expanded',
        String(!vars.hidden),
      );
      optionsButton.textContent = vars.hidden ? 'Options' : 'Hide options';
    });

    for (const variable of layer.variables) {
      const current = layerState.variables[variable.key];
      if (variable.kind === 'checkbox') {
        const label = el('label', 'qld-var qld-var-check');
        const input = el('input');
        input.type = 'checkbox';
        input.checked = current === true;
        input.addEventListener('change', () =>
          onVariableChange(layer.id, variable.key, input.checked),
        );
        label.append(input, el('span', null, variable.label));
        vars.append(label);
      } else {
        const label = el('label', 'qld-var qld-var-select');
        label.append(el('span', null, variable.label));
        const select = el('select', 'qld-var-select-input');
        for (const option of variable.options ?? []) {
          const optionEl = el('option', null, option);
          optionEl.value = option;
          select.append(optionEl);
        }
        select.value = typeof current === 'string' ? current : '';
        select.addEventListener('change', () =>
          onVariableChange(layer.id, variable.key, select.value),
        );
        label.append(select);
        vars.append(label);
      }
    }

    const refreshButton = el('button', 'qld-layer-refresh', 'Refresh now');
    refreshButton.type = 'button';
    refreshButton.addEventListener('click', () => onRefresh(layer.id));
    vars.append(refreshButton);
    row.append(vars);
    body.append(row);
  }

  root.append(body);

  const open = () => {
    root.hidden = false;
  };
  const close = () => {
    root.hidden = true;
  };
  closeButton.addEventListener('click', close);

  return {
    element: root,
    open,
    close,
    setStatus(id, text) {
      const node = statusNodes.get(id);
      if (node) node.textContent = text;
    },
    destroy() {
      root.remove();
    },
  };
}

/**
 * The small button that opens the window. Fixed to the bottom-left so it
 * sits clear of the globe's own controls.
 * @param {object} options
 * @param {() => void} options.onClick
 * @returns {HTMLButtonElement}
 */
export function createQueenslandLayersButton({ onClick }) {
  const button = el('button', 'qld-layers-button', 'QLD Layers');
  button.type = 'button';
  button.setAttribute('aria-label', 'Open Queensland layers');
  button.addEventListener('click', onClick);
  return button;
}
