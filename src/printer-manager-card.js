/*
 * 3D-Drucker Card – Drucker aus BamBuddy, ha-bambulab, OctoPrint, PrusaLink, Moonraker … im Stil der übrigen Manager Cards.
 * Je Drucker eine Kachel: Zustand, aktueller Druck mit Fortschritt, Restzeit, Ende und Schicht, Düsen-, Bett- und
 * Kammertemperatur, Vorschaubild bzw. Kamera, AMS-Fächer mit Filamentfarbe, Fehler und Wartung; Tasten Licht,
 * Pause/Fortsetzen und Abbrechen (mit Rückfrage). Die Rollen der Entitäten erkennt window.__hmcPrinter (00-activity.js).
 * Farben wie im Dashboard: rot druckt, gelb pausiert, grün bereit.
 *
 * Konfiguration (alle optional):
 *   type: custom:printer-manager-card
 *   integrations: [bambuddy, octoprint]   # Standard: alle bekannten Drucker-Integrationen
 *   min_width: 340
 *   camera: true            # Kamerabild statt Vorschau, solange gedruckt wird
 */
{
const VERSION = '1.0.0';
const BAD = ['unavailable', 'unknown'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: d });
const keyOf = (ent) => `${ent.translation_key || ''} ${ent.entity_id}`.toLowerCase();

function morph(target, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  morphChildren(target, tpl.content);
}
function morphChildren(a, b) {
  const an = [...a.childNodes]; const bn = [...b.childNodes];
  bn.forEach((y, i) => {
    const x = an[i];
    if (!x) { a.appendChild(y); return; }
    const same = x.nodeType === y.nodeType && (x.nodeType !== 1
      || (x.tagName === y.tagName && (x.getAttribute('data-k') || '') === (y.getAttribute('data-k') || '')));
    if (!same) { a.replaceChild(y, x); return; }
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    // Eingebettete HA-Elemente (Tag mit Bindestrich) verwalten ihren Inhalt selbst: nur gesetzte Attribute abgleichen
    const custom = x.tagName.includes('-');
    if (!custom) for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    if (!custom && !x.hasAttribute('data-keep')) morphChildren(x, y);
  });
  for (let i = bn.length; i < an.length; i++) an[i].remove();
}

const STYLE = `
  :host { --mc-c: #00ae42; }
  :host { display:block; padding:12px; box-sizing:border-box; }
  * { box-sizing:border-box; }
  .toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:12px 16px;
    background: var(--app-header-background-color, var(--primary-color)); color: var(--app-header-text-color, #fff);
    border-radius: var(--ha-card-border-radius, 12px); margin-bottom:12px; }
  .toolbar .title { font-size:20px; font-weight:500; margin-right:auto; display:flex; align-items:center; gap:8px; }
  .toolbar input, .toolbar select { background: rgba(255,255,255,.12); color: inherit; border: 1px solid rgba(255,255,255,.3);
    border-radius: 8px; padding: 6px 10px; font: inherit; font-size:14px; }
  .toolbar select option { color: var(--primary-text-color); background: var(--card-background-color); }
  .toolbar input::placeholder { color: rgba(255,255,255,.7); }
  .stats { font-size:13px; opacity:.9; width:100%; display:flex; gap:16px; flex-wrap:wrap; }
  .grid { display:grid; gap:12px; grid-template-columns: repeat(auto-fill, minmax(var(--smc-min, 320px), 1fr)); }
  .dev { background: var(--ha-card-background, var(--card-background-color)); border-radius: var(--ha-card-border-radius, 12px);
    box-shadow: var(--ha-card-box-shadow, none); border: 1px solid var(--divider-color); display:flex; flex-direction:column; overflow:hidden; }
  .dev.offline { opacity:.55; }${window.__hmcActCss || ''}
  .head { display:flex; align-items:center; gap:12px; padding:14px 14px 6px; }
  .ico { position:relative; width:44px; height:44px; border-radius:10px; background: var(--secondary-background-color);
    display:flex; align-items:center; justify-content:center; flex:none; }
  .ico ha-icon { --mdc-icon-size:28px; color: var(--mc-c); }
  .dev.warnst .ico ha-icon { color: var(--warning-color, #ffa600); }
  .dot { position:absolute; right:-3px; bottom:-3px; width:14px; height:14px; border-radius:50%;
    border:2px solid var(--card-background-color); background: var(--success-color, #43a047); }
  .dev.warnst .dot { background: var(--warning-color, #ffa600); }
  .offline .dot { background: var(--error-color, #db4437); }
  .name { font-size:17px; font-weight:600; line-height:1.2; flex:1; min-width:0; overflow-wrap:anywhere; }
  .name small { display:block; font-size:12px; font-weight:400; color: var(--secondary-text-color); }
  .iconbtn { background:none; border:none; cursor:pointer; color: var(--secondary-text-color); padding:6px; border-radius:50%; line-height:0; }
  .iconbtn:hover { background: var(--secondary-background-color); color: var(--primary-text-color); }
  .iconbtn[disabled] { opacity:.35; cursor:default; }
  .kpis { display:grid; grid-template-columns: repeat(3, 1fr); gap:6px; padding: 6px 14px 4px; }
  .kpi { background: var(--secondary-background-color); border-radius:10px; padding:8px 10px; cursor:pointer; min-width:0; }
  .kpi b { display:block; font-size:18px; font-variant-numeric: tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .kpi span { font-size:12px; color: var(--secondary-text-color); }
  .kpi.blk b { color: #e53935; }
  .pbar { margin: 6px 14px 2px; height:8px; border-radius:4px; background: var(--divider-color); overflow:hidden; cursor:pointer; }
  .pbar i { display:block; height:100%; background: linear-gradient(90deg, #e53935, #ff7043); border-radius:4px; }
  .pl { display:flex; justify-content:space-between; padding: 2px 14px 0; font-size:12px; color: var(--secondary-text-color); }
  .meta { padding: 8px 14px 8px; display:grid; grid-template-columns: auto 1fr; column-gap:12px; row-gap:2px; font-size:13px; }
  .meta .k { color: var(--secondary-text-color); }
  .meta .v { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-variant-numeric: tabular-nums; cursor:pointer; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; padding: 0 14px 8px; }
  .chip { font-size:11px; padding:2px 8px; border-radius:10px; background: var(--secondary-background-color); color: var(--secondary-text-color);
    display:inline-flex; align-items:center; gap:4px; cursor:pointer; }
  .chip ha-icon { --mdc-icon-size:14px; }
  .chip.warn { background: rgba(255,166,0,.18); color: var(--warning-color, #ffa600); }
  .chip.ok { background: rgba(67,160,71,.15); color: var(--success-color, #43a047); }
  .chip.err { background: rgba(219,68,55,.15); color: var(--error-color, #db4437); }
  .foot { display:flex; align-items:center; gap:4px; padding:6px 10px; border-top:1px solid var(--divider-color);
    background: var(--secondary-background-color); margin-top:auto; flex-wrap:wrap; }
  .foot .sp { flex:1; }
  .pbtn { background:none; border:1px solid var(--divider-color); border-radius:8px; padding:4px 8px; font: inherit; font-size:12px; cursor:pointer;
    color: var(--primary-text-color); display:inline-flex; align-items:center; gap:4px; }
  .pbtn ha-icon { --mdc-icon-size:16px; }
  .pbtn:hover { background: var(--card-background-color); }
  .pbtn[disabled] { opacity:.4; cursor:default; }
  .tog { position:relative; width:40px; height:22px; border-radius:11px; background: var(--switch-unchecked-track-color, #9e9e9e);
    border:none; cursor:pointer; flex:none; transition: background .15s; }
  .tog::after { content:''; position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff; transition:left .15s; }
  .tog.on { background: var(--switch-checked-track-color, var(--primary-color)); }
  .tog.on::after { left:21px; }
  .tog[disabled] { opacity:.4; cursor:default; }
  .tl { font-size:12px; color: var(--secondary-text-color); margin-right:4px; }

  .bars { padding: 4px 14px 2px; display:flex; flex-direction:column; gap:6px; }
  .bar { cursor:pointer; }
  .bar .l { display:flex; justify-content:space-between; font-size:12px; color: var(--secondary-text-color); margin-bottom:2px; }
  .bar .l b { color: var(--primary-text-color); font-weight:500; }
  .bar .t { height:8px; border-radius:4px; background: var(--divider-color); overflow:hidden; }
  .bar .t i { display:block; height:100%; border-radius:4px; background: var(--primary-color); }
  .bar .t i.w { background: var(--warning-color, #ffa600); } .bar .t i.c { background: var(--error-color, #db4437); }
  .disks { padding: 4px 14px 6px; display:flex; flex-direction:column; gap:2px; font-size:13px; }
  .disk { display:flex; align-items:center; gap:8px; cursor:pointer; padding:3px 0; border-bottom: 1px solid var(--divider-color); }
  .disk:last-child { border-bottom:none; }
  .disk ha-icon { --mdc-icon-size:18px; color: var(--secondary-text-color); }
  .disk .dn { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .disk .ds { font-size:12px; color: var(--success-color, #43a047); } .disk .ds.bad { color: var(--error-color, #db4437); }
  .disk .dt { font-size:12px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; min-width:44px; text-align:right; }
  .sect { font-size:11px; text-transform:uppercase; letter-spacing:.04em; color: var(--secondary-text-color); padding: 8px 14px 0; }
  .pbtn.warn { border-color: var(--warning-color, #ffa600); color: var(--warning-color, #ffa600); }
  .pbtn.err { border-color: var(--error-color, #db4437); color: var(--error-color, #db4437); }
  .pbtn.go { border-color: var(--success-color, #43a047); color: var(--success-color, #43a047); }
  .empty { padding:24px; text-align:center; color: var(--secondary-text-color); }
  [hidden] { display:none !important; }
  .dlg-bg { position:fixed; inset:0; background: rgba(0,0,0,.45); z-index:100; display:flex; align-items:center; justify-content:center; padding:16px; }
  .dlg { background: var(--card-background-color); color: var(--primary-text-color); border-radius: 16px; width:min(640px, 100%);
    max-height: calc(100vh - 32px); display:flex; flex-direction:column; box-shadow: 0 8px 32px rgba(0,0,0,.4); }
  .dlg-h { display:flex; align-items:center; gap:12px; padding:16px 16px 8px 20px; }
  .dlg-h .t { font-size:20px; font-weight:600; flex:1; }
  .dlg-h ha-icon { --mdc-icon-size:30px; color:var(--mc-c); }
  .dlg-web { display:flex; align-items:center; justify-content:center; gap:8px; margin: 0 20px 8px; padding:8px; border-radius:8px;
    color: var(--primary-color); text-decoration:none; font-weight:500; border:1px solid var(--divider-color); }
  .dlg-web:hover { background: var(--secondary-background-color); }
  .dlg-b { overflow:auto; padding: 0 20px 16px; }
  .dlg-b h4 { margin: 14px 0 4px; font-size:13px; text-transform:uppercase; letter-spacing:.04em; color: var(--secondary-text-color); }
  .kv { display:flex; justify-content:space-between; gap:16px; padding:5px 0; font-size:14px; border-bottom:1px solid var(--divider-color); }
  .kv:last-child { border-bottom:none; }
  .kv .k { font-weight:600; }
  .kv .v { text-align:right; word-break:break-all; font-variant-numeric: tabular-nums; }
  .kv.e { cursor:pointer; } .kv.e .k { font-weight:400; color: var(--secondary-text-color); }
  .dlg-f { display:flex; justify-content:flex-end; padding: 8px 16px 16px; }
  .btn { background: var(--primary-color); color: var(--text-primary-color, #fff); border:none; border-radius:8px; padding:8px 18px; font: inherit; cursor:pointer; }
`;

const STATE = { printing: ['Druckt', 'mdi:printer-3d-nozzle'], paused: ['Pausiert', 'mdi:pause-circle-outline'], error: ['Fehler', 'mdi:alert-circle-outline'],
  finished: ['Fertig', 'mdi:check-circle-outline'], idle: ['Bereit', 'mdi:printer-3d'], offline: ['Offline', 'mdi:printer-3d-off'] };
const EXTRA = `
  .prev { position:relative; margin: 6px 14px 0; border-radius: 10px; overflow:hidden; background: var(--secondary-background-color); aspect-ratio: 16/9; cursor:pointer; }
  .prev img { width:100%; height:100%; object-fit: contain; display:block; }
  .prev .ov { position:absolute; left:8px; bottom:8px; right:8px; display:flex; justify-content:space-between; font-size:12px; color:#fff; text-shadow: 0 1px 2px #000; }
  .file { padding: 6px 14px 0; font-size: 13px; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .file small { display:block; font-weight:400; color: var(--secondary-text-color); }
  .ams { display:flex; gap:6px; padding: 8px 14px 2px; flex-wrap: wrap; }
  .slot { flex: 1 1 0; min-width: 54px; border:1px solid var(--divider-color); border-radius: 8px; padding: 5px 6px; font-size: 11px; cursor:pointer; text-align:center; }
  .slot.act { border-color: var(--primary-color); box-shadow: 0 0 0 1px var(--primary-color) inset; }
  .slot .sw { width: 22px; height: 22px; border-radius: 50%; margin: 0 auto 3px; border: 1px solid rgba(0,0,0,.25); }
  .slot .sw.empty { background: repeating-linear-gradient(45deg, transparent 0 3px, var(--divider-color) 3px 6px) !important; }
  .slot b { display:block; font-size: 11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .slot span { color: var(--secondary-text-color); }
  .amsh { padding: 8px 14px 0; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--secondary-text-color); display:flex; justify-content:space-between; }
  .pbtn.err { border-color: var(--error-color, #db4437); color: var(--error-color, #db4437); }
  .pbtn.on { background: color-mix(in srgb, #ffc107 22%, transparent); }
`;

class PrinterManagerCard extends HTMLElement {
  setConfig(config) {
    this._config = { integrations: null, min_width: 340, camera: true, ...config };
    this._filter = this._filter || '';
    if (!this.shadowRoot) { this.attachShadow({ mode: 'open' }); this._buildShell(); }
  }

  getCardSize() { return 8; }
  getGridOptions() { return { columns: 'full' }; }
  static getStubConfig() { return {}; }

  set hass(hass) {
    this._hass = hass;
    this._devices = this._collect();
    this._renderGrid();
    if (this._infoId) this._renderInfo();
  }

  connectedCallback() { this._tick ||= setInterval(() => { if (this._hass && this._devices?.some((d) => d.pr.state === 'printing')) { this._camT = Date.now(); this._gridHtml = ''; this._renderGrid(); } }, 15000); }
  disconnectedCallback() { clearInterval(this._tick); this._tick = null; if (this._dlgHost) this._closeInfo(); }

  /* ---------- Daten ---------- */
  _plats() { return this._config.integrations || window.__hmcPrinterPlats || []; }

  _collect() {
    const hass = this._hass;
    if (!hass || !hass.entities || !hass.devices || !window.__hmcPrinter) return [];
    const plats = this._plats(); const devIds = new Set();
    for (const e of Object.values(hass.entities)) if (plats.includes(e.platform) && e.device_id && !e.hidden) devIds.add(e.device_id);
    const all = [...devIds].filter((id) => hass.devices[id] && !hass.devices[id].disabled_by).map((id) => ({ id, reg: hass.devices[id], pr: window.__hmcPrinter(hass, id) }));
    const printers = all.filter((x) => x.pr.kind === 'printer');
    const out = printers.map((x) => {
      const reg = x.reg; const name = (reg.name_by_user || reg.name || x.id).trim();
      const plat = Object.values(hass.entities).find((e) => e.device_id === x.id && plats.includes(e.platform))?.platform || '';
      // AMS: Gerät mit Fächern, das am Drucker hängt (via_device) oder dessen Name mit dem Druckernamen beginnt
      const ams = all.filter((a) => a.pr.kind === 'ams' && (a.reg.via_device_id === x.id || (a.reg.name || '').startsWith(name.split(' ').slice(0, 2).join(' '))));
      if (!ams.length && printers.length === 1) ams.push(...all.filter((a) => a.pr.kind === 'ams'));
      return { id: x.id, reg, name, pr: x.pr, plat, ams, model: reg.model || '', area: (reg.area_id && hass.areas?.[reg.area_id]?.name) || '', url: reg.configuration_url || '' };
    });
    return out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  _st(id) { return id ? this._hass.states[id] : null; }
  _n(id) { const s = this._st(id); if (!s || BAD.includes(s.state)) return null; const v = parseFloat(s.state); return Number.isNaN(v) ? null : v; }
  _val(st) { if (!st) return '–'; return esc(typeof this._hass.formatEntityState === 'function' ? this._hass.formatEntityState(st) : st.state); }

  _dur(min) {
    if (min == null) return '–';
    const h = Math.floor(min / 60); const m = Math.round(min % 60);
    return h ? `${h}:${String(m).padStart(2, '0')} h` : `${m} min`;
  }

  /** Restzeit in Minuten: Sensor (min/h/s) oder aus dem Ende */
  _rest(e) {
    const s = this._st(e.remaining);
    if (s && !BAD.includes(s.state)) {
      const v = parseFloat(s.state); const u = (s.attributes.unit_of_measurement || 'min').toLowerCase();
      if (!Number.isNaN(v)) return u === 'h' ? v * 60 : u === 's' ? v / 60 : u === 'd' ? v * 1440 : v;
    }
    const end = this._st(e.end); const t = end ? Date.parse(end.state) : NaN;
    return Number.isNaN(t) ? null : Math.max(0, (t - Date.now()) / 60000);
  }

  _time(id) {
    const s = this._st(id); const t = s ? Date.parse(s.state) : NaN;
    if (Number.isNaN(t)) return '';
    const d = new Date(t); const today = new Date().toDateString() === d.toDateString();
    return `${today ? '' : d.toLocaleDateString('de-DE', { weekday: 'short' }) + ' '}${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  }

  /* ---------- Rendering ---------- */
  _buildShell() {
    this.shadowRoot.innerHTML = `<style>${STYLE}${EXTRA}</style>
      <div class="toolbar">
        <div class="title"><ha-icon icon="mdi:printer-3d"></ha-icon>3D-Drucker</div>
        <input id="q" type="search" placeholder="Filtern …">
        <div class="stats" id="stats"></div>
      </div>
      <div class="grid" id="grid"></div>`;
    this._dlgHost = document.createElement('div');
    this._dlgHost.attachShadow({ mode: 'open' }).innerHTML = `<style>${STYLE}${EXTRA}</style><div id="dlg"></div>`;
    this._dlg = this._dlgHost.shadowRoot.getElementById('dlg');
    const root = this.shadowRoot;
    root.getElementById('q').addEventListener('input', (e) => { this._filter = e.target.value.toLowerCase(); this._renderGrid(); });
    root.getElementById('grid').addEventListener('click', (e) => this._onClick(e));
    this._dlg.addEventListener('click', (e) => {
      if (e.target.classList?.contains('dlg-bg')) { this._closeInfo(); return; }
      const path = e.composedPath();
      if (!path.some((el) => el.dataset && el.dataset.act)) {
        const more = path.find((el) => el.dataset && el.dataset.more);
        if (more) { this._closeInfo(); this._fire('hass-more-info', { entityId: more.dataset.more }); return; }
      }
      this._onClick(e);
    });
  }

  _renderGrid() {
    const root = this.shadowRoot;
    if (!root || !this._devices) return;
    root.host.style.setProperty('--smc-min', `${this._config.min_width}px`);
    const all = this._devices; const f = this._filter;
    const list = all.filter((d) => !f || `${d.name} ${d.model} ${d.area} ${d.plat}`.toLowerCase().includes(f));
    const c = (s) => all.filter((d) => d.pr.state === s).length;
    morph(root.getElementById('stats'), `<span>${all.length} Drucker</span>${c('printing') ? `<span>${c('printing')} druckt</span>` : ''}${c('paused') ? `<span>${c('paused')} pausiert</span>` : ''}${c('error') ? `<span>${c('error')} Fehler</span>` : ''}${c('offline') ? `<span>${c('offline')} offline</span>` : ''}`);
    const html = list.length ? list.map((d) => this._tile(d)).join('') : '<div class="empty">Keine 3D-Drucker gefunden.</div>';
    if (html !== this._gridHtml) { morph(root.getElementById('grid'), html); this._gridHtml = html; }
  }

  _img(d) {
    const e = d.pr.e; const hass = this._hass;
    const cam = this._st(e.camera); const prev = this._st(e.preview);
    const useCam = cam && this._config.camera && d.pr.state === 'printing' && cam.attributes.entity_picture;
    const src = useCam ? `${cam.attributes.entity_picture}&t=${Math.floor((this._camT || Date.now()) / 15000)}` : prev?.attributes.entity_picture || cam?.attributes.entity_picture;
    if (!src || d.pr.state === 'offline') return '';
    const pct = this._n(e.progress);
    return `<div class="prev" data-more="${useCam || !prev ? e.camera : e.preview}"><img src="${esc(hass.hassUrl ? hass.hassUrl(src) : src)}" alt="" loading="lazy">
      ${d.pr.state === 'printing' || d.pr.state === 'paused' ? `<div class="ov"><span>${useCam ? 'Kamera' : 'Vorschau'}</span><span>${pct != null ? `${nf(pct)} %` : ''}</span></div>` : ''}</div>`;
  }

  _slots(d) {
    const out = [];
    for (const a of d.ams) {
      const hum = Object.values(this._hass.entities).find((x) => x.device_id === a.id && this._st(x.entity_id)?.attributes.device_class === 'humidity');
      const tmp = Object.values(this._hass.entities).find((x) => x.device_id === a.id && this._st(x.entity_id)?.attributes.device_class === 'temperature');
      const name = (a.reg.name_by_user || a.reg.name || 'AMS').replace(d.name, '').replace(/ams_\S+$/i, '').trim() || 'AMS';
      const meta = [hum ? `${this._val(this._st(hum.entity_id))}` : '', tmp ? `${this._val(this._st(tmp.entity_id))}` : ''].filter(Boolean).join(' · ');
      const slots = [...a.pr.slots].sort((x, y) => (this._st(x)?.attributes.slot ?? x).toString().localeCompare((this._st(y)?.attributes.slot ?? y).toString(), 'de', { numeric: true }));
      out.push(`<div class="amsh"><span>${esc(name.replace(/^[-–\s]+/, '') || 'AMS')}</span><span>${meta}</span></div><div class="ams">${slots.map((id) => this._slot(id)).join('')}</div>`);
    }
    const ext = this._st(d.pr.e.ext);
    if (ext && !BAD.includes(ext.state) && ext.state !== 'empty') out.push(`<div class="ams">${this._slot(d.pr.e.ext, 'Extern')}</div>`);
    return out.join('');
  }

  _slot(id, label) {
    const s = this._st(id); if (!s) return '';
    const a = s.attributes; const empty = a.empty === true || a.present === false || s.state === 'empty';
    let col = String(a.color || '').trim(); if (/^[0-9a-f]{6,8}$/i.test(col)) col = `#${col}`;
    if (/^#[0-9a-f]{8}$/i.test(col)) col = col.slice(0, 7);
    const rem = a.remaining != null && Number(a.remaining) >= 0 ? `${Math.round(Number(a.remaining))} %` : '';
    return `<div class="slot ${a.active ? 'act' : ''}" data-more="${id}" title="${esc(s.state)}"><div class="sw ${empty ? 'empty' : ''}" style="background:${esc(col || 'transparent')}"></div>
      <b>${empty ? 'leer' : esc(a.type || a.name || s.state)}</b><span>${label ? `${label} ` : ''}${rem || (a.slot != null ? `Fach ${esc(a.slot)}` : '')}</span></div>`;
  }

  _tile(d) {
    const e = d.pr.e; const st = d.pr.state; const [stTxt, stIcon] = STATE[st] || STATE.idle;
    const busy = st === 'printing' || st === 'paused';
    const t = (cur, tgt, label, unit = '°C') => {
      const c = this._n(cur); const g = this._n(tgt);
      if (c == null && g == null) return '';
      return `<div class="kpi" data-more="${cur || tgt}"><b>${c != null ? nf(c) : '–'}${g ? `<small style="font-size:12px;color:var(--secondary-text-color)"> / ${nf(g)}</small>` : ''} ${unit}</b><span>${label}</span></div>`;
    };
    const temps = [t(e.nozzle, e.nozzleT, 'Düse'), t(e.bed, e.bedT, 'Bett'), t(e.chamber, null, 'Kammer')].filter(Boolean);
    const pct = this._n(e.progress); const rest = this._rest(e); const end = this._time(e.end);
    const file = this._st(e.file); const fileTxt = file && !BAD.includes(file.state) ? file.state : '';
    const lay = this._n(e.layer); const lays = this._n(e.layers);
    const stage = this._st(e.stage); const stageTxt = stage && !BAD.includes(stage.state) && !/^(printing|idle|none)$/i.test(stage.state) ? stage.state.replace(/_/g, ' ') : '';
    const chips = [];
    const hms = this._n(e.hms); if (hms) chips.push(`<span class="chip err" data-more="${e.hms}"><ha-icon icon="mdi:alert-outline"></ha-icon>${hms} Fehler (HMS)</span>`);
    if (st === 'error') chips.push(`<span class="chip err" data-more="${e.status || e.err}"><ha-icon icon="mdi:alert-circle-outline"></ha-icon>Druckfehler</span>`);
    const mt = this._st(e.maint); if (mt && !BAD.includes(mt.state) && mt.state !== 'ok') chips.push(`<span class="chip warn" data-more="${e.maint}"><ha-icon icon="mdi:wrench-clock"></ha-icon>Wartung ${esc(mt.attributes.due_count ? `fällig (${mt.attributes.due_count})` : mt.state)}</span>`);
    const fw = this._st(e.fw); if (fw && fw.state === 'on') chips.push(`<span class="chip warn" data-more="${e.fw}"><ha-icon icon="mdi:package-up"></ha-icon>Firmware ${esc(fw.attributes.latest_version || 'Update')}</span>`);
    if (st === 'finished') chips.push('<span class="chip ok"><ha-icon icon="mdi:check-circle-outline"></ha-icon>Druck fertig</span>');
    const r = window.__hmcActRaw ? window.__hmcActRaw(this._hass, d.id) : null;
    const cls = `dev${st === 'offline' ? ' offline' : ''}${st === 'error' || hms ? ' warnst' : ''}${window.__hmcCls ? window.__hmcCls(this._hass, r ? r.a : '', true) : ''}`;
    const av = (id) => id && this._st(id) && !BAD.includes(this._st(id).state);
    const light = this._st(e.light);
    return `<div class="${cls}" data-k="${d.id}">
      <div class="head"><div class="ico"><ha-icon icon="${stIcon}"></ha-icon><span class="dot"></span></div>
        <div class="name">${esc(d.name)}<small>${esc([stTxt + (stageTxt && st !== 'idle' ? ` · ${stageTxt}` : ''), d.model, d.area].filter(Boolean).join(' · '))}</small></div>
        <button class="iconbtn" data-act="info" data-d="${d.id}" title="Details"><ha-icon icon="mdi:dots-vertical"></ha-icon></button></div>
      ${this._img(d)}
      ${busy && fileTxt ? `<div class="file" data-more="${e.file}">${esc(fileTxt)}${lay != null ? `<small>Schicht ${nf(lay)}${lays ? ` von ${nf(lays)}` : ''}</small>` : ''}</div>` : ''}
      ${busy && pct != null ? `<div class="pbar" data-more="${e.progress}"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i></div>` : ''}
      ${busy ? `<div class="kpis"><div class="kpi" data-more="${e.progress || ''}"><b>${pct != null ? `${nf(pct)} %` : '–'}</b><span>Fortschritt</span></div>
        <div class="kpi" data-more="${e.remaining || e.end || ''}"><b>${this._dur(rest)}</b><span>Restzeit</span></div>
        <div class="kpi" data-more="${e.end || ''}"><b>${end ? esc(end.replace(' Uhr', '')) : '–'}</b><span>Ende</span></div></div>` : ''}
      ${temps.length && st !== 'offline' ? `<div class="kpis">${temps.join('')}</div>` : ''}
      ${st !== 'offline' ? this._slots(d) : '<div class="empty">Drucker ist aus oder nicht verbunden.</div>'}
      <div class="chips" ${chips.length ? '' : 'hidden'}>${chips.join('')}</div>
      <div class="foot">
        ${d.url ? `<button class="iconbtn" data-act="web" data-v="${esc(d.url)}" title="Weboberfläche"><ha-icon icon="mdi:open-in-new"></ha-icon></button>` : ''}
        ${light ? `<button class="iconbtn" data-act="light" data-e="${e.light}" title="Licht" ${av(e.light) ? '' : 'disabled'} style="${light.state === 'on' ? 'color:#ffc107' : ''}"><ha-icon icon="mdi:${light.state === 'on' ? 'lightbulb-on' : 'lightbulb-outline'}"></ha-icon></button>` : ''}
        ${e.camera ? `<button class="iconbtn" data-act="more" data-e="${e.camera}" title="Kamera"><ha-icon icon="mdi:cctv"></ha-icon></button>` : ''}
        <span class="sp"></span>
        ${e.pause && st === 'printing' ? `<button class="pbtn" data-act="press" data-e="${e.pause}" ${av(e.pause) || this._st(e.pause)?.state === 'unknown' ? '' : 'disabled'}><ha-icon icon="mdi:pause"></ha-icon>Pause</button>` : ''}
        ${e.resume && st === 'paused' ? `<button class="pbtn" data-act="press" data-e="${e.resume}"><ha-icon icon="mdi:play"></ha-icon>Fortsetzen</button>` : ''}
        ${e.stop && busy ? `<button class="pbtn err" data-act="stop" data-e="${e.stop}" data-n="${esc(d.name)}"><ha-icon icon="mdi:stop"></ha-icon>Abbrechen</button>` : ''}
      </div></div>`;
  }

  _openInfo(id) { this._infoId = id; if (!this._dlgHost.isConnected) document.body.appendChild(this._dlgHost); this._renderInfo(); }
  _closeInfo() { this._infoId = null; this._infoHtml = ''; this._dlg.innerHTML = ''; this._dlgHost.remove(); }

  _renderInfo() {
    const d = this._infoId && (this._devices || []).find((x) => x.id === this._infoId);
    if (!d) { this._dlg.innerHTML = ''; return; }
    const hass = this._hass; const r = d.reg;
    const info = [['Hersteller', r.manufacturer], ['Modell', r.model], ['Firmware', r.sw_version], ['Integration', d.plat], ['Bereich', d.area], ['Zustand', (STATE[d.pr.state] || [])[0]]].filter(([, v]) => v);
    const ents = (devId, dn) => Object.values(hass.entities).filter((x) => x.device_id === devId && !x.hidden && hass.states[x.entity_id])
      .map((x) => { const s = hass.states[x.entity_id]; let l = x.name || s.attributes.friendly_name || x.entity_id; if (l.startsWith(dn)) l = l.slice(dn.length).trim(); return { id: x.entity_id, st: s, label: l || dn }; })
      .sort((a, b) => a.label.localeCompare(b.label, 'de'))
      .map((x) => `<div class="kv e" data-more="${x.id}"><span class="k">${esc(x.label)}</span><span class="v">${this._val(x.st)}</span></div>`).join('');
    const html = `<div class="dlg-bg"><div class="dlg" role="dialog">
      <div class="dlg-h"><ha-icon icon="mdi:printer-3d"></ha-icon><span class="t">${esc(d.name)}</span>
        <button class="iconbtn" data-act="close" title="Schließen"><ha-icon icon="mdi:close"></ha-icon></button></div>
      ${d.url ? `<a class="dlg-web" href="${esc(d.url)}" target="_blank" rel="noopener"><ha-icon icon="mdi:web"></ha-icon>Weboberfläche öffnen</a>` : ''}
      <div class="dlg-b"><h4>Gerät</h4>${info.map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}
        <h4>Entitäten</h4>${ents(d.id, d.name)}
        ${d.ams.map((a) => `<h4>${esc(a.reg.name_by_user || a.reg.name || 'AMS')}</h4>${ents(a.id, (a.reg.name_by_user || a.reg.name || '').trim())}`).join('')}</div>
      <div class="dlg-f"><button class="btn" data-act="close">Schließen</button></div></div></div>`;
    if (html === this._infoHtml && this._dlg.firstElementChild) return;
    const body = this._dlg.querySelector('.dlg-b'); const scroll = body ? body.scrollTop : 0;
    if (this._dlg.firstElementChild) morph(this._dlg, html); else this._dlg.innerHTML = html;
    this._infoHtml = html;
    const nb = this._dlg.querySelector('.dlg-b'); if (nb) nb.scrollTop = scroll;
  }

  /* ---------- Aktionen ---------- */
  _onClick(e) {
    const path = e.composedPath();
    const btn = path.find((el) => el.dataset && el.dataset.act);
    if (btn) { e.stopPropagation(); if (!btn.disabled) this._action(btn.dataset); return; }
    const more = path.find((el) => el.dataset && el.dataset.more);
    if (more && more.dataset.more) this._fire('hass-more-info', { entityId: more.dataset.more });
  }

  async _action(ds) {
    const hass = this._hass;
    try {
      switch (ds.act) {
        case 'press': await hass.callService('button', 'press', { entity_id: ds.e }); break;
        case 'stop':
          if (!window.confirm(`Druck auf ${ds.n} abbrechen? Das lässt sich nicht fortsetzen.`)) break;
          await hass.callService('button', 'press', { entity_id: ds.e }); break;
        case 'light': await hass.callService('light', 'toggle', { entity_id: ds.e }); break;
        case 'more': this._fire('hass-more-info', { entityId: ds.e }); break;
        case 'web': if (ds.v) window.open(ds.v, '_blank', 'noopener'); break;
        case 'info': this._openInfo(ds.d); break;
        case 'close': this._closeInfo(); break;
        default: break;
      }
    } catch (err) {
      this._fire('hass-notification', { message: `Fehler: ${err.message || err}` });
    }
  }

  _fire(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })); }
}

if (!customElements.get('printer-manager-card')) {
  customElements.define('printer-manager-card', PrinterManagerCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'printer-manager-card', name: '3D-Drucker', description: 'BamBuddy, Bambu Lab, OctoPrint, PrusaLink, Moonraker: Druck, Temperaturen, AMS, Kamera' });
  console.info(`%c PRINTER-MANAGER-CARD %c ${VERSION} `, 'background:#00ae42;color:#fff', 'background:#eee;color:#333');
}
}
