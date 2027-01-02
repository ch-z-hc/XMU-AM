'use strict';
const $ = (id) => document.getElementById(id);
const state = { term: '', course: '', kind: '', q: '' };
let catalog;
const downloadIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';
const collator = new Intl.Collator('zh-CN', { numeric: true });
const sizeText = (size) => size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function external(link, href) { link.href = href; link.target = '_blank'; link.rel = 'noopener'; return link; }
function readState() {
  const params = new URLSearchParams(location.search);
  for (const key of Object.keys(state)) state[key] = params.get(key) || '';
  if (!catalog.terms.includes(state.term)) state.term = '';
  if (!['', '试卷', '教材', '笔记'].includes(state.kind)) state.kind = '';
  if (!catalog.files.some(f => f.course === state.course && (!state.term || f.term === state.term))) state.course = '';
}
function saveState(push = false) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state)) if (value) params.set(key, value);
  const url = location.pathname + (params.size ? `?${params}` : '') + location.hash;
  if (url === location.pathname + location.search + location.hash) return;
  if (push) history.pushState(null, '', url);
  else history.replaceState(null, '', url);
}
function renderNav() {
  $('terms').replaceChildren();
  for (const term of ['', ...catalog.terms]) {
    const btn = node('button', 'term');
    btn.append(node('span', '', term || '全部学期'));
    btn.append(node('small', '', String(catalog.files.filter(f => !term || f.term === term).length)));
    btn.value = term;
    btn.addEventListener('click', () => {
      state.term = term;
      state.course = '';
      update();
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      if ($('main').getBoundingClientRect().top < 0) $('main').scrollIntoView({ behavior });
    });
    $('terms').append(btn);
  }
  $('kinds').replaceChildren();
  for (const kind of ['', '试卷', '教材', '笔记']) {
    const btn = node('button', 'kind', kind || '全部');
    btn.value = kind;
    btn.addEventListener('click', () => { state.kind = kind; update(); });
    $('kinds').append(btn);
  }
  syncNav();
}
function syncNav() {
  for (const button of $('terms').children) button.setAttribute('aria-current', String(button.value === state.term));
  for (const button of $('kinds').children) button.setAttribute('aria-pressed', String(button.value === state.kind));
  const select = $('course');
  if (select.dataset.term !== state.term) {
    const courses = new Set(catalog.files.filter(f => !state.term || f.term === state.term).map(f => f.course));
    select.replaceChildren(new Option('全部课程', ''), ...[...courses].sort(collator.compare).map(c => new Option(c, c)));
    select.dataset.term = state.term;
  }
  select.value = state.course;
}
function openPreview(file) {
  $('preview-title').textContent = file.filename;
  $('preview-open').href = file.preview;
  $('preview-download').href = file.download;
  $('preview-download').download = file.filename;
  $('pdf').src = `${file.preview}#view=FitH`;
  $('preview').showModal();
}
function fileRow(file) {
  const row = node('div', file.kind === '试卷' ? 'file exam-file' : 'file');
  const info = node('div', 'file-info');
  let title;
  if (file.preview) {
    title = node('button', 'file-title', file.name);
    title.setAttribute('aria-haspopup', 'dialog');
    title.addEventListener('click', () => openPreview(file));
  } else {
    title = external(node('a', 'file-title', file.name), file.source);
  }
  const meta = node('div', 'file-meta');
  if (file.kind !== file.category) meta.append(node('span', 'file-category', file.category));
  meta.append(node('span', '', file.format), node('span', '', sizeText(file.size)));
  info.append(title, meta);
  const actions = node('div', 'file-actions');
  if (file.preview) {
    const btn = node('button', 'preview-button', '预览');
    btn.setAttribute('aria-label', `预览 ${file.filename}`);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.addEventListener('click', () => openPreview(file));
    actions.append(btn);
  } else {
    const view = external(node('a', 'preview-button', '查看'), file.source);
    view.setAttribute('aria-label', `在 GitHub 查看 ${file.filename}`);
    actions.append(view);
  }
  const download = node('a', 'download');
  download.href = file.download;
  download.download = file.filename;
  if (!file.preview) { download.target = '_blank'; download.rel = 'noopener'; }
  download.setAttribute('aria-label', `下载 ${file.filename}`);
  download.title = '下载';
  download.innerHTML = downloadIcon;
  actions.append(download);
  row.append(info, actions);
  return { row, category: meta.querySelector('.file-category') };
}
function appendFiles(list, files, groupLabel = '') {
  for (const file of files) {
    // A search can change which exam periods still need their own headings.
    const { row, category } = file.view ??= fileRow(file);
    if (category) category.hidden = file.category === groupLabel;
    list.append(row);
  }
}
function compareFiles(a, b) {
  if (a.kind === '试卷' && b.kind === '试卷') {
    const year = file => Number(file.name.match(/^\d{4}/)?.[0] || 0);
    const difference = year(b) - year(a);
    if (difference) return difference;
    // Archive letters are sequential identifiers, not dates.
    const aSeries = a.name.match(/^(.*(?:期中|期末)) ([A-Z])$/);
    const bSeries = b.name.match(/^(.*(?:期中|期末)) ([A-Z])$/);
    if (aSeries && bSeries && aSeries[1] === bSeries[1]) {
      return collator.compare(aSeries[2], bSeries[2]);
    }
  }
  return collator.compare(b.name, a.name);
}
function normalize(text) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}
function renderResults() {
  const tokens = state.q.trim().split(/\s+/).filter(Boolean).map(normalize);
  const files = catalog.files.filter(file =>
    (!state.term || file.term === state.term) &&
    (!state.course || file.course === state.course) &&
    (!state.kind || file.kind === state.kind) &&
    tokens.every(token => file.searchText.includes(token))
  );
  $('result-count').textContent = `${state.term || '全部学期'} · ${files.length} 份资料`;
  $('reset').hidden = !Object.values(state).some(Boolean);
  $('result-summary').hidden = $('reset').hidden;
  const groups = new Map();
  for (const file of files) {
    const key = `${file.term}/${file.course}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(file);
  }
  const fragment = document.createDocumentFragment();
  for (const group of groups.values()) {
    const section = node('section', 'course-group');
    const heading = node('div', 'group-heading');
    heading.append(node('h2', '', group[0].course), node('span', '', `${group[0].term} / ${group.length} 份`));
    const columns = node('div', 'course-columns');
    columns.classList.toggle('single-category', Boolean(state.kind));
    for (const kind of state.kind ? [state.kind] : ['试卷', '教材', '笔记']) {
      const items = group.filter(file => file.kind === kind).sort(compareFiles);
      if (!items.length) continue;
      const column = node('section', 'material-column');
      column.append(node('h3', 'column-heading', kind));
      const list = node('div', 'file-list');
      const periods = kind === '试卷' ? ['期中', '期末', '期次待核'].map(period => ({
        period,
        files: items.filter(file => (['期中', '期末'].includes(file.category) ? file.category : '期次待核') === period),
      })).filter(group => group.files.length) : [];
      if (periods.length > 1) {
        for (const group of periods) {
          const examGroup = node('section', 'exam-group');
          examGroup.append(node('h4', 'exam-heading', group.period));
          appendFiles(examGroup, group.files, group.period);
          list.append(examGroup);
        }
      } else {
        appendFiles(list, items);
      }
      column.append(list); columns.append(column);
    }
    section.append(heading, columns); fragment.append(section);
  }
  if (!files.length) {
    const empty = node('div', 'empty');
    empty.append(node('h2', '', '没有找到相关资料'), node('p', '', '试试其他关键词，或清除筛选条件。'));
    fragment.append(empty);
  }
  $('results').replaceChildren(fragment);
  $('results').setAttribute('aria-busy', 'false');
}
function update() {
  syncNav();
  renderResults();
  saveState(true);
}
$('search-form').addEventListener('submit', e => e.preventDefault());
$('query').addEventListener('input', e => {
  if (!catalog || e.isComposing) return;
  state.q = e.target.value;
  renderResults();
  saveState();
});
$('query').addEventListener('compositionend', () => {
  if (catalog && state.q !== $('query').value) $('query').dispatchEvent(new Event('input'));
});
$('course').addEventListener('change', e => { state.course = e.target.value; update(); });
$('reset').addEventListener('click', () => {
  for (const key of Object.keys(state)) state[key] = '';
  $('query').value = '';
  update();
  $('query').focus();
});
$('preview-close').addEventListener('click', () => $('preview').close());
$('preview').addEventListener('close', () => $('pdf').removeAttribute('src'));
$('preview').addEventListener('click', e => { if (e.target === $('preview')) { const r = $('preview').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('preview').close(); } });
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('preview').open) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  e.preventDefault();
  $('query').focus();
});
window.addEventListener('popstate', () => { if (!catalog) return; readState(); $('query').value = state.q; syncNav(); renderResults(); });
async function load() {
  $('result-summary').hidden = false;
  $('result-count').textContent = '正在加载资料…';
  $('results').setAttribute('aria-busy', 'true');
  $('results').replaceChildren();
  try {
    const response = await fetch('catalog.json');
    if (!response.ok) throw new Error('Catalog request failed');
    catalog = await response.json();
    if (!Array.isArray(catalog.files) || !Array.isArray(catalog.terms)) throw new Error('Invalid catalog');
    for (const file of catalog.files) {
      file.searchText = [file.filename, file.name, file.course, file.term, file.category, file.kind, file.format]
        .map(normalize).join(' ');
    }
    readState();
    if ($('query').value) state.q = $('query').value;
    $('query').value = state.q;
    $('summary').textContent = `${new Set(catalog.files.map(f => `${f.term}/${f.course}`)).size} 门课程 · ${catalog.files.length} 份资料`;
    renderNav();
    renderResults();
    saveState();
  } catch {
    catalog = null;
    $('result-summary').hidden = true;
    $('results').setAttribute('aria-busy', 'false');
    const empty = node('div', 'empty');
    empty.setAttribute('role', 'alert');
    const retry = node('button', 'preview-button', '重新加载');
    retry.addEventListener('click', load);
    empty.append(node('h2', '', '暂时无法加载资料目录'), retry);
    empty.append(external(node('a', 'preview-button', '打开 GitHub ↗'), 'https://github.com/ch-z-hc/XMU-AM'));
    $('results').replaceChildren(empty);
  }
}
load();
