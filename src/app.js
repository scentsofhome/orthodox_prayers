const STORAGE_VERSION = 'v11';
const LEGACY_VERSION = 'v10';
const STORAGE = {
  state: `opb.${STORAGE_VERSION}.state`, legacyState: `opb.${LEGACY_VERSION}.state`,
  favorites: `opb.${STORAGE_VERSION}.favorites`, legacyFavorites: `opb.${LEGACY_VERSION}.favorites`,
  font: `opb.${STORAGE_VERSION}.font`, legacyFont: `opb.${LEGACY_VERSION}.font`,
  theme: `opb.${STORAGE_VERSION}.theme`, legacyTheme: `opb.${LEGACY_VERSION}.theme`,
  focus: `opb.${STORAGE_VERSION}.focus`, legacyFocus: `opb.${LEGACY_VERSION}.focus`,
  communion: `opb.${STORAGE_VERSION}.communion`, legacyCommunion: `opb.${LEGACY_VERSION}.communion`,
  completions: `opb.${STORAGE_VERSION}.completions`, legacyCompletions: `opb.${LEGACY_VERSION}.completions`,
  names: `opb.${STORAGE_VERSION}.names`, legacyNames: `opb.${LEGACY_VERSION}.names`,
  prefs: `opb.${STORAGE_VERSION}.prefs`, legacyPrefs: `opb.${LEGACY_VERSION}.prefs`,
  progress: `opb.${STORAGE_VERSION}.progress`, legacyProgress: `opb.${LEGACY_VERSION}.progress`
};

const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const defaultNames = { living: [], sick: [], departed: [], traveling: [], family: [] };
const defaultPrefs = {
  season: 'ordinary',
  glass: 42,
  quickOpen: false,
  readerFont: 'serif',
  lineSpacing: 'normal',
  readerWidth: 'normal',
  guidedIndex: 0
};
const seasonOptions = {
  ordinary: { label: 'Ordinary', ids: [] },
  lent: { label: 'Great Lent', ids: ['the-lenten-prayer-of-saint-ephrem','a-prayer-of-repentance','the-prayer-of-saint-macarius-the-egyptian'] },
  pascha: { label: 'Pascha', ids: ['the-paschal-troparion','the-prayer-of-saint-ioannikios'] },
  nativity: { label: 'Nativity', ids: ['the-christmas-kontakion','a-prayer-for-love-of-god'] },
  nativityFast: { label: 'Nativity Fast', ids: ['a-prayer-for-the-acceptance-of-gods-will','a-prayer-of-repentance'] },
  dormition: { label: 'Dormition Fast', ids: ['to-the-mother-of-god-the-theotokos-and-ever-virgin-mary','a-prayer-of-repentance'] },
  fast: { label: 'Fasting Season', ids: ['a-prayer-of-repentance','a-prayer-against-demonic-influence'] }
};
const glossaryTerms = [
  ['Theotokos', '“God-bearer,” the Orthodox title for the Virgin Mary, confessing that Christ is truly God incarnate.'],
  ['Trisagion', 'The “Thrice-Holy” prayer: Holy God, Holy Mighty, Holy Immortal, have mercy on us.'],
  ['Troparion', 'A short hymn that expresses the meaning of a feast, saint, or liturgical theme.'],
  ['Kontakion', 'A brief hymn or poetic summary of a feast or saint.'],
  ['Dismissal', 'The closing prayer or blessing that ends a service or prayer rule.'],
  ['Prostration', 'A full bow to the ground, used especially in penitential prayer and Great Lent.'],
  ['Akathist', 'A devotional hymn of praise, traditionally prayed standing.'],
  ['Compline', 'A prayer service appointed for the end of the day.'],
  ['Psalter', 'The Book of Psalms used in Orthodox prayer and worship.'],
  ['Rule of Prayer', 'A stable set of prayers prayed regularly, usually with guidance from a priest or spiritual father.']
];

const el = (id) => document.getElementById(id);
function safeJSON(raw, fallback=null) { try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } }
function clamp(n,min,max) { return Math.max(min, Math.min(max, n)); }
function escapeHTML(value) { return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function normalize(value) { return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); }
function dateKey(date = new Date()) { const y = date.getFullYear(); const m = String(date.getMonth()+1).padStart(2,'0'); const d = String(date.getDate()).padStart(2,'0'); return `${y}-${m}-${d}`; }
function readableDateTime(ts) { try { return new Date(ts).toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}); } catch { return ''; } }
function titleCase(value) { return String(value || '').replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()); }

const savedState = safeJSON(localStorage.getItem(STORAGE.state), safeJSON(localStorage.getItem(STORAGE.legacyState), {})) || {};
let prayersData = null;
let rulesData = null;
let byId = new Map();
let currentView = savedState.currentView || 'day';
let selectedDay = savedState.selectedDay || dayNames[new Date().getDay()];
let selectedOffice = savedState.selectedOffice || (new Date().getHours() < 15 ? 'Morning' : 'Evening');
let ruleLength = savedState.ruleLength || 'standard';
let openPrayerId = savedState.openPrayerId || null;
let previousView = savedState.previousView || 'library';
let searchQuery = savedState.searchQuery || '';
let guidedIndex = Number(savedState.guidedIndex || 0);
let favorites = new Set(safeJSON(localStorage.getItem(STORAGE.favorites), safeJSON(localStorage.getItem(STORAGE.legacyFavorites), [])) || []);
let fontScale = clamp(Number(localStorage.getItem(STORAGE.font) || localStorage.getItem(STORAGE.legacyFont) || 1), .86, 1.5);
let communionMode = localStorage.getItem(STORAGE.communion) || localStorage.getItem(STORAGE.legacyCommunion) || 'none';
let focusMode = (localStorage.getItem(STORAGE.focus) || localStorage.getItem(STORAGE.legacyFocus)) === 'true';
let isDark = (localStorage.getItem(STORAGE.theme) || localStorage.getItem(STORAGE.legacyTheme)) === 'dark';
let completions = safeJSON(localStorage.getItem(STORAGE.completions), safeJSON(localStorage.getItem(STORAGE.legacyCompletions), {})) || {};
let personalNames = {...defaultNames, ...(safeJSON(localStorage.getItem(STORAGE.names), safeJSON(localStorage.getItem(STORAGE.legacyNames), {})) || {})};
let prefs = {...defaultPrefs, ...(safeJSON(localStorage.getItem(STORAGE.prefs), safeJSON(localStorage.getItem(STORAGE.legacyPrefs), {})) || {})};
let progressState = safeJSON(localStorage.getItem(STORAGE.progress), safeJSON(localStorage.getItem(STORAGE.legacyProgress), {})) || {};
let progressSaveTimer = null;

const appShell = el('app-shell');
const sidebar = el('sidebar');
const menuBtn = el('menu-btn');
const closeMenuBtn = el('close-menu-btn');
const sidebarBackdrop = el('sidebar-backdrop');
const contentScroll = el('content-scroll');
const contentArea = el('content-area');
const searchInput = el('search-input');
const officeControl = el('office-control');
const ruleLengthSelect = el('rule-length-select');
const todayBtn = el('today-btn');
const guidedBtn = el('guided-btn');
const randomBtn = el('random-btn');
const fontDownBtn = el('font-down-btn');
const fontUpBtn = el('font-up-btn');
const focusBtn = el('focus-btn');
const focusExitBtn = el('focus-exit-btn');
const themeBtn = el('theme-btn');
const progressBar = el('reading-progress');
const toast = el('toast');
const scrollTopBtn = el('scroll-top-btn');

function isPrayer(p) { return p && p.type === 'prayer'; }
function showToast(message) { toast.textContent = message; toast.classList.add('show'); clearTimeout(showToast.t); showToast.t = setTimeout(()=>toast.classList.remove('show'), 1600); }
function saveState() { localStorage.setItem(STORAGE.state, JSON.stringify({currentView, selectedDay, selectedOffice, ruleLength, openPrayerId, previousView, searchQuery, guidedIndex})); }
function saveFavorites() { localStorage.setItem(STORAGE.favorites, JSON.stringify([...favorites])); }
function saveCompletions() { localStorage.setItem(STORAGE.completions, JSON.stringify(completions)); }
function saveNames() { localStorage.setItem(STORAGE.names, JSON.stringify(personalNames)); }
function savePrefs() { localStorage.setItem(STORAGE.prefs, JSON.stringify(prefs)); }
function saveProgress() { localStorage.setItem(STORAGE.progress, JSON.stringify(progressState)); }
function applyFont() { document.documentElement.style.setProperty('--reader-scale', fontScale.toFixed(2)); localStorage.setItem(STORAGE.font, String(fontScale)); }
function applyTheme() { document.documentElement.toggleAttribute('data-theme', isDark); if(isDark) document.documentElement.setAttribute('data-theme','dark'); else document.documentElement.removeAttribute('data-theme'); localStorage.setItem(STORAGE.theme, isDark ? 'dark' : 'light'); themeBtn.textContent = isDark ? '☾' : '☼'; applyGlass(); }
function applyFocus() { document.documentElement.classList.toggle('focus-mode', focusMode); localStorage.setItem(STORAGE.focus, focusMode ? 'true':'false'); }
function applyReaderPrefs() {
  const root = document.documentElement;
  const serifStack = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif';
  const systemStack = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  root.style.setProperty('--font-prayer-active', prefs.readerFont === 'system' ? systemStack : serifStack);
  root.style.setProperty('--reader-line', prefs.lineSpacing === 'compact' ? '1.52' : prefs.lineSpacing === 'spacious' ? '1.92' : '1.72');
  root.style.setProperty('--content-width', prefs.readerWidth === 'narrow' ? '760px' : prefs.readerWidth === 'wide' ? '1120px' : '960px');
}
function applyGlass() {
  const level = clamp(Number(prefs.glass ?? 42), 0, 100);
  const clear = level / 100;
  const root = document.documentElement;
  const cardA = isDark ? (0.78 - clear * 0.36) : (0.94 - clear * 0.36);
  const cardB = isDark ? (0.16 - clear * 0.06) : (0.78 - clear * 0.28);
  const buttonA = isDark ? (0.18 - clear * 0.06) : (0.82 - clear * 0.34);
  const buttonB = isDark ? (0.07 - clear * 0.03) : (0.42 - clear * 0.18);
  const blur = Math.round(6 + clear * 20);
  const buttonBlur = Math.round(8 + clear * 18);
  root.style.setProperty('--card-glass-bg', `linear-gradient(145deg, rgba(${isDark?'33,30,27':'255,255,255'},${cardA.toFixed(2)}), rgba(${isDark?'255,255,255':'255,247,236'},${cardB.toFixed(2)}))`);
  root.style.setProperty('--button-glass-bg', `linear-gradient(135deg, rgba(255,255,255,${buttonA.toFixed(2)}), rgba(255,255,255,${buttonB.toFixed(2)}))`);
  root.style.setProperty('--toolbar-glass-bg', `linear-gradient(135deg, rgba(255,255,255,${(buttonA+0.04).toFixed(2)}), rgba(${isDark?'255,255,255':'255,245,232'},${(buttonB+0.05).toFixed(2)}))`);
  root.style.setProperty('--card-glass-blur', `${blur}px`);
  root.style.setProperty('--button-glass-blur', `${buttonBlur}px`);
  root.style.setProperty('--glass-level', String(level));
  savePrefs();
}
function resetSearch() { searchQuery=''; if(searchInput.value) searchInput.value=''; }
function unique(arr) { return [...new Set((arr || []).filter(Boolean))]; }
function weekIndex(date = new Date()) { const start = new Date(date.getFullYear(),0,1); const day = Math.floor((date - start) / 86400000); return String((Math.floor(day / 7) % 4) + 1); }
function isTodayComplete() { return !!completions[dateKey()]; }
function streakCount() {
  let count = 0; const d = new Date();
  for (let i = 0; i < 730; i++) { const key = d.toISOString().slice(0,10); if (!completions[key]) break; count++; d.setDate(d.getDate() - 1); }
  return count;
}
function longestStreak() {
  const keys = Object.keys(completions).filter(k=>completions[k]).sort();
  let best = 0, run = 0, prev = null;
  keys.forEach(k => {
    const d = new Date(k + 'T00:00:00');
    if(prev){ const diff = (d - prev)/86400000; run = diff === 1 ? run + 1 : 1; } else run = 1;
    best = Math.max(best, run); prev = d;
  });
  return best;
}

async function init() {
  applyFont(); applyReaderPrefs(); applyTheme(); applyFocus();
  ruleLengthSelect.value = ruleLength;
  if (searchInput && searchQuery) searchInput.value = searchQuery;
  try {
    const [p, r] = await Promise.all([
      fetch('data/prayers.json', { cache:'no-cache' }).then(x => { if(!x.ok) throw new Error('Missing prayers.json'); return x.json(); }),
      fetch('data/prayer-rules.json', { cache:'no-cache' }).then(x => { if(!x.ok) throw new Error('Missing prayer-rules.json'); return x.json(); })
    ]);
    prayersData = p; rulesData = r; byId = new Map(p.prayers.filter(isPrayer).map(pr => [pr.id, pr]));
    favorites = new Set([...favorites].filter(id => byId.has(id))); saveFavorites();
    buildDayNav(); updateApp({ animate:false });
  } catch (err) {
    console.error(err);
    contentArea.innerHTML = `<div class="empty-state">The prayer data could not be loaded. Make sure the <code>data/</code> folder was uploaded beside <code>index.html</code>, then refresh.</div>`;
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
  }
}

function buildDayNav() {
  const nav = el('day-nav'); nav.innerHTML = '';
  dayNames.forEach(day => { const b = document.createElement('button'); b.type='button'; b.className='nav-item'; b.textContent=day; b.dataset.day=day; nav.appendChild(b); });
}
function updateActiveNav() {
  document.querySelectorAll('[data-day]').forEach(b=>b.classList.toggle('active', currentView==='day' && selectedDay===b.dataset.day && !openPrayerId));
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active', currentView===b.dataset.view && !openPrayerId));
  document.querySelectorAll('[data-office]').forEach(b=>b.classList.toggle('active', selectedOffice===b.dataset.office));
  const isDay = currentView==='day' && !openPrayerId;
  officeControl.style.display = isDay ? 'inline-flex' : 'none';
  ruleLengthSelect.style.display = isDay ? 'inline-block' : 'none';
  guidedBtn.style.display = isDay ? 'inline-flex' : 'none';
}
function closeMenu() { sidebar.classList.remove('open'); appShell.classList.remove('menu-open'); menuBtn?.setAttribute('aria-expanded','false'); }
function openMenu() { sidebar.classList.add('open'); appShell.classList.add('menu-open'); menuBtn?.setAttribute('aria-expanded','true'); }

function buildRule() {
  const rules = rulesData;
  const day = rules.days[selectedDay];
  const office = rules.officeBase[selectedOffice];
  const wk = weekIndex();
  const cycle = rules.weeklyCycle[wk];
  const psalms = ruleLength === 'short' ? [] : (day?.psalms?.[selectedOffice] || []);
  const cycleIds = cycle?.[selectedOffice.toLowerCase()] || [];
  const communionIds = rules.communionModes[communionMode]?.ids || [];
  const season = seasonOptions[prefs.season] || seasonOptions.ordinary;
  const seasonIds = unique(season.ids || []).filter(id=>byId.has(id));
  let opening = [], body = [], closing = [];
  if (ruleLength === 'short') {
    opening = rules.common.shortOpening;
    body = [...office.short, ...(day.daily || []).slice(0,1), ...seasonIds.slice(0,1)];
    closing = rules.common.closing.slice(-1);
  } else if (ruleLength === 'extended') {
    opening = rules.common.fullOpening;
    body = [...office.main, ...office.standardExtras, ...(day.daily||[]), ...cycleIds, ...seasonIds, ...office.extendedExtras];
    closing = rules.common.closing;
  } else {
    opening = rules.common.fullOpening;
    body = [...office.main, ...office.standardExtras, ...(day.daily||[]).slice(0,1), ...cycleIds.slice(0,1), ...seasonIds.slice(0,2)];
    closing = rules.common.closing;
  }
  return {
    opening: unique(opening).filter(id=>byId.has(id)),
    body: unique(body).filter(id=>byId.has(id)),
    communion: communionMode === 'none' ? [] : unique(communionIds).filter(id=>byId.has(id)),
    closing: unique(closing).filter(id=>byId.has(id)),
    psalms,
    cycleTitle: cycle?.title || '',
    theme: day?.theme || '',
    seasonLabel: season.label,
    seasonKey: prefs.season
  };
}
function buildGuidedSteps() {
  const rule = buildRule();
  const steps = [];
  const addPrayer = (id) => { const p = byId.get(id); if(isPrayer(p)) steps.push({ type:'prayer', id, title:p.title, subtitle:p.category }); };
  rule.opening.forEach(addPrayer);
  if(rule.psalms.length) steps.push({ type:'psalms', title:'Appointed Psalms', psalms: rule.psalms });
  rule.body.forEach(addPrayer);
  if(hasPersonalNames()) steps.push({ type:'names', title:'Personal Prayer List' });
  if(rule.communion.length) {
    steps.push({ type:'label', title: rulesData.communionModes[communionMode].label });
    rule.communion.forEach(addPrayer);
  }
  rule.closing.forEach(addPrayer);
  return steps;
}
function hasPersonalNames() { return Object.values(personalNames).some(arr => Array.isArray(arr) && arr.length); }
function allPersonalNames() { return Object.entries(personalNames).flatMap(([k, arr]) => (arr || []).map(name => ({category:k, name}))); }

function renderPageHeader(title, subtitle='', kicker='') {
  return `<div class="page-header">${kicker ? `<div class="page-kicker">${escapeHTML(kicker)}</div>`:''}<h2 class="page-title">${escapeHTML(title)}</h2>${subtitle ? `<p class="page-subtitle">${escapeHTML(subtitle)}</p>`:''}</div>`;
}
function prayerLabel(p) {
  return p.title.replace(/^A Prayer (Before|After) /,'$1 ').replace(/^The /,'').replace('The Jesus Prayer','Jesus Prayer').replace('The Lenten Prayer of Saint Ephrem','St. Ephrem');
}
function renderQuickPrayers() {
  const ids = (rulesData.quickPrayers || []).filter(id => byId.has(id));
  if (!ids.length) return '';
  return `<section class="quick-section ${prefs.quickOpen ? 'open' : ''}">
    <button class="quick-toggle" type="button" data-toggle-quick><span>Quick Prayers</span><strong>${prefs.quickOpen ? 'Hide' : 'Show'}</strong></button>
    <div class="quick-grid">${ids.map(id => `<button class="quick-chip" type="button" data-open-prayer="${id}">${escapeHTML(prayerLabel(byId.get(id)))}</button>`).join('')}</div>
  </section>`;
}
function renderPsalmSection(psalms) {
  if(!psalms || !psalms.length) return '';
  return `<section class="psalm-section"><h3>Appointed Psalms</h3><div class="psalm-list">${psalms.map(p=>`<span>${escapeHTML(p)}</span>`).join('')}</div><p class="psalm-note">Read the appointed psalm${psalms.length===1?'':'s'} from an Orthodox Psalter or your parish prayer book.</p></section>`;
}
function renderPrayerCard(prayer, opts={}) {
  if(!isPrayer(prayer)) return '';
  const isFav = favorites.has(prayer.id);
  const text = (prayer.text || []).map(p=>`<p>${escapeHTML(p)}</p>`).join('');
  const context = opts.showCategory ? `<div class="card-context">${escapeHTML(prayer.category)}</div>` : '';
  const actions = opts.actions === false ? '' : `<div class="card-actions"><button class="card-action ${isFav?'starred':''}" type="button" data-fav="${prayer.id}" aria-label="${isFav ? 'Remove from favorites' : 'Add to favorites'}">${isFav?'★':'☆'}</button><button class="card-action" type="button" data-copy="${prayer.id}">Copy</button><button class="card-action" type="button" data-share="${prayer.id}">Share</button></div>`;
  return `<article class="prayer-card" data-id="${prayer.id}"><div class="card-header"><div><h3>${escapeHTML(prayer.title)}</h3>${context}</div>${actions}</div><div class="prayer-text">${text}</div></article>`;
}
function renderSectionLabel(title) { return `<div class="rule-section-label">${escapeHTML(title)}</div>`; }
function renderCompletionCard() {
  const complete = isTodayComplete();
  const streak = streakCount();
  return `<section class="completion-card ${complete ? 'completed' : ''}">
    <div><div class="completion-title">${complete ? 'Rule completed today' : 'Today\'s rule'}</div><div class="completion-subtitle">${streak ? `${streak} day prayer streak · Longest ${longestStreak()}` : 'Mark complete when you finish your rule.'}</div></div>
    <div class="settings-row"><button class="tool-btn" type="button" data-start-guided>Pray the Rule</button><button class="tool-btn" type="button" data-complete-rule>${complete ? 'Completed' : 'Mark Complete'}</button></div>
  </section>`;
}
function renderContinueCard() {
  const p = progressState;
  const same = p && p.view === 'day' && p.day === selectedDay && p.office === selectedOffice && p.ruleLength === ruleLength && (p.top || 0) > 320;
  if(!same) return '';
  return `<section class="continue-card"><div><strong>Continue where you left off?</strong><span>${escapeHTML(selectedDay)} ${escapeHTML(selectedOffice)} · ${readableDateTime(p.savedAt)}</span></div><button class="tool-btn" type="button" data-continue-reading>Continue</button></section>`;
}
function renderPrayerOfDay() {
  const ids = allPrayerIds();
  if(!ids.length) return '';
  const todayParts = dateKey().split('-').map(Number); const seed = Math.floor(new Date(todayParts[0], todayParts[1]-1, todayParts[2]).getTime() / 86400000);
  const p = byId.get(ids[seed % ids.length]);
  return `<section class="daily-prompt"><div><div class="daily-prompt-label">Prayer of the Day</div><strong>${escapeHTML(p.title)}</strong><span>${escapeHTML(p.category)}</span></div><button class="tool-btn" type="button" data-open-prayer="${p.id}">Open</button></section>`;
}
function renderPersonalNamesCard() {
  if(!hasPersonalNames()) return '';
  const groups = Object.entries(personalNames).filter(([k, arr]) => arr && arr.length);
  return `<section class="names-card"><h3>Personal Prayer List</h3><p class="psalm-note">Remember before the Lord:</p>${groups.map(([cat, arr]) => `<div class="name-group"><strong>${escapeHTML(titleCase(cat))}</strong><span>${arr.map(escapeHTML).join(', ')}</span></div>`).join('')}</section>`;
}
function renderDay() {
  const rule = buildRule();
  const meta = `<div class="rule-meta"><span class="meta-pill">${escapeHTML(ruleLength[0].toUpperCase()+ruleLength.slice(1))} Rule</span>${rule.cycleTitle?`<span class="meta-pill">${escapeHTML(rule.cycleTitle)}</span>`:''}${rule.seasonKey!=='ordinary'?`<span class="meta-pill">${escapeHTML(rule.seasonLabel)}</span>`:''}${communionMode!=='none'?`<span class="meta-pill">${escapeHTML(rulesData.communionModes[communionMode].label)}</span>`:''}</div>`;
  let html = renderPageHeader(`${selectedDay} ${selectedOffice}`, rule.theme, 'Daily Rule') + meta + renderCompletionCard() + renderContinueCard() + renderPrayerOfDay() + renderQuickPrayers();
  rule.opening.forEach(id => html += renderPrayerCard(byId.get(id)));
  html += renderPsalmSection(rule.psalms);
  rule.body.forEach(id => html += renderPrayerCard(byId.get(id)));
  html += renderPersonalNamesCard();
  if (rule.communion.length) { html += renderSectionLabel(rulesData.communionModes[communionMode].label); rule.communion.forEach(id => html += renderPrayerCard(byId.get(id), {showCategory:true})); }
  rule.closing.forEach(id => html += renderPrayerCard(byId.get(id)));
  return html;
}
function allPrayerIds() { return prayersData.prayers.filter(isPrayer).map(p=>p.id); }
function categoryOrder() { return (prayersData.categories || []).map(c => c.title); }
function groupedPrayers(ids) {
  const groups = new Map();
  ids.map(id=>byId.get(id)).filter(isPrayer).forEach(p => { if(!groups.has(p.category)) groups.set(p.category, []); groups.get(p.category).push(p); });
  const ordered = [];
  categoryOrder().forEach(cat => { if(groups.has(cat)) ordered.push([cat, groups.get(cat)]); });
  [...groups.entries()].forEach(([cat,list]) => { if(!ordered.some(([c])=>c===cat)) ordered.push([cat,list]); });
  return ordered;
}
function renderLibrary(ids=null, title='Prayer Library', subtitle='The full prayer book, organized by section.') {
  const all = ids || allPrayerIds();
  let html = renderPageHeader(title, subtitle, 'Library') + renderQuickPrayers();
  groupedPrayers(all).forEach(([cat, list]) => { html += `<div class="category-heading"><span>${escapeHTML(cat)}</span><span>${list.length}</span></div>`; list.forEach(p => html += renderPrayerCard(p)); });
  return html;
}
function renderSearch() {
  const q = searchQuery.trim();
  let html = renderPageHeader('Search', 'Search by title, occasion, saint, phrase, or category.', 'Library');
  if(!q) return html + renderQuickPrayers() + `<div class="empty-state">Type in the search field above, or open a quick prayer.</div>`;
  const nq=normalize(q);
  const results=prayersData.prayers.filter(isPrayer).filter(p => normalize([p.title,p.category,(p.tags||[]).join(' '),(p.text||[]).join(' ')].join(' ')).includes(nq));
  html += `<div class="category-heading"><span>${results.length} result${results.length===1?'':'s'} for “${escapeHTML(q)}”</span><span></span></div>`;
  if(!results.length) return html + `<div class="empty-state">No matching prayer found.</div>`;
  results.forEach(p=>html += renderPrayerCard(p, {showCategory:true}));
  return html;
}
function renderFavorites() {
  const ids=[...favorites].filter(id=>byId.has(id));
  if(!ids.length) return renderPageHeader('Favorites','Star prayers to keep them here.','Library') + renderQuickPrayers() + `<div class="empty-state">No favorites yet.</div>`;
  return renderLibrary(ids, 'Favorite Folders', 'Your saved prayers, automatically grouped by category.');
}
function renderOccasions() {
  const cats = new Set(['Prayers for Others','Various Occasions','Seasons of the Year','Theotokos, Saints & Angels']);
  return renderLibrary(prayersData.prayers.filter(p=>isPrayer(p) && cats.has(p.category)).map(p=>p.id), 'Occasions', 'Prayers for needs, travel, study, work, family, sickness, departed, seasons, saints, and angels.');
}
function renderCommunion() {
  const cats = new Set(['Before Holy Communion','After Holy Communion']);
  return renderLibrary(prayersData.prayers.filter(p=>isPrayer(p) && cats.has(p.category)).map(p=>p.id), 'Holy Communion', 'Preparation and thanksgiving prayers. Follow your parish practice and spiritual father’s guidance.');
}
function renderHeatmap() {
  const today = new Date();
  let cells = '';
  for(let i=34; i>=0; i--) { const d = new Date(today); d.setDate(today.getDate()-i); const k = dateKey(d); cells += `<span class="heat-cell ${completions[k]?'done':''}" title="${k}"></span>`; }
  return `<div class="heatmap" aria-label="Prayer streak calendar">${cells}</div>`;
}
function renderNameManager() {
  const groups = Object.entries(personalNames);
  return `<div class="settings-card wide-card"><h3>Personal Prayer List</h3><p>Names stay private on this device. Use them while praying intercessions.</p>
    <div class="name-entry"><input id="name-input" type="text" placeholder="Name" autocomplete="off"><select id="name-category"><option value="living">Living</option><option value="sick">Sick</option><option value="departed">Departed</option><option value="traveling">Traveling</option><option value="family">Family</option></select><button class="tool-btn" type="button" data-add-name>Add</button></div>
    <div class="names-list">${groups.map(([cat, arr]) => `<div class="name-group-edit"><strong>${escapeHTML(titleCase(cat))}</strong>${(arr||[]).length ? arr.map((name, i)=>`<button class="name-pill" type="button" data-remove-name="${cat}" data-name-index="${i}">${escapeHTML(name)} ×</button>`).join('') : '<span class="muted-small">No names yet</span>'}</div>`).join('')}</div>
  </div>`;
}
function renderNamesView() { return renderPageHeader('Prayer List', 'Keep a local list of people to remember in prayer.', 'Personal') + renderNameManager() + renderPersonalNamesCard(); }
function renderSettings() {
  const mode = rulesData.communionModes[communionMode]?.label || 'Off';
  const season = seasonOptions[prefs.season]?.label || 'Ordinary';
  return renderPageHeader('Settings', 'Reading controls, rule options, and liquid-glass tuning.', 'App') + `<div class="settings-grid">
    <div class="settings-card"><h3>Text Size</h3><p>Adjust the prayer text for comfortable reading.</p><div class="settings-row"><button class="tool-btn" data-font="down">A−</button><button class="tool-btn" data-font="up">A+</button><button class="tool-btn" data-font="reset">Reset</button></div></div>
    <div class="settings-card"><h3>Reader Style</h3><p>Choose typography and reading width.</p><div class="settings-row"><button class="tool-btn" data-reader-font="serif">Serif</button><button class="tool-btn" data-reader-font="system">System</button><button class="tool-btn" data-line="compact">Compact</button><button class="tool-btn" data-line="normal">Normal</button><button class="tool-btn" data-line="spacious">Spacious</button><button class="tool-btn" data-width="narrow">Narrow</button><button class="tool-btn" data-width="normal">Normal Width</button><button class="tool-btn" data-width="wide">Wide</button></div></div>
    <div class="settings-card"><h3>Liquid Glass</h3><p>Current clarity: ${Math.round(prefs.glass)}%. Higher is clearer and more transparent; lower is more solid and readable.</p><label class="range-row"><span>Solid</span><input type="range" min="0" max="100" value="${Number(prefs.glass)}" data-glass-range><span>Clear</span></label></div>
    <div class="settings-card"><h3>Season Mode</h3><p>Current: ${escapeHTML(season)}. This gently adds seasonal prayers into the daily rule.</p><div class="settings-row">${Object.entries(seasonOptions).map(([key, opt]) => `<button class="tool-btn ${prefs.season===key?'active-setting':''}" data-season="${key}">${escapeHTML(opt.label)}</button>`).join('')}</div></div>
    <div class="settings-card"><h3>Communion Mode</h3><p>Current: ${escapeHTML(mode)}. Add preparation or thanksgiving prayers before the final closing of the daily rule.</p><div class="settings-row"><button class="tool-btn" data-communion="none">Off</button><button class="tool-btn" data-communion="preparation">Before</button><button class="tool-btn" data-communion="thanksgiving">After</button></div></div>
    <div class="settings-card"><h3>Guided Prayer</h3><p>Pray the rule one step at a time with minimal distractions.</p><button class="tool-btn" data-start-guided>Start Guided Mode</button></div>
    <div class="settings-card"><h3>Prayer Streak</h3><p>${streakCount()} day current streak · ${longestStreak()} day longest streak</p>${renderHeatmap()}</div>
    <div class="settings-card"><h3>Offline</h3><p>Once opened from GitHub Pages, this PWA caches the app and data files for offline use.</p></div>
    <div class="settings-card"><h3>Explore</h3><p>Use Random for a prayer prompt or browse the Orthodox glossary.</p><div class="settings-row"><button class="tool-btn" data-random-prayer>Random Prayer</button><button class="tool-btn" data-view="glossary">Glossary</button></div></div>
    ${renderNameManager()}
  </div>`;
}
function renderOpenPrayer(id) {
  const p=byId.get(id); if(!p) return renderLibrary();
  return renderPageHeader(p.title, p.category, 'Prayer') + `<div class="settings-row back-row"><button class="tool-btn" data-back>← Back</button></div>` + renderPrayerCard(p, {showCategory:false});
}
function renderGlossary() {
  return renderPageHeader('Orthodox Glossary', 'Small explanations of common Orthodox prayer-book terms.', 'Reference') + `<div class="glossary-grid">${glossaryTerms.map(([term, def]) => `<article class="settings-card glossary-card"><h3>${escapeHTML(term)}</h3><p>${escapeHTML(def)}</p></article>`).join('')}</div>`;
}
function renderGuided() {
  const steps = buildGuidedSteps();
  if(!steps.length) return renderPageHeader('Guided Prayer', 'No prayer rule is available yet.', 'Daily Rule');
  guidedIndex = clamp(guidedIndex, 0, Math.max(0, steps.length-1));
  const step = steps[guidedIndex];
  let body = '';
  if(step.type === 'prayer') body = renderPrayerCard(byId.get(step.id), {actions:false, showCategory:true});
  if(step.type === 'psalms') body = renderPsalmSection(step.psalms);
  if(step.type === 'names') body = renderPersonalNamesCard();
  if(step.type === 'label') body = `<section class="guided-label-card"><h3>${escapeHTML(step.title)}</h3><p>Continue with the appointed prayers in this section.</p></section>`;
  const pct = Math.round(((guidedIndex + 1) / steps.length) * 100);
  return renderPageHeader('Guided Prayer', `${selectedDay} ${selectedOffice} · Step ${guidedIndex + 1} of ${steps.length}`, 'Pray the Rule') + `<section class="guided-panel"><div class="guided-meter"><span style="width:${pct}%"></span></div><div class="guided-controls"><button class="tool-btn" type="button" data-guided-prev ${guidedIndex===0?'disabled':''}>Previous</button><button class="tool-btn" type="button" data-guided-exit>Exit</button><button class="tool-btn" type="button" data-guided-next>${guidedIndex===steps.length-1?'Finish':'Next'}</button></div></section>` + body;
}

function updateApp(options={}) {
  if (typeof options === 'boolean') options = { animate: options };
  const { animate=true, preserveScroll=false } = options;
  if(!prayersData || !rulesData) return;
  const previousTop = contentScroll.scrollTop;
  saveState(); updateActiveNav(); ruleLengthSelect.value = ruleLength;
  let html='';
  if(openPrayerId) html=renderOpenPrayer(openPrayerId);
  else if(currentView==='day') html=renderDay();
  else if(currentView==='guided') html=renderGuided();
  else if(currentView==='library') html=renderLibrary();
  else if(currentView==='search') html=renderSearch();
  else if(currentView==='favorites') html=renderFavorites();
  else if(currentView==='names') html=renderNamesView();
  else if(currentView==='occasions') html=renderOccasions();
  else if(currentView==='communion') html=renderCommunion();
  else if(currentView==='glossary') html=renderGlossary();
  else if(currentView==='settings') html=renderSettings();
  else { currentView='library'; html=renderLibrary(); }
  contentArea.innerHTML = html;
  contentScroll.scrollTop = preserveScroll ? previousTop : 0;
  updateProgress();
  if(animate && !matchMedia('(prefers-reduced-motion: reduce)').matches && innerWidth > 900) contentArea.animate([{opacity:.2, transform:'translateY(8px)'},{opacity:1, transform:'translateY(0)'}], {duration:180, easing:'ease-out'});
}
function openPrayer(id) { previousView = currentView; openPrayerId = id; updateApp(); closeMenu(); }
function startGuided(index=0) { openPrayerId=null; currentView='guided'; guidedIndex=index; saveState(); updateApp(); closeMenu(); }
function updateProgress() {
  const max = Math.max(1, contentScroll.scrollHeight - contentScroll.clientHeight);
  const pct = clamp(contentScroll.scrollTop / max, 0, 1) * 100;
  progressBar.style.width = pct + '%';
  scrollTopBtn.classList.toggle('show', contentScroll.scrollTop > 560);
  queueProgressSave();
}
function queueProgressSave() {
  clearTimeout(progressSaveTimer);
  progressSaveTimer = setTimeout(() => {
    if(currentView === 'day' && !openPrayerId && contentScroll.scrollTop > 80) {
      progressState = { view:'day', day:selectedDay, office:selectedOffice, ruleLength, top:Math.round(contentScroll.scrollTop), savedAt:Date.now() };
      saveProgress();
    }
  }, 250);
}
function prayerPlainText(id) { const p=byId.get(id); return p ? `${p.title}\n\n${(p.text||[]).join('\n\n')}` : ''; }
function openRandomPrayer() { const ids = allPrayerIds(); if (!ids.length) return; openPrayer(ids[Math.floor(Math.random() * ids.length)]); showToast('Opened a random prayer'); }
function addPersonalName() {
  const input = el('name-input'); const select = el('name-category');
  const name = (input?.value || '').trim(); const cat = select?.value || 'living';
  if(!name) { showToast('Enter a name first'); return; }
  personalNames[cat] = unique([...(personalNames[cat] || []), name]);
  input.value = ''; saveNames(); showToast('Name added'); updateApp({animate:false, preserveScroll:true});
}
function removePersonalName(cat, index) { if(!personalNames[cat]) return; personalNames[cat].splice(Number(index), 1); saveNames(); updateApp({animate:false, preserveScroll:true}); }
function markComplete() { completions[dateKey()] = true; saveCompletions(); showToast('Rule marked complete'); updateApp({animate:false, preserveScroll:true}); }

menuBtn.addEventListener('click', openMenu);
closeMenuBtn.addEventListener('click', closeMenu);
sidebarBackdrop.addEventListener('click', closeMenu);
themeBtn.addEventListener('click', () => { isDark=!isDark; applyTheme(); });
contentScroll.addEventListener('scroll', updateProgress, {passive:true});
scrollTopBtn.addEventListener('click', () => contentScroll.scrollTo({top:0, behavior:'smooth'}));
fontDownBtn.addEventListener('click', () => { fontScale=clamp(fontScale-.06,.86,1.5); applyFont(); });
fontUpBtn.addEventListener('click', () => { fontScale=clamp(fontScale+.06,.86,1.5); applyFont(); });
focusBtn.addEventListener('click', () => { focusMode=!focusMode; applyFocus(); showToast(focusMode?'Focus mode on':'Focus mode off'); });
focusExitBtn.addEventListener('click', () => { focusMode=false; applyFocus(); });
todayBtn.addEventListener('click', () => { selectedDay=dayNames[new Date().getDay()]; selectedOffice=(new Date().getHours()<15?'Morning':'Evening'); currentView='day'; openPrayerId=null; resetSearch(); updateApp(); showToast('Opened today’s rule'); });
guidedBtn?.addEventListener('click', () => startGuided(0));
randomBtn?.addEventListener('click', openRandomPrayer);
ruleLengthSelect.addEventListener('change', () => { ruleLength=ruleLengthSelect.value; openPrayerId=null; updateApp(); });
searchInput.addEventListener('input', () => { searchQuery=searchInput.value; openPrayerId=null; currentView='search'; updateApp({ animate:false, preserveScroll:false }); });

document.addEventListener('click', async (e) => {
  const day=e.target.closest('[data-day]');
  if(day){ selectedDay=day.dataset.day; currentView='day'; openPrayerId=null; resetSearch(); updateApp(); closeMenu(); return; }
  const office=e.target.closest('[data-office]');
  if(office){ selectedOffice=office.dataset.office; openPrayerId=null; updateApp(); return; }
  const view=e.target.closest('[data-view]');
  if(view){ currentView=view.dataset.view; openPrayerId=null; resetSearch(); updateApp(); closeMenu(); if(currentView==='search') setTimeout(()=>searchInput.focus(),160); return; }
  const open=e.target.closest('[data-open-prayer]');
  if(open){ openPrayer(open.dataset.openPrayer); return; }
  if(e.target.closest('[data-back]')){ openPrayerId=null; currentView=previousView || 'library'; updateApp({ preserveScroll:false }); if(currentView==='search') setTimeout(()=>searchInput.focus(),60); return; }
  const fav=e.target.closest('[data-fav]');
  if(fav){ const id=fav.dataset.fav; favorites.has(id) ? favorites.delete(id) : favorites.add(id); saveFavorites(); showToast(favorites.has(id)?'Added to favorites':'Removed from favorites'); updateApp({ animate:false, preserveScroll:true }); return; }
  const copy=e.target.closest('[data-copy]');
  if(copy){ try{ await navigator.clipboard.writeText(prayerPlainText(copy.dataset.copy)); showToast('Prayer copied'); } catch { showToast('Copy unavailable'); } return; }
  const share=e.target.closest('[data-share]');
  if(share){ const id=share.dataset.share; const p=byId.get(id); const text=prayerPlainText(id); if(navigator.share){ try{ await navigator.share({title:p?.title || 'Prayer', text}); } catch{} } else { try{ await navigator.clipboard.writeText(text); showToast('Prayer copied'); } catch { showToast('Share unavailable'); } } return; }
  const font=e.target.closest('[data-font]');
  if(font){ if(font.dataset.font==='up') fontScale=clamp(fontScale+.06,.86,1.5); if(font.dataset.font==='down') fontScale=clamp(fontScale-.06,.86,1.5); if(font.dataset.font==='reset') fontScale=1; applyFont(); return; }
  const cm=e.target.closest('[data-communion]'); if(cm){ communionMode=cm.dataset.communion; localStorage.setItem(STORAGE.communion, communionMode); updateApp(); return; }
  const season=e.target.closest('[data-season]'); if(season){ prefs.season=season.dataset.season; savePrefs(); updateApp(); return; }
  const rfont=e.target.closest('[data-reader-font]'); if(rfont){ prefs.readerFont=rfont.dataset.readerFont; savePrefs(); applyReaderPrefs(); updateApp({animate:false, preserveScroll:true}); return; }
  const line=e.target.closest('[data-line]'); if(line){ prefs.lineSpacing=line.dataset.line; savePrefs(); applyReaderPrefs(); updateApp({animate:false, preserveScroll:true}); return; }
  const width=e.target.closest('[data-width]'); if(width){ prefs.readerWidth=width.dataset.width; savePrefs(); applyReaderPrefs(); updateApp({animate:false, preserveScroll:true}); return; }
  if(e.target.closest('[data-complete-rule]')){ markComplete(); return; }
  if(e.target.closest('[data-random-prayer]')){ openRandomPrayer(); return; }
  if(e.target.closest('[data-start-guided]')){ startGuided(0); return; }
  if(e.target.closest('[data-toggle-quick]')){ prefs.quickOpen=!prefs.quickOpen; savePrefs(); updateApp({animate:false, preserveScroll:true}); return; }
  if(e.target.closest('[data-continue-reading]')){ setTimeout(()=>contentScroll.scrollTo({top: progressState.top || 0, behavior:'smooth'}), 50); return; }
  if(e.target.closest('[data-add-name]')){ addPersonalName(); return; }
  const rm=e.target.closest('[data-remove-name]'); if(rm){ removePersonalName(rm.dataset.removeName, rm.dataset.nameIndex); return; }
  if(e.target.closest('[data-guided-prev]')){ guidedIndex=clamp(guidedIndex-1,0,999); updateApp({animate:false}); return; }
  if(e.target.closest('[data-guided-next]')){ const len=buildGuidedSteps().length; if(guidedIndex >= len-1){ markComplete(); currentView='day'; guidedIndex=0; updateApp(); } else { guidedIndex++; updateApp({animate:false}); } return; }
  if(e.target.closest('[data-guided-exit]')){ currentView='day'; updateApp(); return; }
});
contentArea.addEventListener('input', (e) => { const range=e.target.closest('[data-glass-range]'); if(range){ prefs.glass=Number(range.value); applyGlass(); } });
contentArea.addEventListener('keydown', (e) => { if(e.key==='Enter' && e.target && e.target.id === 'name-input'){ e.preventDefault(); addPersonalName(); } });
document.addEventListener('keydown', (e) => { if(e.key==='Escape'){ closeMenu(); if(focusMode){ focusMode=false; applyFocus(); } if(currentView==='guided'){ currentView='day'; updateApp(); } } if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k'){ e.preventDefault(); currentView='search'; openPrayerId=null; updateApp({animate:false}); setTimeout(()=>searchInput.focus(),50); } });
window.addEventListener('resize', () => { if(innerWidth>900) closeMenu(); updateProgress(); }, {passive:true});
init();
