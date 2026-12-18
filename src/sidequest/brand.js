/* ------------------------------------------------------------------ brand, themes and density
   A company look: a logo in a corner of every slide, a brand colour or two in place of the
   theme's accents, and a footer line. Saved as the company template, it can be applied to any
   presentation and is used for new ones. Density: Sparse gives a point room to breathe; Dense
   fits more on one slide. Set it for the whole presentation and override it on one slide. The
   layout itself stays fixed: density changes sizes and spacing, never where things go. */
const DENSITIES = [['sparse', 'Sparse'], ['normal', 'Normal'], ['dense', 'Dense']];
const COMPANY_KEY = 'sidequest.company';
const LOGO_POS = [['tr', 'Top right'], ['tl', 'Top left'], ['br', 'Bottom right'], ['bl', 'Bottom left']];
const densityOf = s => s?.c?.density || deck.density || 'normal';
/* Hex colours only: they go into a style attribute. */
const hexOk = c => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || ''));
function brandStyle() {
  const b = deck.brand || {};
  return [hexOk(b.accent) && `--s-accent:${b.accent}`, hexOk(b.accent2) && `--s-accent2:${b.accent2}`].filter(Boolean).join(';');
}
function brandHTML(s, opt) {
  const b = deck.brand || {}; if (!b.logo && !b.footer) return '';
  const title = s.template === 'title' && b.logoOnTitle === false;
  const logo = b.logo && !title ? `<div class="blogo bl-${b.logoPos || 'tr'}"><img src="${b.logo}" alt="" draggable="false"></div>` : '';
  const foot = b.footer ? `<div class="bfoot">${esc(b.footer)}</div>` : '';
  return logo + foot;
}
function companyTemplate() { try { return JSON.parse(localStorage.getItem(COMPANY_KEY) || 'null'); } catch (_) { return null; } }
function saveCompanyTemplate() {
  const t = { theme: deck.theme, density: deck.density || 'normal', brand: structuredClone(deck.brand || {}), forNew: companyTemplate()?.forNew ?? true };
  try { localStorage.setItem(COMPANY_KEY, JSON.stringify(t)); toast('Saved as the company template: new presentations start with it'); } catch (_) { toast('This browser could not save it (storage full?)'); }
}
function applyCompanyTemplate(d = null) {
  const t = companyTemplate(); if (!t) { if (!d) toast('No company template yet: set a logo and colours, then save one'); return false; }
  const apply = x => { x.theme = t.theme || x.theme; x.density = t.density || 'normal'; x.brand = structuredClone(t.brand || {}); };
  if (d) { apply(d); return true; }
  mutate(() => apply(deck)); toast('Company template applied'); return true;
}
function pickLogo() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return; let r; try { r = await readImageFile(f); } catch (_) { toast('That file could not be read as a picture'); return; }
    mutate(() => { deck.brand = { ...(deck.brand || {}), logo: r.src }; }); toast('Logo added to every slide. Right-click the Theme button to move it'); };
  inp.click();
}
function askColour(anchor, key, label) {
  floatInput(anchor, deck.brand?.[key] || '', `${label}, e.g. #E4572E (empty: the theme's)`, v => {
    v = v.trim(); if (v && !hexOk(v)) { toast('Use a hex colour like #E4572E'); return; }
    mutate(() => { deck.brand = { ...(deck.brand || {}) }; if (v) deck.brand[key] = v; else delete deck.brand[key]; });
  });
}
/* The Theme button: themes, density, the logo and the company template, all in one menu. */
function themeMenu(el) {
  const b = deck.brand || {}, a = el.getBoundingClientRect ? el : { x: el.x, y: el.y }, t = companyTemplate(), again = fn => () => setTimeout(fn, 0);
  openMenu(el, [{ h: 'Slide theme' }, ...THEMES.map(([k, l]) => ({ label: (deck.theme === k ? '✓ ' : '') + l, fn: () => mutate(() => { deck.theme = k; }) })),
    { sep: true }, { h: 'Layout for every slide' }, ...DENSITIES.map(([k, l]) => ({ label: ((deck.density || 'normal') === k ? '✓ ' : '') + l, d: k === 'sparse' ? 'room to breathe' : k === 'dense' ? 'fits more' : '', fn: () => mutate(() => { deck.density = k; }) })),
    { sep: true }, { h: 'Company look' },
    { label: b.logo ? 'Replace the logo…' : 'Add a logo…', fn: pickLogo },
    ...(b.logo ? [{ label: 'Logo position', d: (LOGO_POS.find(p => p[0] === (b.logoPos || 'tr'))?.[1] || '') + ' ›', fn: again(() => openMenu(el, LOGO_POS.map(([k, l]) => ({ label: ((b.logoPos || 'tr') === k ? '✓ ' : '') + l, fn: () => mutate(() => { deck.brand.logoPos = k; }) })))) },
      { label: (b.logoOnTitle === false ? '' : '✓ ') + 'Logo on title slides', fn: () => mutate(() => { deck.brand.logoOnTitle = b.logoOnTitle === false; }) },
      { label: 'Remove the logo', fn: () => mutate(() => { delete deck.brand.logo; }) }] : []),
    { label: 'Brand colour…', d: b.accent || 'theme', fn: () => askColour(a, 'accent', 'Brand colour') },
    { label: 'Second colour…', d: b.accent2 || 'theme', fn: () => askColour(a, 'accent2', 'Second colour') },
    { label: 'Footer text…', d: b.footer ? b.footer.slice(0, 18) : 'none', fn: () => floatInput(a, b.footer || '', 'e.g. Company name · Confidential', v => mutate(() => { deck.brand = { ...(deck.brand || {}), footer: v.trim() }; })) },
    { sep: true },
    { label: 'Save as company template', d: 'used for new presentations', fn: saveCompanyTemplate },
    ...(t ? [{ label: 'Apply the company template', fn: () => applyCompanyTemplate() },
      { label: (t.forNew === false ? '' : '✓ ') + 'Use it for new presentations', fn: () => { t.forNew = t.forNew === false; localStorage.setItem(COMPANY_KEY, JSON.stringify(t)); } }] : [])]);
}
/* Right-click a slide: its own density, over the presentation's. */
function slideLayoutItems(s) {
  return [{ label: 'Layout', d: (DENSITIES.find(x => x[0] === densityOf(s))?.[1] || '') + (s.c.density ? '' : ' (all)') + ' ›', fn: () => setTimeout(() => openMenu({ x: innerWidth / 2 - 100, y: innerHeight / 3 }, [{ h: `Layout of slide ${slideNum(s)}` },
    { label: (!s.c.density ? '✓ ' : '') + `Same as the presentation (${DENSITIES.find(x => x[0] === (deck.density || 'normal'))[1]})`, fn: () => mutate(() => { delete s.c.density; }) },
    ...DENSITIES.map(([k, l]) => ({ label: (s.c.density === k ? '✓ ' : '') + l, fn: () => mutate(() => { s.c.density = k; }) }))]), 0) }];
}
/* A small text box floating where the person is looking. */
function floatInput(anchor, value, placeholder, done) {
  let inp = $('#float-input');
  if (!inp) { inp = document.createElement('input'); inp.id = 'float-input'; inp.className = 'float-input'; document.body.appendChild(inp); }
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, bottom: anchor.y };
  inp.style.left = Math.max(8, Math.min(r.left, innerWidth - 300)) + 'px'; inp.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - 44)) + 'px';
  inp.value = value || ''; inp.placeholder = placeholder || ''; inp.style.display = 'block';
  let open = true;
  const finish = ok => { if (!open) return; open = false; inp.onkeydown = inp.onblur = null; inp.blur(); inp.style.display = 'none'; if (ok) done(inp.value); };
  inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); };
  inp.onblur = () => finish(true);
  inp.focus(); inp.select();
}
