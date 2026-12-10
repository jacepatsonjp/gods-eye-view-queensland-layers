/**
 * The Personal Overlays panel: the pack's home in the app's own left
 * panel rail (8 Dec 2026, Jace) — a "Personal Overlays" entry alongside
 * the app's DATA LAYERS, UTILITIES, AUTHORING and VISUAL, with the
 * layers inside it under Australia. One row per layer in the pack, each
 * row with its own on/off toggle and an expandable variables section
 * that stays collapsed by default. A layer's variables are scoped to
 * that layer only — there are no global settings in this panel.
 *
 * The panel is a plain DOM element, not one of the app's Vue panels,
 * so it registers itself the way the app's own navigation expects:
 * it is a child of `#left-panel-stack` with `id` + `data-panel-id`,
 * a `.panel-title` the rail reads for its label, and the `collapsed`
 * class the app's layout reads to fold it. The app's rail gives it a
 * rail item automatically (fallback `more_horiz` icon — the catalog
 * has no entry for a host panel, by the app's own design), and a rail
 * click runs the app's own `setPanelCollapsed`. The app never writes
 * the `collapsed` class on a plain element (only its Vue directive
 * does that), so this module writes the class itself — see the
 * "Who writes the `collapsed` class" note below.
 *
 * This module is DOM-only and is never imported by the Node unit tests
 * (except for `AUSTRALIAN_STATES`, pure data, covered by
 * personal-overlays.test.mjs).
 */

/** The Australian states and territories, in the normal list order
 * (alphabetical, Jace 8 Dec 2026). Queensland is the only one we are
 * actively working on; the rest are empty placeholders for now. */
export const AUSTRALIAN_STATES = Object.freeze([
  Object.freeze({ name: 'Australian Capital Territory', active: false }),
  Object.freeze({ name: 'New South Wales', active: false }),
  Object.freeze({ name: 'Northern Territory', active: false }),
  Object.freeze({ name: 'Queensland', active: true }),
  Object.freeze({ name: 'South Australia', active: false }),
  Object.freeze({ name: 'Tasmania', active: false }),
  Object.freeze({ name: 'Victoria', active: false }),
  Object.freeze({ name: 'Western Australia', active: false }),
]);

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
 * @property {string} [group] Where the row lives: 'australia' (the
 *   default — Australia-wide layers) or 'queensland' (inside the
 *   Queensland state folder). Flood is the first Queensland-only
 *   layer, so it is the first row in that folder.
 * @property {string} [warning] Extra warning shown in full under
 *   the layer's head, beside the data — the flood warning (B.4.4).
 *   Only shown when present; it sits outside the collapsible
 *   section so it reads with the row, not behind a click.
 */

/**
 * Build the panel. It renders from `state` and reports every change
 * through the callbacks; the caller owns persistence.
 * @param {object} options
 * @param {QueenslandWindowLayer[]} options.layers
 * @param {{layers: Record<string, {on: boolean, variables: object}>}} options.state
 * @param {(id: string, on: boolean) => void} options.onToggle
 * @param {(id: string, key: string, value: boolean|string) => void} options.onVariableChange
 * @param {(id: string) => void} options.onRefresh
 * @param {(id: string, open: boolean) => void} [options.onSectionChange]
 *   Called when a layer's section is opened or closed. The caller
 *   owns remembering it (state.sections) — the section starts
 *   collapsed unless stored state says it was open.
 * @param {string} [options.disclaimerText] Full disclaimer shown before
 *   the layers can be used. When empty the disclaimer step is skipped.
 *   Acceptance is never persisted (10 Dec 2026, Jace): the disclaimer
 *   is the first thing shown whenever the window is opened, and the
 *   blurb and toggles stay hidden until "I understand — show the
 *   layers" is clicked. There is no `disclaimerAccepted` option and
 *   no `onDisclaimerAccepted` callback anymore — the window keeps
 *   acceptance in memory only, for the open panel, and forgets it
 *   when the panel closes.
 * @param {Record<string, {text: string, agreed: boolean, onAgreed: () => void}>} [options.layerGates]
 *   Per-layer disclosure gates. A gated layer's toggle works like
 *   this (Jace, 8 Dec 2026): the user flips the toggle on, the
 *   disclosure comes up, the user has to agree to it, the disclosure
 *   closes, and only then is the overlay allowed to show. If the
 *   user does not agree — or dismisses it without agreeing — the
 *   toggle goes back off and nothing is shown. `agreed` is whether
 *   the disclosure was already agreed to (remembered from an earlier
 *   visit); `onAgreed` is called when the user agrees, and the
 *   caller owns remembering it.
 * @returns {{element: HTMLElement, open: () => void, close: () => void,
 *   setStatus: (id: string, text: string) => void, setToggle: (id: string, on: boolean) => void, destroy: () => void}}
 */
export function createQueenslandLayersWindow({
  layers,
  state,
  onToggle,
  onVariableChange,
  onRefresh,
  onSectionChange = () => {},
  onStateChange = () => {},
  disclaimerText = '',
  layerGates = {},
}) {
  // The panel root, in the app's own panel shape: a child of
  // `#left-panel-stack` with `id` + `data-panel-id`, so the app's
  // navigation publishes it in the left rail and the app's layout
  // folds it by the `collapsed` class. It starts collapsed — the
  // rail item is the way in. The `personal-overlays-inner` class
  // ends in `-panel-inner`, matching the app's collapsed-launcher
  // selectors in `src/ui/styles/controls.css`.
  const PANEL_ID = 'personal-overlays';
  const root = el('section', 'ui-panel panel-collapsible qld-personal-overlays collapsed');
  root.id = PANEL_ID;
  root.dataset.panelId = PANEL_ID;
  root.setAttribute('aria-label', 'Personal Overlays');

  const inner = el('div', 'personal-overlays-inner');
  root.append(inner);

  const header = el('div', 'ui-panel__head panel-header qld-layers-header');
  // `.panel-title` is what the app's navigation reads for the rail
  // item's label.
  header.append(el('span', 'ui-panel__title panel-title', 'Personal Overlays'));
  header.append(el('span', 'panel-divider'));
  const disclaimerButton = el('button', 'qld-layers-disclaimer-link', 'Disclaimer');
  disclaimerButton.type = 'button';
  disclaimerButton.setAttribute('aria-label', 'Read the disclaimer again');
  header.append(disclaimerButton);
  const closeButton = el('button', 'qld-layers-close panel-collapse-btn', '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Collapse Personal Overlays');
  header.append(closeButton);
  inner.append(header);

  // The disclaimer comes first and gates everything in the window
  // (9 Dec 2026, Jace; every open, 10 Dec 2026, Jace): until it is
  // accepted, nothing else in the window is visible or interactive
  // — no blurb, no toggles, no options above or behind it. The
  // blurb and the layer rows stay hidden with it. The header above
  // is the window's own title bar and close control, not content:
  // the window still needs its title and a way to close it.
  // Acceptance is kept in memory only, for the open panel — it is
  // never stored, so the disclaimer is the first thing shown every
  // time the window is opened, not just on the first visit. The
  // header "Disclaimer" button shows it again on demand, same as
  // before.
  const hasDisclaimer = disclaimerText.trim().length > 0;
  let accepted = !hasDisclaimer;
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
  if (hasDisclaimer) inner.append(disclaimer);

  // One short line, 9 Dec 2026 (Jace): the old three-sentence blurb
  // goes, and the "Compare two layers" switch is gone with it — one
  // layer at a time, always. Short enough to sit on one visual line
  // in the 330 px panel (the first draft, at 60 characters, wrapped
  // to two — caught by the verify run). The blurb sits below the
  // disclaimer and stays hidden until the disclaimer is accepted,
  // so nothing shows above the disclaimer.
  const note = el(
    'p',
    'qld-layers-note',
    'Free public feeds — one layer at a time.',
  );
  note.hidden = !accepted;
  inner.append(note);

  // A second short line under the blurb, 10 Dec 2026 (Jace): one
  // more plain-words description of the single-layer behaviour —
  // switching one layer on turns the others off. It sits beneath
  // the blurb, never in it, so the blurb itself stays one visual
  // line. Hidden and shown with the blurb, same gate.
  const noteSub = el(
    'p',
    'qld-layers-note-sub',
    'Switch one layer on and the others switch off.',
  );
  noteSub.hidden = !accepted;
  inner.append(noteSub);

  const statusNodes = new Map();
  const toggleNodes = new Map();
  const body = el('div', 'qld-layers-body');
  body.hidden = !accepted;
  if (hasDisclaimer) disclaimer.hidden = accepted;

  const acceptDisclaimer = () => {
    accepted = true;
    disclaimer.hidden = true;
    note.hidden = false;
    noteSub.hidden = false;
    body.hidden = false;
  };
  acceptButton.addEventListener('click', acceptDisclaimer);
  disclaimerButton.addEventListener('click', () => {
    if (!hasDisclaimer) return;
    disclaimer.hidden = false;
    note.hidden = true;
    noteSub.hidden = true;
    body.hidden = true;
  });

  // Back to the disclaimer, 10 Dec 2026 (Jace): the disclaimer is
  // the first thing shown whenever the window is opened, so opening
  // the panel forgets the last acceptance and gates everything
  // again. Called from open() and from the rail click, both of
  // which only run it when the panel is actually opening — closing
  // never resets anything. The gate is hidden too, so a disclosure
  // left half-open does not survive a close and reopen.
  // Consequence, recorded plainly: closing a detail panel puts the
  // menu back by calling open(), so the menu comes back at the
  // disclaimer — the panel is open again (the restore still holds),
  // but the toggles are gated until it is accepted again.
  let gatePendingId = null;
  const resetDisclaimer = () => {
    if (!hasDisclaimer) return;
    accepted = false;
    disclaimer.hidden = false;
    note.hidden = true;
    noteSub.hidden = true;
    body.hidden = true;
    gate.hidden = true;
    gatePendingId = null;
  };

  // The per-layer disclosure gate. One panel, shown only when a
  // gated layer's toggle is flipped on before its disclosure has
  // been agreed to. The toggle goes back off the moment the
  // disclosure appears; it only goes on again if the user agrees.
  // `gatePendingId` is declared above, with resetDisclaimer — the
  // reset clears a half-open gate when the panel reopens.
  const gateAgreed = {};
  for (const [id, gate] of Object.entries(layerGates)) {
    gateAgreed[id] = gate?.agreed === true;
  }
  const gate = el('section', 'qld-gate');
  gate.setAttribute('role', 'alertdialog');
  gate.setAttribute('aria-label', 'Disclosure — please read first');
  gate.hidden = true;
  gate.append(el('h3', 'qld-gate-title', 'Please read this first'));
  const gateBody = el('div', 'qld-gate-body');
  gate.append(gateBody);
  const gateAgreeButton = el(
    'button',
    'qld-gate-agree',
    'I agree to this disclosure',
  );
  gateAgreeButton.type = 'button';
  const gateDismissButton = el('button', 'qld-gate-dismiss', 'Not now');
  gateDismissButton.type = 'button';
  gate.append(gateAgreeButton, gateDismissButton);
  inner.append(gate);

  const showGate = (id) => {
    const gateConfig = layerGates[id];
    if (!gateConfig) return;
    gatePendingId = id;
    gateBody.replaceChildren();
    for (const paragraph of String(gateConfig.text ?? '').split(/\n\n+/)) {
      if (paragraph.trim()) {
        gateBody.append(el('p', 'qld-gate-text', paragraph.trim()));
      }
    }
    gate.hidden = false;
    body.hidden = true;
  };
  const hideGate = () => {
    gate.hidden = true;
    gatePendingId = null;
    body.hidden = !accepted;
  };
  gateAgreeButton.addEventListener('click', () => {
    const id = gatePendingId;
    if (!id) return;
    gateAgreed[id] = true;
    layerGates[id]?.onAgreed?.();
    hideGate();
    // The disclosure closes, and only now is the overlay allowed:
    // flip the toggle on for real and report it.
    const toggle = toggleNodes.get(id);
    if (toggle) toggle.checked = true;
    onToggle(id, true);
  });
  gateDismissButton.addEventListener('click', () => {
    // No agreement: the toggle stays off and nothing is shown.
    hideGate();
  });

  // The hierarchy (Jace, 8 Dec 2026): the two layers already built
  // are Australia-wide, so they sit at the Australia level; under
  // Australia, one folder per state, in the normal list order
  // (alphabetical). Queensland is the only state being worked on —
  // Queensland-only layers built next (flood, BOM radar, fires, from
  // the roadmap) go in its folder. The other state folders are empty
  // placeholders for now, clearly shown as such, with no invented
  // content in them.
  const australia = el('section', 'qld-group');
  australia.dataset.group = 'australia';
  australia.append(el('h3', 'qld-group-title', 'Australia'));
  australia.append(
    el('p', 'qld-group-note', 'Australia-wide layers — they cover every state.'),
  );
  body.append(australia);

  // The Queensland folder is built here, before the layer loop, so
  // Queensland-only layers can be appended into it as they are
  // built; it is appended to the body with the other state folders
  // below, in the normal list order. Flood (9 Dec 2026) is its
  // first layer — the folder holds layers now, so it gets no
  // "empty" paragraph; the other state folders still do. The
  // folder is a <details>, collapsed by default, like every other
  // state folder: the flood toggle is one click inside it.
  const queenslandFolder = document.createElement('details');
  queenslandFolder.className = 'qld-state';
  queenslandFolder.dataset.state = 'Queensland';
  const queenslandSummary = document.createElement('summary');
  queenslandSummary.className = 'qld-state-summary';
  queenslandSummary.textContent = 'Queensland';
  queenslandSummary.append(el('span', 'qld-state-tag', 'in progress'));
  queenslandFolder.append(queenslandSummary);
  // Opening a state folder shows its border on the globe (10 Dec
  // 2026, Jace); closing it hides the border again. The caller
  // owns the border itself — the folder only reports its name and
  // whether it is open.
  queenslandFolder.addEventListener('toggle', () => {
    onStateChange('Queensland', queenslandFolder.open);
  });

  for (const layer of layers) {
    const layerState = state.layers[layer.id] ?? {
      on: false,
      variables: {},
    };
    const row = el('div', 'qld-layer');
    row.dataset.layer = layer.id;
    // Australia-wide layers sit at the Australia level;
    // Queensland-only layers sit in the Queensland folder.
    const target = layer.group === 'queensland' ? queenslandFolder : australia;

    // Collapsible section, 9 Dec 2026 (Jace): the layer's toggles
    // live in a section under its header, collapsed by default —
    // click the header to pull them down, click again to roll them
    // back up — so the panel stays short and the OpenAIP switch is
    // reachable without scrolling. The state is remembered
    // (state.sections, via onSectionChange); a layer with no stored
    // section state starts collapsed. One section per layer, built
    // by this loop, so a layer added later (flood included) gets
    // the same pattern with no per-layer code.
    const sectionOpen = state.sections?.[layer.id] === true;

    const head = el('div', 'qld-layer-head');
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.setAttribute('aria-expanded', String(sectionOpen));
    head.setAttribute(
      'aria-label',
      `${layer.title}: show or hide its options`,
    );
    const switchLabel = el('label', 'qld-switch');
    const toggle = el('input', 'qld-switch-input');
    toggle.type = 'checkbox';
    toggle.checked = layerState.on === true;
    toggle.setAttribute('aria-label', `${layer.title}: on or off`);
    const slider = el('span', 'qld-switch-slider');
    switchLabel.append(toggle, slider);
    toggleNodes.set(layer.id, toggle);
    toggle.addEventListener('change', () => {
      // A gated layer cannot be switched on until its disclosure
      // has been agreed to: flipping the toggle on brings the
      // disclosure up instead, and the toggle goes back off until
      // the user agrees. Flipping it off always works.
      if (
        toggle.checked &&
        layerGates[layer.id] &&
        gateAgreed[layer.id] !== true
      ) {
        toggle.checked = false;
        showGate(layer.id);
        return;
      }
      onToggle(layer.id, toggle.checked);
    });

    const titles = el('div', 'qld-layer-titles');
    titles.append(el('div', 'qld-layer-title', layer.title));
    titles.append(el('div', 'qld-layer-blurb', layer.blurb));
    const status = el('div', 'qld-layer-status', 'Not loaded yet');
    statusNodes.set(layer.id, status);
    titles.append(status);

    const chevron = el('span', 'qld-layer-chevron', sectionOpen ? '▾' : '▸');
    chevron.setAttribute('aria-hidden', 'true');

    head.append(switchLabel, titles, chevron);
    row.append(head);

    // A layer's own extra warning, in full, beside the data (the
    // flood warning, B.4.4) — outside the collapsible section, so
    // it reads with the row rather than hiding behind a click.
    if (typeof layer.warning === 'string' && layer.warning.trim()) {
      row.append(el('p', 'qld-layer-warning', layer.warning.trim()));
    }

    const section = el('div', 'qld-layer-section');
    section.hidden = !sectionOpen;
    row.append(section);

    const setSectionOpen = (open) => {
      section.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
      chevron.textContent = open ? '▾' : '▸';
      onSectionChange(layer.id, open);
    };
    head.addEventListener('click', (event) => {
      // The on/off switch lives in the head but is its own
      // control: clicking it switches the layer, never the
      // section. Everything else in the head opens or closes it.
      if (event.target.closest('.qld-switch')) return;
      setSectionOpen(section.hidden);
    });
    head.addEventListener('keydown', (event) => {
      if (event.target !== head) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      setSectionOpen(section.hidden);
    });

    // Per-colour / per-height toggles, inside the layer's section
    // (9 Dec 2026, Jace): one click per colour / band, so he can
    // look at one thing at a time without opening anything else.
    // Each toggle is a checkbox + its band colour as a swatch +
    // label, wired through the same onVariableChange callback as
    // the other variables. Variables without `visible` sit below
    // them in the same section.
    const visibleVariables = layer.variables.filter(
      (variable) => variable.visible === true,
    );
    if (visibleVariables.length > 0) {
      const toggles = el('div', 'qld-layer-toggles');
      toggles.setAttribute('aria-label', `${layer.title}: show or hide each colour`);
      for (const variable of visibleVariables) {
        const current = layerState.variables[variable.key];
        const label = el('label', 'qld-toggle qld-var-check');
        label.dataset.variableKey = variable.key;
        const input = el('input');
        input.type = 'checkbox';
        input.checked = current === true;
        input.dataset.variableKey = variable.key;
        input.setAttribute('aria-label', `${layer.title}: ${variable.label}`);
        input.addEventListener('change', () =>
          onVariableChange(layer.id, variable.key, input.checked),
        );
        label.append(input);
        if (variable.swatch) {
          const swatch = el('span', 'qld-toggle-swatch');
          swatch.style.backgroundColor = variable.swatch;
          swatch.setAttribute('aria-hidden', 'true');
          label.append(swatch);
        }
        label.append(el('span', null, variable.label));
        toggles.append(label);
      }
      section.append(toggles);
    }

    const vars = el('div', 'qld-layer-vars');

    // The section holds the variables that are not visible toggles
    // (see above) — minRadius, majorAirfieldsOnly, autoRefresh —
    // plus Refresh now.
    for (const variable of layer.variables.filter(
      (v) => v.visible !== true,
    )) {
      const current = layerState.variables[variable.key];
      if (variable.kind === 'checkbox') {
        const label = el('label', 'qld-var qld-var-check');
        label.dataset.variableKey = variable.key;
        const input = el('input');
        input.type = 'checkbox';
        input.checked = current === true;
        input.dataset.variableKey = variable.key;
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
    section.append(vars);
    target.append(row);
  }

  for (const stateEntry of AUSTRALIAN_STATES) {
    // Queensland holds its layers now (flood first, 9 Dec 2026):
    // the folder built above, with its rows already inside it.
    // Every other state is still an empty placeholder.
    if (
      stateEntry.name === 'Queensland' &&
      queenslandFolder.querySelector('.qld-layer')
    ) {
      body.append(queenslandFolder);
      continue;
    }
    const folder = document.createElement('details');
    folder.className = 'qld-state';
    folder.dataset.state = stateEntry.name;
    const summary = document.createElement('summary');
    summary.className = 'qld-state-summary';
    summary.textContent = stateEntry.name;
    if (stateEntry.active) {
      summary.append(el('span', 'qld-state-tag', 'in progress'));
    }
    folder.append(summary);
    folder.append(
      el(
        'p',
        'qld-state-empty',
        stateEntry.active
          ? 'No Queensland-only layers yet. The Australia-wide layers above cover Queensland today; Queensland-only layers from the roadmap (flood, BOM radar, fires) will appear here.'
          : 'No layers yet.',
      ),
    );
    // Opening a state folder shows its border on the globe (10 Dec
    // 2026, Jace); closing it hides the border again — empty
    // placeholders included, so the border cutoff is visible for
    // every state.
    folder.addEventListener('toggle', () => {
      onStateChange(stateEntry.name, folder.open);
    });
    body.append(folder);
  }

  inner.append(body);

  // Who writes the `collapsed` class — the lesson from the first
  // browser test (8 Dec 2026). The app never writes it on a plain
  // host element: only its Vue directive does that, and a plain
  // element never gets the directive. And the rail item's active
  // state derives from the class (navigation sync reads the class),
  // so mirroring the rail item onto the class is circular — the
  // rail waits for the class, the class waits for the rail, and a
  // rail click changes nothing (proven by probe: synthetic and real
  // clicks alike left the panel shut). So this module owns the
  // class itself, and the app's store follows it through the
  // navigation sync:
  //  1. A click listener on the left rail host (bubble phase, so it
  //     runs after the button's own Vue handler has read the old
  //     class and set the store) toggles the class when our rail
  //     item is clicked. Listening on the host, not the button,
  //     survives the button being re-rendered.
  //  2. A stack observer collapses ours whenever another panel in
  //     the stack opens — opening a peer closes ours in the app's
  //     store only, so the class has to follow from here.
  //  3. Escape with focus inside the panel closes it, mirroring the
  //     app's own `collapsePanelOnEscape` (the app never binds that
  //     helper to a host panel, so this module does it).
  const RAIL_ITEM_SELECTOR = `[data-rail-item="${PANEL_ID}"]`;
  const LEFT_RAIL_SELECTOR = '.gev-panel-rail--left';
  let railHostListener = null;
  let stackObserver = null;
  let bodyObserver = null;

  const onRailHostClick = (event) => {
    if (!event.target?.closest?.(RAIL_ITEM_SELECTOR)) return;
    // Opening the panel goes back to the disclaimer first (10 Dec
    // 2026, Jace) — only when it is actually opening, not when
    // the same click closes it.
    if (root.classList.contains('collapsed')) resetDisclaimer();
    root.classList.toggle('collapsed');
  };

  const watchRailHost = () => {
    const host = document.querySelector(LEFT_RAIL_SELECTOR);
    if (!host) return false;
    if (!railHostListener) {
      railHostListener = onRailHostClick;
      host.addEventListener('click', railHostListener);
    }
    return true;
  };

  const startStackObserver = () => {
    const stack = document.getElementById('left-panel-stack');
    if (!stack) return false;
    if (stackObserver) return true;
    stackObserver = new MutationObserver(() => {
      // The rail host renders with the app shell; wire its click
      // once it is there.
      watchRailHost();
      if (root.classList.contains('collapsed')) return;
      for (const peer of stack.querySelectorAll('[data-panel-id]')) {
        if (peer !== root && !peer.classList.contains('collapsed') && !peer.hidden) {
          root.classList.add('collapsed');
          return;
        }
      }
    });
    stackObserver.observe(stack, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'hidden'],
    });
    return true;
  };

  // The rail host and the stack both render with the app shell,
  // normally before this pack is imported; wait for either if not.
  if (!watchRailHost() || !startStackObserver()) {
    bodyObserver = new MutationObserver(() => {
      if (watchRailHost() && startStackObserver()) {
        bodyObserver?.disconnect();
        bodyObserver = null;
      }
    });
    bodyObserver.observe(document.body, { childList: true, subtree: true });
  }

  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (root.classList.contains('collapsed')) return;
    if (!root.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });

  // Open and close go through the rail item when the panel is in
  // the stack — the app's own path, so opening this panel collapses
  // its peers the way the app's one-open-panel-per-side rule
  // requires. Without a rail item (a shell without the left rail),
  // the class is toggled directly and the app's navigation
  // re-derives the store from it. Outside the stack altogether
  // (the standalone fallback in index.mjs), the panel is a plain
  // shown/hidden box again, like it was before the rail move.
  const inStack = () => root.parentElement?.id === 'left-panel-stack';
  const open = () => {
    if (!inStack()) {
      resetDisclaimer();
      root.hidden = false;
      return;
    }
    if (!root.classList.contains('collapsed')) return;
    // Opening the panel goes back to the disclaimer first (10 Dec
    // 2026, Jace).
    resetDisclaimer();
    const item = document.querySelector(RAIL_ITEM_SELECTOR);
    if (item) item.click();
    else root.classList.remove('collapsed');
  };
  const close = () => {
    if (!inStack()) {
      root.hidden = true;
      return;
    }
    if (root.classList.contains('collapsed')) return;
    const item = document.querySelector(RAIL_ITEM_SELECTOR);
    if (item) item.click();
    else root.classList.add('collapsed');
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
    // Set a layer's toggle from outside the window (single-overlay:
    // switching one layer on switches the other off). Setting
    // `.checked` directly does not fire the toggle's `change`
    // listener, so this never loops back into `onToggle`.
    setToggle(id, on) {
      const node = toggleNodes.get(id);
      if (node) node.checked = on === true;
    },
    destroy() {
      bodyObserver?.disconnect();
      bodyObserver = null;
      stackObserver?.disconnect();
      stackObserver = null;
      if (railHostListener) {
        document
          .querySelector(LEFT_RAIL_SELECTOR)
          ?.removeEventListener('click', railHostListener);
        railHostListener = null;
      }
      root.remove();
    },
  };
}

// The standalone button, used only if the app's left panel stack
// never shows (the fallback in index.mjs). The rail item is the way
// in when the panel is in the stack; this button is the way back in
// when it is not.
/**
 * @param {object} options
 * @param {() => void} options.onClick
 * @returns {HTMLButtonElement}
 */
export function createQueenslandLayersButton({ onClick }) {
  const button = el('button', 'qld-layers-button', 'Personal Overlays');
  button.type = 'button';
  button.setAttribute('aria-label', 'Open Personal Overlays');
  button.addEventListener('click', onClick);
  return button;
}
