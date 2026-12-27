/* ------------------------------------------------------------------ reusable review templates
   Built-in engineering review structures (PDR, CDR, TRR, ECO) plus user-saved
   templates that can bootstrap a new presentation in one click. */
const SQ_TPL_KEY = 'sidequest.templates';

const REVIEW_TEMPLATES = [
  {
    id: 'tpl-pdr',
    name: 'Preliminary Design Review (PDR)',
    blurb: 'Architecture overview, key tradeoffs, power/mass budget summary, risk register and open questions hub.',
    tags: ['PDR', 'Architecture', 'Budgets'],
    make: () => {
      const d = build('Preliminary Design Review', 'midnight', [
        { k: 't', t: 'title', key: true, next: 'ctx', c: { kicker: 'Preliminary Design Review', title: 'System Architecture & Tradeoffs', sub: 'Scope · interfaces · budgets · key risks' } },
        { k: 'ctx', t: 'diagram', key: true, next: 'trade', c: { kicker: 'Architecture', title: 'System block diagram', notes: 'Link your Linkboard diagram in Details.' } },
        { k: 'trade', t: 'bullets', key: true, next: 'bud', c: { kicker: 'Design decisions', title: 'Key architectural tradeoffs', body: 'Selected topology and rationale\nAlternative designs evaluated\nInterface & connector standards\nKey assumptions & constraints' } },
        { k: 'bud', t: 'bullets', key: true, next: 'hub', c: { kicker: 'Engineering budgets', title: 'Power, mass & cost margins', body: 'Peak vs typical power demand\nBattery endurance / supply headroom\nMass and BOM target vs estimate\nCritical margins to watch' } },
        { k: 'hub', t: 'questions', key: true, next: 'sign', det: [['risks', 'Top technical risks & mitigations'], ['tests', 'Early validation & prototype plan']], c: { kicker: 'Discussion', title: 'Open PDR questions' } },
        { k: 'risks', t: 'bullets', c: { kicker: 'Risk register', title: 'Top technical risks', body: 'Risk 1 — impact, likelihood, mitigation\nRisk 2 — single-point failure analysis\nLong-lead component dependencies' } },
        { k: 'tests', t: 'bullets', c: { kicker: 'Validation', title: 'Prototype & bench test plan', body: 'Bring-up checklist & power sequencing\nInterface verification (I2C, CAN, SPI)\nEnvironmental & thermal checks' } },
        { k: 'sign', t: 'bullets', key: true, c: { kicker: 'Gate exit', title: 'PDR actions & approval', body: 'Confirm architecture freeze for detailed design\nAssign owners to open action items\nAgree target CDR date' } },
      ]);
      autoLayoutDeck(d);
      return d;
    },
  },
  {
    id: 'tpl-cdr',
    name: 'Critical Design Review (CDR)',
    blurb: 'Frozen block diagram, PCB & 3D STEP inspection slots, signal/waveform verification and release checklist.',
    tags: ['CDR', 'PCB', 'STEP'],
    make: () => {
      const d = build('Critical Design Review', 'midnight', [
        { k: 't', t: 'title', key: true, next: 'arch', c: { kicker: 'Critical Design Review', title: 'Release-Ready Design Package', sub: 'Schematics · PCB · 3D mechanical · verification' } },
        { k: 'arch', t: 'diagram', key: true, next: 'pcb', c: { kicker: 'Baseline', title: 'Frozen system architecture', notes: 'Attach the baseline Linkboard drawing and cross-probe to PCB/STEP.' } },
        { k: 'pcb', t: 'document', key: true, next: 'cad', c: { kicker: 'Electronics', title: 'PCB layout & routing review', notes: 'Import an Altium release ZIP or PDF schematic/layout.' } },
        { k: 'cad', t: 'document', key: true, next: 'sig', c: { kicker: 'Mechanical', title: '3D STEP assembly & clearances', notes: 'Attach a .step file; use Explode, Section, Measure and Compare.' } },
        { k: 'sig', t: 'signal', key: true, next: 'sign', c: { kicker: 'Verification', title: 'Key waveforms & bus captures', signal: { source: 'bytes', proto: 'analog', rate: '500k', text: 'V_3V3 (V): ramp 0..3.3 + ripple 0.08 8kHz\nI_LOAD (A): pulse 0.1..1.4 1.5kHz' } } },
        { k: 'sign', t: 'bullets', key: true, c: { kicker: 'Manufacturing release', title: 'CDR sign-off checklist', body: 'DRC/ERC clean & BOM verified\n3D enclosure clearances confirmed\nTest points & programming headers accessible\nApprove release to fabrication' } },
      ]);
      autoLayoutDeck(d);
      return d;
    },
  },
  {
    id: 'tpl-trr',
    name: 'Test Readiness Review (TRR)',
    blurb: 'Unit under test diagram, bench capture verification, protobuf telemetry check and go/no-go checklist.',
    tags: ['TRR', 'Verification', 'Captures'],
    make: () => {
      const d = build('Test Readiness Review', 'midnight', [
        { k: 't', t: 'title', key: true, next: 'uut', c: { kicker: 'Test Readiness Review', title: 'Verification & Bench Readiness', sub: 'Hardware setup · instrumentation · pass/fail criteria' } },
        { k: 'uut', t: 'diagram', key: true, next: 'cap', c: { kicker: 'Test setup', title: 'Unit under test & instrumentation' } },
        { k: 'cap', t: 'signal', key: true, next: 'msg', c: { kicker: 'Electrical checks', title: 'Expected bus & rail waveforms', signal: { source: 'bytes', proto: 'i2c', rate: '100k', text: '0x48 W 0x01 0xA5\n0x48 R 0x3C 0x9A' } } },
        { k: 'msg', t: 'proto', key: true, next: 'go', c: { kicker: 'Telemetry', title: 'Expected message payloads' } },
        { k: 'go', t: 'bullets', key: true, c: { kicker: 'Go / No-Go', title: 'Readiness criteria', body: 'Test fixtures calibrated & safety interlocks verified\nPass/fail thresholds agreed\nData logging & fault capture ready\nClear to begin test campaign' } },
      ]);
      autoLayoutDeck(d);
      return d;
    },
  },
  {
    id: 'tpl-eco',
    name: 'Engineering Change Order (ECO)',
    blurb: 'Problem statement, before/after architecture impact, validation evidence and rollout sign-off.',
    tags: ['ECO', 'Change Review'],
    make: () => {
      const d = build('Engineering Change Order', 'midnight', [
        { k: 't', t: 'title', key: true, next: 'why', c: { kicker: 'Engineering Change Order', title: 'Proposed Design Change', sub: 'Motivation · impact · validation · disposition' } },
        { k: 'why', t: 'bullets', key: true, next: 'imp', c: { kicker: 'Motivation', title: 'Why this change is needed', body: 'Root cause or requirement change\nAffected assemblies & firmware versions\nUrgency and cut-in serial number' } },
        { k: 'imp', t: 'diagram', key: true, next: 'val', c: { kicker: 'Impact', title: 'Affected subsystems & signals' } },
        { k: 'val', t: 'bullets', key: true, c: { kicker: 'Disposition', title: 'Validation & approval', body: 'Regression tests required before cut-in\nImpact on existing inventory / rework\nSign-off owners' } },
      ]);
      autoLayoutDeck(d);
      return d;
    },
  },
];

function userTemplates() {
  try { const v = JSON.parse(ls.get(SQ_TPL_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function saveUserTemplates(list) {
  return ls.set(SQ_TPL_KEY, JSON.stringify(list));
}
function saveDeckAsTemplate(name) {
  const clean = (name || '').trim();
  if (!clean) return;
  const copy = JSON.parse(JSON.stringify(deck));
  delete copy.demo;
  // Strip local binary fileIds so templates stay compact and portable.
  for (const s of copy.scenes || []) {
    for (const k of ['doc', 'signal', 'proto']) {
      if (s.c?.[k]?.fileId) { delete s.c[k].fileId; delete s.c[k].compareFileId; }
    }
  }
  for (const a of Object.values(copy.data || {})) if (a?.fileId) delete a.fileId;
  const list = userTemplates();
  list.push({ id: uid('sqt'), name: clean, blurb: `${copy.scenes.length} slides · saved from “${deck.title}”`, tags: ['Custom'], deck: copy });
  if (saveUserTemplates(list)) {
    renderLibrary();
    toast(`Saved template “${clean}”`);
  }
}
function startFromTemplate(id) {
  const builtin = REVIEW_TEMPLATES.find(x => x.id === id);
  if (builtin) {
    const d = builtin.make();
    openDeck(d, { save: true });
    closeLibrary();
    toast(`Created presentation from “${builtin.name}”`);
    return;
  }
  const custom = userTemplates().find(x => x.id === id);
  if (custom?.deck) {
    const d = normalize(JSON.parse(JSON.stringify(custom.deck)));
    d.id = uid('k');
    d.title = custom.name;
    openDeck(d, { save: true });
    closeLibrary();
    toast(`Created presentation from template “${custom.name}”`);
  }
}
