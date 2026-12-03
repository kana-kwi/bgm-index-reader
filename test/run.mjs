import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';

const code = readFileSync(
  process.env.BGM_IDX_SCRIPT
    ? new URL(process.env.BGM_IDX_SCRIPT, import.meta.url)
    : new URL('../bgm-index-reader.user.js', import.meta.url),
  'utf8'
);
const fixture = readFileSync(new URL('./fixture.html', import.meta.url), 'utf8');
const characterFixture = readFileSync(new URL('./character.html', import.meta.url), 'utf8');
const KEY = 'bgm-index-reader:v1';

function createDomFrom(html, url = 'https://bgm.tv/index/103991', seed = null, fetchImpl = null, username = 'kanakwi', disabled = false, extra = null, mobile = false) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => {
    if (!/Not implemented: navigation/.test(err.message)) console.error(err);
  });
  const dom = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole
  });
  const { window } = dom;
  window.matchMedia = () => ({
    matches: mobile,
    addEventListener() {},
    removeEventListener() {}
  });
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.fetch = fetchImpl || undefined;
  window.CHOBITS_USERNAME = username;
  if (seed) window.localStorage.setItem(KEY, JSON.stringify(seed));
  if (extra) Object.keys(extra).forEach((k) => window.localStorage.setItem(k, extra[k]));
  if (disabled) window.localStorage.setItem('bgm-index-reader:disabled:v1', JSON.stringify({ ts: Date.now() }));
  const script = window.document.createElement('script');
  script.textContent = code;
  window.document.body.appendChild(script);
  if (window.document.readyState === 'loading') {
    window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  }
  return dom;
}

function createDom(url, seed, fetchImpl, username) {
  return createDomFrom(fixture, url, seed, fetchImpl, username);
}

function visibleItems(doc) {
  return [...doc.querySelectorAll('#browserItemList > li.item')].filter((li) => !li.hidden);
}

function change(window, el, value) {
  el.value = value;
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}

function openSort(doc) {
  doc.getElementById('bgm-idx-sort-btn').click();
  assert.equal(doc.getElementById('bgm-idx-sort-menu').hidden, false, 'sort menu opens');
}
function clickSort(doc, key) {
  const btn = doc.querySelector(`#bgm-idx-sort-menu button[data-sort-key="${key}"]`);
  assert.ok(btn, 'sort item exists: ' + key);
  btn.click();
}
function closeSort(doc) {
  doc.body.click();
}

const dom = createDom();
const { window } = dom;
const doc = window.document;

assert.ok(window.__BGM_IDX_READER__, 'component boots');
assert.ok(doc.getElementById('bgm-idx-toolbar'), 'toolbar exists');
assert.ok(doc.documentElement.classList.contains('bgm-idx-ready'), 'root tokens applied');
assert.ok(doc.getElementById('browserItemList').classList.contains('bgm-idx-on'), 'list enhanced');
assert.ok(!doc.getElementById('browserItemList').classList.contains('bgm-idx-other'), 'own directory');
assert.equal(doc.getElementById('browserTypeSelector').style.display, 'none', 'native selector hidden');
assert.equal(doc.querySelectorAll('#browserItemList > li.item').length, 7, 'item count preserved');

const first = doc.getElementById('item_1');
assert.equal(first.dataset.bgmDate, '2026-10-05', 'date parsed');
assert.equal(first.querySelector('.bgm-idx-date').textContent, '2026年10月5日', 'date split with year');
assert.ok(first.querySelector('.bgm-idx-staff').textContent.includes('橋本裕之'), 'staff split');
assert.equal(first.dataset.bgmScore, '6.2', 'score parsed');
assert.equal(first.dataset.bgmCount, '167', 'score count parsed');
assert.equal(first.dataset.bgmState, 'doing', 'collect state parsed');
const uncollected = doc.getElementById('item_6');
assert.equal(uncollected.dataset.bgmState, 'none', 'uncollected state ignores button block');
assert.ok(uncollected.querySelector('.bgm-idx-state').classList.contains('is-empty'), 'uncollected state badge empty');
assert.equal(first.dataset.bgmRank, '6183', 'rank parsed');
assert.equal(first.dataset.bgmTitle, '魔法少女育成計画 restart', 'title parsed');
assert.ok(first.dataset.bgmAlias.includes('别名'), 'alias parsed');
assert.ok(first.querySelector('.bgm-idx-alias'), 'alias moved');
assert.ok(first.querySelector('h3 small').classList.contains('bgm-idx-original-alias'), 'original alias hidden');
assert.ok(first.dataset.bgmInfo.includes('2026年10月5日'), 'p.info original text kept in dataset');
assert.equal(first.querySelector('.bgm-idx-score-value').textContent, '6.2', 'animated score rendered');
assert.ok(first.querySelector('.bgm-idx-score-mymark'), 'personal rating marker exists');
assert.equal(first.querySelector('.bgm-idx-watch-count').textContent, '167 人', 'watch count bottom right');
assert.equal(first.querySelector('.bgm-idx-watch-count').hidden, false, 'watch count visible');
assert.equal(first.querySelector('.bgm-idx-score-count'), null, 'count removed from score row');
assert.ok(/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/.test(code), 'two-column grid');
assert.ok(code.includes('.bgm-idx-score-mymark'), 'personal rating marker style');
assert.ok(code.includes('data-bgm-grid-info="always"'), 'cover info always style');
assert.ok(/@media\s*\(max-width:\s*480px\)/.test(code), 'mobile cover sizes');
assert.ok(/div\.inner\s*>\s*p\.info/.test(code), 'grid keeps info node');

const staffBtn = doc.getElementById('bgm-idx-staff');
staffBtn.click();
assert.ok(doc.getElementById('browserItemList').classList.contains('bgm-idx-show-staff'), 'staff toggle on');
assert.ok(doc.querySelector('.bgm-idx-alias'), 'alias available on staff toggle');
staffBtn.click();
assert.ok(!doc.getElementById('browserItemList').classList.contains('bgm-idx-show-staff'), 'staff toggle off');

doc.querySelector('#bgm-idx-view button[data-view="timeline"]').click();
assert.equal(doc.querySelectorAll('#browserItemList > li.bgm-idx-group').length, 6, 'timeline groups');
assert.ok(doc.getElementById('bgm-idx-stats').textContent.includes('共 7 部'), 'stats total');
assert.ok(!/平均|最高|评分 \d+\//.test(doc.getElementById('bgm-idx-stats').textContent), 'stats extras removed');

const row1 = doc.getElementById('bgm-idx-focus').closest('.bgm-idx-row');
const row2 = doc.getElementById('bgm-idx-density').closest('.bgm-idx-row-sub');
assert.ok(row1, 'toolbar first row');
assert.ok(row2, 'density in second row');
assert.ok(!staffBtn.closest('.bgm-idx-row-sub'), 'staff outside filter row');
assert.equal(staffBtn.nextElementSibling && staffBtn.nextElementSibling.id, 'bgm-idx-focus', 'staff before focus');
assert.ok(!doc.getElementById('bgm-idx-focus').closest('.bgm-idx-row-sub'), 'focus outside filter row');

doc.querySelector('#bgm-idx-view button[data-view="list"]').click();
assert.equal(doc.getElementById('browserItemList').getAttribute('data-bgm-view'), 'list', 'list view');
assert.equal(doc.querySelectorAll('#browserItemList > li.bgm-idx-group').length, 0, 'groups removed in list view');

openSort(doc);
clickSort(doc, 'score');
assert.equal(visibleItems(doc)[0].dataset.bgmScore, '8.6', 'score sort descending');
clickSort(doc, 'score');
assert.equal(visibleItems(doc)[0].dataset.bgmScore, '6.2', 'score sort ascending');
closeSort(doc);

openSort(doc);
assert.equal(doc.querySelector('#bgm-idx-sort-menu button[data-sort-key="count"]'), null, 'count sort removed');
closeSort(doc);

openSort(doc);
clickSort(doc, 'default');
assert.equal(visibleItems(doc)[0].id, 'item_1', 'original order restored');
closeSort(doc);

const stateSelect = doc.getElementById('bgm-idx-state');
change(window, stateSelect, 'doing');
assert.equal(visibleItems(doc).length, 4, 'state filter');
assert.ok(doc.querySelector('#bgm-idx-chips .bgm-idx-chip'), 'filter chip rendered');

change(window, stateSelect, 'none');
assert.equal(visibleItems(doc).length, 1, 'uncollected state filter');
assert.equal(visibleItems(doc)[0].id, 'item_6', 'uncollected state filter item');

const mixedTypeFixture = fixture.replace('subject_type_2', 'subject_type_1');
const domSep = createDomFrom(mixedTypeFixture, 'https://bgm.tv/index/103991');
await new Promise((resolve) => setTimeout(resolve, 300));
const sepDoc = domSep.window.document;
sepDoc.querySelector('#bgm-idx-view button[data-view="list"]').click();
const seps = sepDoc.querySelectorAll('#browserItemList > li.bgm-idx-type-sep');
assert.ok(seps.length >= 2, 'type separators rendered');
assert.ok([...seps].some((el) => el.textContent.includes('书籍')), 'book type separator');
assert.ok([...seps].some((el) => el.textContent.includes('动画')), 'anime type separator');
domSep.window.__BGM_IDX_READER_DESTROY__();

change(window, stateSelect, 'all');
const scoreSelect = doc.getElementById('bgm-idx-score');
change(window, scoreSelect, '8');
assert.equal(visibleItems(doc).length, 2, 'score filter');

doc.querySelector('.bgm-idx-chip-x[data-filter="score"]').click();
assert.equal(scoreSelect.value, 'all', 'chip removes filter');
assert.equal(visibleItems(doc).length, 7, 'filter reset');

const search = doc.getElementById('bgm-idx-q');
search.value = '薬屋';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal(visibleItems(doc).length, 1, 'search filter');
search.value = '别名';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal(visibleItems(doc).length, 1, 'search matches alias');
search.value = '龍輪';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal(visibleItems(doc).length, 1, 'search matches staff');
search.value = '龙轮';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal(visibleItems(doc).length, 1, 'search trad to simp');
search.value = '魔法 别名';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal(visibleItems(doc).length, 1, 'search supports multiple tokens');
search.blur();
doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
assert.equal(visibleItems(doc).length, 7, 'escape clears search');
doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: '~', bubbles: true }));
assert.ok(doc.documentElement.classList.contains('bgm-idx-focus'), 'tilde toggles focus');
doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
assert.ok(!doc.documentElement.classList.contains('bgm-idx-focus'), 'escape exits focus');

doc.querySelector('#bgm-idx-view button[data-view="grid"]').click();
assert.equal(doc.getElementById('browserItemList').getAttribute('data-bgm-view'), 'grid', 'cover wall view');
assert.equal(doc.querySelectorAll('#browserItemList > li.bgm-idx-group').length, 0, 'no groups in cover wall');
assert.equal(doc.getElementById('browserItemList').dataset.bgmCoverSize, 'medium', 'cover size default');
assert.equal(doc.getElementById('bgm-idx-staff').hidden, true, 'staff hidden in cover wall');
assert.equal(doc.getElementById('bgm-idx-density-wrap').hidden, true, 'density hidden in cover wall');
assert.equal(doc.getElementById('bgm-idx-cover-size-wrap').hidden, false, 'cover size visible');
assert.equal(doc.getElementById('bgm-idx-grid-info-wrap').hidden, false, 'cover info visible');
assert.equal(doc.getElementById('browserItemList').dataset.bgmGridInfo, 'hover', 'cover info default hover');
const gridInfo = doc.getElementById('bgm-idx-grid-info');
change(window, gridInfo, 'always');
assert.equal(doc.getElementById('browserItemList').dataset.bgmGridInfo, 'always', 'cover info always');
const subOrder = [...doc.querySelectorAll('.bgm-idx-row-sub > *')].map((el) => el.id).filter(Boolean);
assert.ok(subOrder.indexOf('bgm-idx-cover-size-wrap') < subOrder.indexOf('bgm-idx-subject-sort'), 'cover size before subject sort');
const coverSize = doc.getElementById('bgm-idx-cover-size');
change(window, coverSize, 'small');
assert.equal(doc.getElementById('browserItemList').dataset.bgmCoverSize, 'small', 'cover size small');
change(window, coverSize, 'large');
assert.equal(doc.getElementById('browserItemList').dataset.bgmCoverSize, 'large', 'cover size large');
change(window, coverSize, 'medium');

doc.querySelector('#bgm-idx-view button[data-view="list"]').click();
assert.equal(doc.getElementById('bgm-idx-staff').hidden, false, 'staff visible outside cover wall');
assert.equal(doc.getElementById('bgm-idx-density-wrap').hidden, false, 'density visible outside cover wall');
assert.equal(doc.getElementById('bgm-idx-cover-size-wrap').hidden, true, 'cover size hidden outside cover wall');
assert.equal(doc.getElementById('bgm-idx-grid-info-wrap').hidden, true, 'cover info hidden outside cover wall');

const densitySelect = doc.getElementById('bgm-idx-density');
change(window, densitySelect, 'relaxed');
assert.equal(doc.getElementById('browserItemList').dataset.bgmDensity, 'relaxed', 'density switch');
change(window, densitySelect, 'compact');

doc.querySelector('#bgm-idx-view button[data-view="timeline"]').click();
openSort(doc);
assert.equal(doc.querySelector('#bgm-idx-sort-menu button[data-sort-key="date"]').hidden, false, 'date sort visible');
assert.equal(doc.querySelector('#bgm-idx-sort-menu button[data-sort-key="score"]').hidden, true, 'score hidden in timeline');
assert.equal(doc.querySelector('#bgm-idx-sort-menu button[data-sort-key="count"]'), null, 'count sort removed in timeline');
clickSort(doc, 'date');
assert.ok(doc.getElementById('bgm-idx-sort-btn').textContent.includes('↓'), 'timeline date toggles descending');
clickSort(doc, 'date');
assert.ok(doc.getElementById('bgm-idx-sort-btn').textContent.includes('↑'), 'timeline date toggles ascending');
closeSort(doc);

const dom2 = createDom('https://bgm.tv/index/103991?bgm-view=list&bgm-density=relaxed&bgm-cover-size=small&bgm-grid-info=always&bgm-sort=score-asc&bgm-state=doing&bgm-score=7');
const doc2 = dom2.window.document;
assert.equal(doc2.getElementById('browserItemList').getAttribute('data-bgm-view'), 'list', 'url view restored');
assert.equal(doc2.getElementById('browserItemList').dataset.bgmDensity, 'relaxed', 'url density restored');
assert.equal(doc2.getElementById('browserItemList').dataset.bgmCoverSize, 'small', 'url cover size restored');
assert.equal(doc2.getElementById('browserItemList').dataset.bgmGridInfo, 'always', 'url cover info restored');
assert.equal(doc2.getElementById('bgm-idx-sort-btn').textContent, '原顺序', 'url sort ignored');
assert.equal(doc2.getElementById('bgm-idx-state').value, 'all', 'url state filter ignored');
assert.equal(doc2.getElementById('bgm-idx-score').value, 'all', 'url score filter ignored');
assert.equal(doc2.getElementById('bgm-idx-size').value, '20', 'default page size');
assert.equal(visibleItems(doc2).length, 7, 'url filters ignored');

const dom3 = createDom('https://bgm.tv/index/103991', { view: 'list', density: 'relaxed', coverSize: 'large', gridInfo: 'always', pageSize: 100, sort: 'score-asc', score: '7', state: 'wish' });
const doc3 = dom3.window.document;
assert.equal(doc3.getElementById('browserItemList').getAttribute('data-bgm-view'), 'list', 'localStorage view restored');
assert.equal(doc3.getElementById('browserItemList').dataset.bgmDensity, 'relaxed', 'localStorage density restored');
assert.equal(doc3.getElementById('browserItemList').dataset.bgmCoverSize, 'large', 'localStorage cover size restored');
assert.equal(doc3.getElementById('browserItemList').dataset.bgmGridInfo, 'always', 'localStorage cover info restored');
assert.equal(doc3.getElementById('bgm-idx-size').value, '20', 'localStorage page size ignored');
assert.equal(doc3.getElementById('bgm-idx-sort-btn').textContent, '原顺序', 'localStorage sort ignored');
assert.equal(doc3.getElementById('bgm-idx-score').value, 'all', 'localStorage score filter ignored');
assert.equal(doc3.getElementById('bgm-idx-state').value, 'all', 'localStorage state filter ignored');

const apiFetch = (url) => {
  if (url.includes('/collections/')) return Promise.resolve({ ok: true, json: () => Promise.resolve({ rate: 7, type: 2 }) });
  return Promise.resolve({ ok: true, json: () => Promise.resolve({ rating: { score: 8.9, total: 555, rank: 123 } }) });
};
const domOther = createDom('https://bgm.tv/index/103991', null, apiFetch, 'tester');
await new Promise((resolve) => setTimeout(resolve, 1000));
const otherDoc = domOther.window.document;
assert.ok(otherDoc.getElementById('browserItemList').classList.contains('bgm-idx-other'), 'other directory mode');
const otherFirst = otherDoc.getElementById('item_1');
assert.equal(otherFirst.dataset.bgmState, 'done', 'other directory uses own state');
assert.equal(otherFirst.querySelector('.bgm-idx-state').textContent, '看过', 'own state badge');
assert.equal(otherFirst.dataset.bgmMyRate, '7', 'personal rating applied');
assert.equal(otherFirst.querySelector('.bgm-idx-myrate').textContent, '7', 'personal rating rendered');
assert.equal(otherFirst.querySelector('.bgm-idx-score').classList.contains('has-myrate'), true, 'personal rating marker active');
const otherApiItem = otherDoc.getElementById('item_4');
assert.equal(otherApiItem.dataset.bgmScore, '8.9', 'api rating applied');
domOther.window.__BGM_IDX_READER_DESTROY__();

const domOwn = createDom('https://bgm.tv/index/103991', null, apiFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 700));
const ownDoc = domOwn.window.document;
assert.ok(!ownDoc.getElementById('browserItemList').classList.contains('bgm-idx-other'), 'own directory stays own');
assert.equal(ownDoc.getElementById('item_1').dataset.bgmMyRate, '7', 'own personal rating applied');
domOwn.window.__BGM_IDX_READER_DESTROY__();

const charFetch = (url) => {
  if (url.includes('/index/related/')) {
    return Promise.resolve({ ok: true, redirected: false, url, text: () => Promise.resolve('') });
  }
  const isIka = url.includes('100857');
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve({
      name: isIka ? '雪平一果' : 'ユイ',
      name_cn: isIka ? '一果' : '结衣',
      images: { large: isIka ? 'https://example.com/ika.jpg' : 'https://example.com/yui.jpg' }
    })
  });
};
const domChar = createDomFrom(characterFixture, 'https://bgm.tv/index/72490?cat=character', null, charFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 900));
const charDoc = domChar.window.document;
const crt = charDoc.querySelector('.browserCrtList');
assert.ok(charDoc.getElementById('bgm-idx-toolbar'), 'character toolbar exists');
assert.ok(crt.classList.contains('bgm-idx-crt-on'), 'character cover wall enabled');
assert.equal(crt.querySelectorAll('.bgm-idx-crt-item').length, 2, 'character items found');
assert.equal(charDoc.getElementById('item_character100857').querySelector('h3 a.l').textContent, '一果', 'character chinese name');
assert.equal(charDoc.getElementById('item_character100857').querySelector('a.avatar img').getAttribute('src'), 'https://example.com/ika.jpg', 'character full image');
const firstChar = charDoc.getElementById('item_character100857');
const secondChar = charDoc.getElementById('item_character17647');
assert.equal(firstChar.querySelectorAll('.bgm-idx-crt-act').length, 2, 'character manage actions injected');
assert.equal(secondChar.querySelectorAll('.bgm-idx-crt-act').length, 0, 'character without manage links has no actions');
const crtFocus = charDoc.getElementById('bgm-idx-crt-focus');
assert.ok(crtFocus, 'character focus button exists');
crtFocus.click();
assert.ok(charDoc.documentElement.classList.contains('bgm-idx-focus'), 'character focus on');
assert.equal(crtFocus.getAttribute('aria-pressed'), 'true', 'character focus pressed');
crtFocus.click();
assert.ok(!charDoc.documentElement.classList.contains('bgm-idx-focus'), 'character focus off');
const crtSize = charDoc.getElementById('bgm-idx-crt-size');
assert.ok(crtSize, 'character size control');
change(domChar.window, crtSize, 'small');
assert.equal(crt.dataset.bgmCrtSize, 'small', 'character size control');
const crtView = charDoc.getElementById('bgm-idx-crt-view');
assert.ok(crtView, 'character view control');
change(domChar.window, crtView, 'list');
assert.equal(crt.dataset.bgmCrtView, 'list', 'character view switched to list');
const crtSub = charDoc.querySelector('#bgm-idx-toolbar .bgm-idx-row-sub');
assert.ok(crtSub, 'character sub row exists');
const crtOrder = [...crtSub.children].map((el) => {
  if (el.id) return el.id;
  const sel = el.querySelector('select');
  return sel ? sel.id : '';
});
assert.deepEqual(crtOrder, ['bgm-idx-crt-view', 'bgm-idx-crt-info', 'bgm-idx-crt-size', 'bgm-idx-crt-batch-erase'], 'character control order view-info-size-erase');
const crtInfoWrap = charDoc.getElementById('bgm-idx-crt-info').closest('.bgm-idx-field');
assert.equal(crtSize.closest('.bgm-idx-field').style.display, 'none', 'character size hidden in list view');
assert.equal(crtInfoWrap.style.display, '', 'character info shown in list view');
change(domChar.window, crtView, 'grid');
assert.equal(crtSize.closest('.bgm-idx-field').style.display, '', 'character size shown in grid view');
assert.equal(crtInfoWrap.style.display, '', 'character info shown in grid view');
change(domChar.window, crtView, 'list');
const secondAlias = secondChar.querySelector('h3 a.l');
assert.ok(secondAlias && secondAlias.textContent.includes('结衣'), 'character chinese name displayed');
const crtSearch = charDoc.getElementById('bgm-idx-crt-q');
crtSearch.value = '一果';
crtSearch.dispatchEvent(new domChar.window.Event('input', { bubbles: true }));
assert.equal([...crt.querySelectorAll('.bgm-idx-crt-item')].filter((el) => !el.hidden).length, 1, 'character search');
crtSearch.value = '';
crtSearch.dispatchEvent(new domChar.window.Event('input', { bubbles: true }));
assert.equal([...crt.querySelectorAll('.bgm-idx-crt-item')].filter((el) => !el.hidden).length, 2, 'character search reset');
firstChar.querySelector('.bgm-idx-crt-heart').click();
await new Promise((resolve) => setTimeout(resolve, 350));
assert.equal(charDoc.getElementById('item_character100857'), null, 'character relation erased');
assert.equal(charDoc.querySelectorAll('.bgm-idx-crt-item').length, 1, 'character item removed');
assert.ok(charDoc.getElementById('bgm-idx-crt-stats').textContent.includes('1 / 1'), 'character stats updated');
domChar.window.__BGM_IDX_READER_DESTROY__();
assert.ok(!charDoc.documentElement.classList.contains('bgm-idx-focus'), 'character focus reset');
assert.equal(charDoc.getElementById('bgm-idx-toolbar'), null, 'character toolbar removed');

const crtOpsCalls = [];
const crtOpsFetch = (url, opts) => {
  if (String(url).indexOf('/index/related/') === 0) {
    crtOpsCalls.push(String(url));
    return Promise.resolve({ ok: true, redirected: false, url, text: () => Promise.resolve('') });
  }
  return charFetch(url, opts);
};
const domCrtOps = createDomFrom(characterFixture, 'https://bgm.tv/index/72490?cat=character', null, crtOpsFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 600));
const crtOpsDoc = domCrtOps.window.document;
assert.equal(crtOpsDoc.querySelector('.bgm-idx-crt-star'), null, 'character directory cards have no star');
assert.ok(crtOpsDoc.getElementById('bgm-idx-crt-filter-toggle'), 'character mobile filter toggle');
const crtOpsSub = crtOpsDoc.querySelector('#bgm-idx-toolbar .bgm-idx-row-sub');
assert.ok(crtOpsSub && crtOpsSub.querySelector('#bgm-idx-crt-size'), 'character sub row controls');
const crtEraseBtn = crtOpsDoc.getElementById('bgm-idx-crt-batch-erase');
assert.ok(crtEraseBtn && !crtEraseBtn.hidden, 'character batch erase shown with erase link');
crtEraseBtn.click();
const crtEraseBar = crtOpsDoc.querySelector('.bgm-idx-erase-bar');
assert.ok(crtEraseBar, 'character erase bar');
crtOpsDoc.getElementById('item_character100857').click();
assert.ok(crtOpsDoc.getElementById('item_character100857').classList.contains('is-erase-picked'), 'character erase picked');
crtEraseBar.querySelector('.bgm-idx-erase-do').click();
await new Promise((resolve) => setTimeout(resolve, 300));
assert.ok(crtOpsCalls.some((u) => u.indexOf('/index/related/1365884/erase') === 0), 'character erase request');
assert.equal(crtOpsDoc.getElementById('item_character100857'), null, 'character erased via batch');
domCrtOps.window.__BGM_IDX_READER_DESTROY__();

const personFixture = readFileSync(new URL('./person.html', import.meta.url), 'utf8');
const domPerson = createDomFrom(personFixture, 'https://bgm.tv/index/72490?cat=person', null, null, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 600));
const personDoc = domPerson.window.document;
const personCrt = personDoc.querySelector('.browserCrtList');
assert.ok(personCrt.classList.contains('bgm-idx-person-on'), 'person directory layout enabled');
assert.ok(!personCrt.classList.contains('bgm-idx-crt-on'), 'person directory not treated as character wall');
assert.equal(personDoc.querySelectorAll('.bgm-idx-person-list').length, 1, 'person items grouped');
assert.equal(personDoc.querySelectorAll('.bgm-idx-person-list > div[id^="item_person"]').length, 2, 'person items wrapped');
assert.equal(personDoc.getElementById('bgm-idx-toolbar'), null, 'person directory has no character toolbar');
assert.equal(personDoc.getElementById('bgm-idx-crt-size'), null, 'person directory has no size control');
assert.equal(personDoc.getElementById('bgm-idx-crt-q'), null, 'person directory has no character search');
assert.ok(personDoc.getElementById('bgm-idx-person-toolbar'), 'person toolbar exists');
assert.ok(code.includes('comment-box .text'), 'person comment style');
assert.ok(/-webkit-line-clamp:\s*unset/.test(code), 'person comments not clamped');
const personQ = personDoc.getElementById('bgm-idx-prsn-q');
assert.ok(personQ, 'person search exists');
const personDensity = personDoc.getElementById('bgm-idx-prsn-density');
assert.ok(personDensity, 'person density control exists');
assert.equal(personCrt.dataset.bgmPrsnDensity, 'compact', 'person compact by default');
change(domPerson.window, personDensity, 'relaxed');
assert.equal(personCrt.dataset.bgmPrsnDensity, 'relaxed', 'person density relaxed');
const personView = personDoc.getElementById('bgm-idx-prsn-view');
assert.ok(personView, 'person view control exists');
assert.equal(personCrt.dataset.bgmPrsnView, 'list', 'person list view by default');
const prsnDensityWrap = personDoc.getElementById('bgm-idx-prsn-density-wrap');
const prsnSizeWrap = personDoc.getElementById('bgm-idx-prsn-size-wrap');
assert.ok(prsnSizeWrap, 'person size field exists');
assert.equal(prsnSizeWrap.style.display, 'none', 'person size hidden in list view');
change(domPerson.window, personView, 'cover');
assert.equal(personCrt.dataset.bgmPrsnView, 'cover', 'person cover view enabled');
assert.equal(prsnSizeWrap.style.display, '', 'person size shown in cover view');
assert.equal(prsnDensityWrap.style.display, 'none', 'person density hidden in cover view');
const prsnSize = personDoc.getElementById('bgm-idx-prsn-size');
assert.ok(prsnSize, 'person size control exists');
change(domPerson.window, prsnSize, 'large');
assert.equal(personCrt.dataset.bgmPrsnSize, 'large', 'person cover size switched');
change(domPerson.window, personView, 'list');
assert.equal(prsnSizeWrap.style.display, 'none', 'person size hidden after back to list');
assert.equal(prsnDensityWrap.style.display, '', 'person density restored in list view');
const personFocus = personDoc.getElementById('bgm-idx-prsn-focus');
assert.ok(personFocus, 'person focus button exists');
personFocus.click();
assert.ok(personDoc.documentElement.classList.contains('bgm-idx-focus'), 'person focus on');
assert.equal(personFocus.getAttribute('aria-pressed'), 'true', 'person focus pressed');
personFocus.click();
assert.ok(!personDoc.documentElement.classList.contains('bgm-idx-focus'), 'person focus off');
personQ.value = '人物甲';
personQ.dispatchEvent(new domPerson.window.Event('input', { bubbles: true }));
assert.ok(personDoc.getElementById('item_person2').hidden, 'person search hides non-match');
assert.ok(!personDoc.getElementById('item_person1').hidden, 'person search keeps match');
assert.ok(personDoc.getElementById('bgm-idx-prsn-stats').textContent.includes('1 / 2'), 'person search stats');
personQ.value = '';
personQ.dispatchEvent(new domPerson.window.Event('input', { bubbles: true }));
assert.ok(!personDoc.getElementById('item_person2').hidden, 'person search reset');
assert.ok(personDoc.documentElement.classList.contains('bgm-idx-ready'), 'person directory tokens applied');
domPerson.window.__BGM_IDX_READER_DESTROY__();
assert.ok(!personCrt.classList.contains('bgm-idx-person-on'), 'person directory layout removed');
assert.equal(personDoc.getElementById('bgm-idx-person-toolbar'), null, 'person toolbar removed');
assert.equal(personDoc.querySelectorAll('.bgm-idx-person-list').length, 0, 'person wrap removed');
assert.ok(!personDoc.documentElement.classList.contains('bgm-idx-focus'), 'person focus reset');

const personOpsFixture = personFixture
  .replace('<div class="rr"><a href="/person/1">讨论</a></div>', '<div class="rr"><a href="/person/1">讨论</a><a href="#TB_inline?x" class="tb_idx_rlt">修改评价</a><a href="/index/related/2001/erase?gh=x" class="erase_idx_rlt">删除关联</a></div>')
  .replace('<div class="rr"><a href="/person/2">讨论</a></div>', '<div class="rr"><a href="/person/2">讨论</a><a href="#TB_inline?y" class="tb_idx_rlt">修改评价</a><a href="/index/related/2002/erase?gh=x" class="erase_idx_rlt">删除关联</a></div>');
const personOpsCalls = [];
const personOpsFetch = (url) => {
  personOpsCalls.push(String(url));
  return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
};
const domPersonOps = createDomFrom(personOpsFixture, 'https://bgm.tv/index/72490?cat=person', null, personOpsFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 600));
const personOpsDoc = domPersonOps.window.document;
assert.equal(personOpsDoc.querySelector('.bgm-idx-prsn-star'), null, 'person directory cards have no star');
const personOpLabels = [...personOpsDoc.querySelectorAll('#item_person2 .rr a')].map((a) => a.textContent.trim());
assert.ok(personOpLabels.includes('评价'), 'person modify label shortened');
assert.ok(personOpLabels.includes('删除'), 'person erase label shortened');
const prsnEraseBtn = personOpsDoc.getElementById('bgm-idx-prsn-batch-erase');
assert.ok(prsnEraseBtn && !prsnEraseBtn.hidden, 'person batch erase shown with erase link');
prsnEraseBtn.click();
const prsnEraseBar = personOpsDoc.querySelector('.bgm-idx-erase-bar');
assert.ok(prsnEraseBar, 'person erase bar');
personOpsDoc.getElementById('item_person1').click();
assert.ok(personOpsDoc.getElementById('item_person1').classList.contains('is-erase-picked'), 'person erase picked');
prsnEraseBar.querySelector('.bgm-idx-erase-do').click();
await new Promise((resolve) => setTimeout(resolve, 300));
assert.ok(personOpsCalls.some((u) => u.indexOf('/index/related/2001/erase') === 0), 'person erase request');
assert.equal(personOpsDoc.getElementById('item_person1'), null, 'person erased via batch');
domPersonOps.window.__BGM_IDX_READER_DESTROY__();

const domPersonMobile = createDomFrom(personFixture, 'https://bgm.tv/index/72490?cat=person', null, null, 'kanakwi', false, null, true);
const personMobileDoc = domPersonMobile.window.document;
const personMobileToolbar = personMobileDoc.getElementById('bgm-idx-person-toolbar');
const personMobileToggle = personMobileDoc.getElementById('bgm-idx-prsn-filter-toggle');
assert.ok(personMobileToggle, 'person mobile filter toggle exists');
const personMobileSub = personMobileDoc.querySelector('#bgm-idx-person-toolbar .bgm-idx-row-sub');
assert.ok(personMobileSub, 'person sub row exists');
assert.ok(personMobileSub.contains(personMobileDoc.getElementById('bgm-idx-prsn-density-wrap')), 'person density in sub row');
assert.ok(personMobileSub.contains(personMobileDoc.getElementById('bgm-idx-prsn-view')), 'person view in sub row');
assert.ok(personMobileSub.contains(personMobileDoc.getElementById('bgm-idx-prsn-size-wrap')), 'person size in sub row');
const prsnFieldOrder = [...personMobileSub.children].map((el) => {
  if (el.id) return el.id;
  const sel = el.querySelector('select');
  return sel ? sel.id : '';
});
assert.deepEqual(prsnFieldOrder, ['bgm-idx-prsn-view', 'bgm-idx-prsn-size-wrap', 'bgm-idx-prsn-density-wrap', 'bgm-idx-prsn-batch-erase'], 'person control order view-size-density-erase');
assert.equal(personMobileToggle.previousElementSibling.id, 'bgm-idx-prsn-focus', 'person filter toggle after focus');
personMobileToggle.click();
assert.ok(personMobileToolbar.classList.contains('is-filter-open'), 'person filter opens on mobile');
assert.equal(personMobileToggle.getAttribute('aria-expanded'), 'true', 'person filter aria expanded');
personMobileToggle.click();
assert.ok(!personMobileToolbar.classList.contains('is-filter-open'), 'person filter closes on mobile');
assert.equal(personMobileToggle.getAttribute('aria-expanded'), 'false', 'person filter aria collapsed');
domPersonMobile.window.__BGM_IDX_READER_DESTROY__();
assert.ok(!personDoc.documentElement.classList.contains('bgm-idx-ready'), 'person directory tokens removed');

const mixedFixture = characterFixture.replace(
  '<h2 class="subtitle">角色</h2>',
  '<h2 class="subtitle">动画</h2><ul id="browserItemList" class="browserFull"><li id="item_1" class="item"><div class="inner"><h3><a href="/subject/1" class="l">动画条目</a></h3><p class="info">2026年10月5日 / 导演</p></div></li></ul><h2 class="subtitle">角色</h2>'
);
const domMixed = createDomFrom(mixedFixture, 'https://bgm.tv/index/72490', null, charFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 900));
const mixedDoc = domMixed.window.document;
const mixedCrt = mixedDoc.querySelector('.browserCrtList');
assert.ok(mixedDoc.getElementById('browserItemList').classList.contains('bgm-idx-on'), 'mixed list enhanced');
assert.ok(mixedCrt.classList.contains('bgm-idx-crt-on'), 'mixed character wall enhanced');
assert.equal(mixedDoc.querySelectorAll('#bgm-idx-toolbar').length, 2, 'mixed toolbars coexist');
domMixed.window.__BGM_IDX_READER_DESTROY__();
assert.ok(!mixedCrt.classList.contains('bgm-idx-crt-on'), 'mixed character wall destroyed');
assert.ok(!mixedDoc.documentElement.classList.contains('bgm-idx-ready'), 'mixed tokens removed');



window.__BGM_IDX_READER_DESTROY__();
assert.equal(doc.getElementById('bgm-idx-toolbar'), null, 'toolbar removed');
assert.notEqual(doc.getElementById('browserTypeSelector').style.display, 'none', 'native selector restored');
assert.ok(doc.getElementById('item_1').querySelector('p.info').textContent.includes('2026年10月5日'), 'p.info restored');
assert.equal(doc.querySelectorAll('#browserItemList .bgm-idx-score').length, 0, 'score elements removed');
assert.equal(doc.querySelectorAll('#browserItemList .bgm-idx-state').length, 0, 'state badges removed');
assert.equal(doc.querySelectorAll('#browserItemList .bgm-idx-alias').length, 0, 'alias elements removed');
assert.ok(!doc.querySelector('#item_1 h3 small').classList.contains('bgm-idx-original-alias'), 'original alias restored');
assert.equal(doc.getElementById('browserItemList').getAttribute('data-bgm-density'), null, 'density attribute removed');
assert.equal(doc.getElementById('browserItemList').getAttribute('data-bgm-cover-size'), null, 'cover size attribute removed');
assert.equal(doc.querySelectorAll('#browserItemList > li.item').length, 7, 'items preserved after destroy');
assert.equal(doc.querySelector('#browserItemList > li.item').id, 'item_1', 'original order restored');
assert.ok(!doc.documentElement.classList.contains('bgm-idx-ready'), 'root tokens removed');

const userIndexHtml = `<!DOCTYPE html><html><body>
<script>
window.__cloud = {};
window.chiiApp = { cloud_settings: {
  get: function (key) { return window.__cloud[key]; },
  update: function (patch) { Object.keys(patch).forEach(function (k) { window.__cloud[k] = patch[k]; }); },
  save: function () { window.__cloud.__saved = true; }
} };
</script>
<div id="timeline" class="index-list"><ul>
<li id="item_1" class="clearit tml_item index-item"><span class="info"><span class="stats tip rr"><span class="ico_subject_type num subject_type_2 ll"><span class="num">10</span></span></span><a href="/index/1" class="l">2026年10月新番</a> 创建 <span class="tip_j">2026-9-24 15:02</span><span class="desc">追番表</span></span></li>
<li id="item_2" class="clearit tml_item index-item"><span class="info"><span class="stats tip rr"><span class="ico_subject_type num subject_type_2 ll"><span class="num">14</span></span></span><a href="/index/2" class="l">2025年10月新番</a> 创建 <span class="tip_j">2025-9-29 03:50</span><span class="desc">旧番表</span></span></li>
</ul></div></body></html>`;
const domUser = createDomFrom(userIndexHtml, 'https://bgm.tv/user/kanakwi/index');
const userDoc = domUser.window.document;
assert.ok(userDoc.getElementById('bgm-idx-toolbar'), 'user index toolbar');
const uiSearch = userDoc.getElementById('bgm-idx-ui-q');
uiSearch.value = '2026';
uiSearch.dispatchEvent(new domUser.window.Event('input', { bubbles: true }));
assert.equal([...userDoc.querySelectorAll('li.index-item')].filter((li) => !li.hidden).length, 1, 'user index search');
uiSearch.value = '';
uiSearch.dispatchEvent(new domUser.window.Event('input', { bubbles: true }));
let promptAnswers = ['季度追番表', '记录每季新番'];
domUser.window.prompt = () => promptAnswers.shift() || '';
const newFolderBtn = [...userDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent === '新建文件夹');
assert.ok(newFolderBtn, 'user index new folder button');
newFolderBtn.click();
assert.equal(userDoc.querySelectorAll('.bgm-idx-ui-folder-card').length, 1, 'user index folder created');
assert.ok(userDoc.querySelector('.bgm-idx-ui-folder-card-name').textContent.includes('季度追番表'), 'user index folder name');
assert.ok(userDoc.querySelector('.bgm-idx-ui-folder-card-desc').textContent.includes('记录每季新番'), 'user index folder desc');
userDoc.querySelector('.bgm-idx-ui-folder-card').click();
assert.ok(userDoc.querySelector('.bgm-idx-ui-section-title').textContent.includes('季度追番表'), 'user index folder view');
assert.deepEqual(
  [...userDoc.querySelectorAll('.bgm-idx-ui-section-actions button')]
    .filter((b) => !b.classList.contains('bgm-idx-mobile-only'))
    .map((b) => b.textContent),
  ['批量添加', '批量排序', '多选', '编辑', '删除', '返回未归档'],
  'folder actions order'
);
const batchBtn = [...userDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent.includes('批量添加'));
assert.ok(batchBtn, 'user index batch button');
batchBtn.click();
const box1 = userDoc.querySelector('#item_1 .bgm-idx-ui-select');
assert.ok(box1 && !box1.hidden, 'user index select box');
box1.click();
assert.ok(userDoc.getElementById('bgm-idx-ui-add-selected'), 'user index add selected');
userDoc.getElementById('bgm-idx-ui-add-selected').click();
assert.ok(userDoc.querySelector('.bgm-idx-ui-section-title').textContent.includes('1 个目录'), 'user index batch added');
assert.equal(userDoc.getElementById('item_1').hidden, false, 'user index folder item visible');
assert.equal(userDoc.getElementById('item_2').hidden, true, 'user index loose item hidden in folder view');
const cloudData = domUser.window.__cloud['bgm-index-reader:user-index'];
assert.ok(cloudData && cloudData.includes('季度追番表'), 'user index cloud saved');
assert.ok(domUser.window.__cloud.__saved, 'user index cloud save called');
const restoredHtml = userIndexHtml.replace('window.__cloud = {};', 'window.__cloud = {"bgm-index-reader:user-index":' + JSON.stringify(cloudData) + '};');
const domRestored = createDomFrom(restoredHtml, 'https://bgm.tv/user/kanakwi/index');
const restoredDoc = domRestored.window.document;
assert.equal(restoredDoc.querySelectorAll('.bgm-idx-ui-folder-card').length, 1, 'user index cloud restored');
assert.ok(restoredDoc.querySelector('.bgm-idx-ui-folder-card-name').textContent.includes('季度追番表'), 'user index cloud folder name');
domRestored.window.__BGM_IDX_READER_DESTROY__();
const backBtn = [...userDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent.includes('返回未归档'));
backBtn.click();
assert.equal(userDoc.getElementById('item_2').hidden, false, 'user index back to loose');
assert.deepEqual(
  [...userDoc.querySelectorAll('.bgm-idx-ui-section-actions button')]
    .filter((b) => !b.classList.contains('bgm-idx-mobile-only'))
    .map((b) => b.textContent),
  ['新建文件夹', '显示全部', '批量排序', '多选'],
  'loose actions order'
);
const opsBtn = [...userDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent.trim() === '功能');
assert.ok(opsBtn, 'user index mobile ops button');
opsBtn.click();
assert.ok(userDoc.querySelector('.bgm-idx-ui-section-actions').classList.contains('is-open'), 'user index ops open');
opsBtn.click();
assert.ok(!userDoc.querySelector('.bgm-idx-ui-section-actions').classList.contains('is-open'), 'user index ops close');
domUser.window.__BGM_IDX_READER_DESTROY__();
assert.equal(userDoc.getElementById('bgm-idx-toolbar'), null, 'user index toolbar removed');

function enterMulti(dom) {
  var doc = dom.window.document;
  var actions = [...doc.querySelectorAll('.bgm-idx-ui-section-actions button')];
  var btn = actions.find((b) => b.textContent.trim() === '多选');
  assert.ok(btn, 'multi select entry exists: ' + actions.map((b) => b.textContent.trim()).join(','));
  btn.click();
  return doc;
}

const collectPageHtml = userIndexHtml;
const uncollectCalls = [];
const collectPageFetch = (url) => {
  uncollectCalls.push(String(url));
  if (/^\/index\/1$/.test(String(url))) {
    return Promise.resolve({ ok: true, text: () => Promise.resolve('<html><body><a href="/index/1/uncollect?gh=x">取消收藏</a></body></html>') });
  }
  return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
};
const domCollectPage = createDomFrom(collectPageHtml, 'https://bgm.tv/user/kanakwi/index/collect', null, collectPageFetch);
const collectPageDoc = domCollectPage.window.document;
collectPageDoc.defaultView.alert = () => {};
const collectActions = [...collectPageDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].map((b) => b.textContent.trim());
assert.ok(!collectActions.some((t) => t.indexOf('删除') === 0), 'collect page hides delete before selection');
const collectMulti = [...collectPageDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent.trim() === '多选');
assert.ok(collectMulti, 'collect page multi select entry');
collectMulti.click();
const collectBox = collectPageDoc.querySelector('#item_1 .bgm-idx-ui-select');
assert.ok(collectBox && !collectBox.hidden, 'collect page select box shown');
collectBox.click();
const collectAfterPick = [...collectPageDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].map((b) => b.textContent.trim());
assert.ok(collectAfterPick.some((t) => t.indexOf('删除（1）') === 0), 'collect page delete available after selection');
assert.ok(collectAfterPick.some((t) => t.indexOf('归档（1）') === 0), 'collect page archive remains available');
[...collectPageDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent.trim() === '删除（1）').click();
await new Promise((resolve) => setTimeout(resolve, 300));
assert.ok(uncollectCalls.some((u) => u.indexOf('/index/1/uncollect') === 0), 'collect page uncollect request');
assert.equal(collectPageDoc.getElementById('item_1'), null, 'collect page item removed after uncollect');
domCollectPage.window.__BGM_IDX_READER_DESTROY__();

const domOtherIndex = createDomFrom(userIndexHtml, 'https://bgm.tv/user/steeto/index');
const otherIndexDoc = domOtherIndex.window.document;
const otherActions = [...otherIndexDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].map((b) => b.textContent.trim());
assert.ok(otherActions.some((t) => t.indexOf('批量归档') === 0), 'other user index keeps archive action');
assert.ok(!otherActions.some((t) => t.indexOf('删除') === 0), 'other user index hides delete action');
domOtherIndex.window.__BGM_IDX_READER_DESTROY__();

const domOwnDelete = createDomFrom(userIndexHtml, 'https://bgm.tv/user/kanakwi/index');
const ownDeleteDoc = enterMulti(domOwnDelete);
const ownBox = ownDeleteDoc.querySelector('#item_1 .bgm-idx-ui-select');
assert.ok(ownBox && !ownBox.hidden, 'own index select box shown');
ownBox.click();
const ownActions = [...ownDeleteDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].map((b) => b.textContent.trim());
assert.ok(ownActions.some((t) => t === '删除（1）'), 'own index delete action enabled');
let deleteConfirmMessage = '';
domOwnDelete.window.confirm = (msg) => { deleteConfirmMessage = String(msg); return false; };
[...ownDeleteDoc.querySelectorAll('.bgm-idx-ui-section-actions button')].find((b) => b.textContent.trim() === '删除（1）').click();
assert.ok(deleteConfirmMessage.includes('站点目录'), 'delete confirm mentions site directories');
domOwnDelete.window.__BGM_IDX_READER_DESTROY__();

let collectedPageCalls = 0;
let collectedPageIds = ['1'];
const collectedIndexFetch = (url) => {
  if (String(url).indexOf('/user/kanakwi/index/collect') === 0) {
    collectedPageCalls++;
    const lis = collectedPageIds.map((id) => '<li id="item_' + id + '" class="index-item"><a class="l" href="/index/' + id + '">目录' + id + '</a></li>').join('');
    return Promise.resolve({
      ok: true,
      text: () => Promise.resolve('<html><body><div class="index-list"><ul>' + lis + '</ul></div></body></html>')
    });
  }
  return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
};
const domCollectedMarks = createDomFrom(userIndexHtml, 'https://bgm.tv/user/steeto/index', null, collectedIndexFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 300));
const markedDoc = domCollectedMarks.window.document;
assert.ok(collectedPageCalls > 0, 'collected ids fetched for other user index');
assert.ok(markedDoc.querySelector('#item_1 .bgm-idx-ui-file-btn').classList.contains('is-collected'), 'collected item marked');
assert.ok(!markedDoc.querySelector('#item_2 .bgm-idx-ui-file-btn').classList.contains('is-collected'), 'uncollected item not marked');
collectedPageIds = [];
domCollectedMarks.window.dispatchEvent(new domCollectedMarks.window.Event('focus'));
await new Promise((resolve) => setTimeout(resolve, 800));
assert.ok(!markedDoc.querySelector('#item_1 .bgm-idx-ui-file-btn').classList.contains('is-collected'), 'collected mark refreshed to empty on focus');
domCollectedMarks.window.__BGM_IDX_READER_DESTROY__();

const eraseFixture = fixture.replace(/<a href="#">删除关联<\/a>/g, '<a href="/index/related/erase?related_id=1&amp;cat=2&amp;gh=x">删除关联</a>');
let eraseCalls = [];
const eraseFetch = (url) => {
  eraseCalls.push(String(url));
  return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
};
const domErase = createDomFrom(eraseFixture, 'https://bgm.tv/index/38581', null, eraseFetch, 'kanakwi');
const eraseDoc = domErase.window.document;
const eraseBtn = eraseDoc.getElementById('bgm-idx-batch-erase');
assert.ok(eraseBtn && !eraseBtn.hidden, 'batch erase button shown when erase links exist');
eraseBtn.click();
let eraseBar = eraseDoc.querySelector('.bgm-idx-erase-bar');
assert.ok(eraseBar, 'erase bar appears');
const eraseItem = eraseDoc.getElementById('item_1');
eraseItem.click();
assert.ok(eraseItem.classList.contains('is-erase-picked'), 'erase item picked');
assert.ok(eraseBar.querySelector('.bgm-idx-erase-count').textContent.includes('1'), 'erase count updates');
eraseBar.querySelector('.bgm-idx-erase-all').click();
assert.equal(eraseDoc.querySelectorAll('li.item.is-erase-picked').length, 7, 'erase all picks every item');
eraseBar.querySelector('.bgm-idx-erase-cancel').click();
assert.equal(eraseDoc.querySelector('.bgm-idx-erase-bar'), null, 'erase bar canceled');
eraseBtn.click();
eraseDoc.getElementById('item_1').click();
eraseDoc.querySelector('.bgm-idx-erase-do').click();
await new Promise((resolve) => setTimeout(resolve, 300));
const eraseRequests = eraseCalls.filter((u) => u.indexOf('/index/related/erase') >= 0);
assert.equal(eraseRequests.length, 1, 'erase request sent');
assert.equal(eraseDoc.getElementById('item_1'), null, 'erased item removed');
domErase.window.__BGM_IDX_READER_DESTROY__();

const subjectHtml = `<!DOCTYPE html><html><body><div id="dock"><a href="/user/kanakwi">kanakwi</a></div><div id="subject_summary">summary</div></body></html>`;
let lastSubjectPost = null;
const subjectFetch = (url, opts) => {
  if (url.includes('/user/kanakwi/index') && url.includes('add_related=')) {
    return Promise.resolve({
      ok: true,
      text: () => Promise.resolve('<a href="/index/1/add_related?add_related=123&amp;cat=0&amp;gh=abc&amp;referer=ajax">季度追番表</a>')
    });
  }
  if (url.includes('/user/kanakwi/index')) {
    return Promise.resolve({
      ok: true,
      text: () => Promise.resolve('<ul><li class="index-item"><a class="l" href="/index/1">季度追番表</a><span class="stats"><span class="num">8</span></span></li></ul>')
    });
  }
  if (url.indexOf('/index/1/add_related') === 0) {
    lastSubjectPost = { url, opts };
    return Promise.resolve({ ok: true, redirected: false, url });
  }
  return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
};
const domSub = createDomFrom(subjectHtml, 'https://bgm.tv/subject/123', null, subjectFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 100));
const subDoc = domSub.window.document;
const star = subDoc.getElementById('bgm-idx-star-btn');
assert.ok(star, 'subject star button');
star.click();
await new Promise((resolve) => setTimeout(resolve, 120));
const starItem = subDoc.querySelector('.bgm-idx-star-item');
assert.ok(starItem, 'subject directory list');
starItem.click();
await new Promise((resolve) => setTimeout(resolve, 60));
const subjectSubmit = subDoc.getElementById('bgm-idx-star-submit');
assert.ok(subjectSubmit && !subjectSubmit.disabled, 'subject submit enabled');
subjectSubmit.click();
await new Promise((resolve) => setTimeout(resolve, 300));
assert.ok(lastSubjectPost, 'subject add request');
assert.ok(lastSubjectPost.url.indexOf('/index/1/add_related') === 0, 'subject add url');
assert.ok(lastSubjectPost.url.includes('add_related=123'), 'subject id in add url');
domSub.window.__BGM_IDX_READER_DESTROY__();

const collectionHtml = `<!DOCTYPE html><html><body>
<div id="dock"><a href="/user/kanakwi">kanakwi</a></div>
<div id="browserTools" class="clearit"><div class="filters">按 <a href="?orderby=rate">评价</a> <a href="?orderby=date">发售日</a> 排序</div><ul id="browserTypeSelector"><li><a id="full_selector" class="active">列表</a></li></ul></div>
<ul id="browserItemList" class="browserFull browser-list"><li id="item_5649" class="item odd clearit"><a href="/subject/5649" class="subjectCover cover ll coverPortrait"><span class="image"><img class="cover" src="https://example.com/cover.jpg"></span></a><div class="inner"><h3><a class="l">生徒会役員共</a><small class="grey">妄想学生会</small></h3><p class="info tip">13话 / 2010年7月3日 / 金泽洪充 / 古田</p><p class="collectInfo"><span class="tip_j">2026-10-15</span></p></div></li></ul>

</body></html>`;
const collectionFetch = (url) => {
  if (url.includes('/v0/subjects/5649')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ name: '生徒会役員共', name_cn: '妄想学生会', rating: { score: 7.8, total: 321 } }) });
  }
  if (url.includes('/v0/users/kanakwi/collections/5649')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ rate: 8, type: 1 }) });
  }
  if (url.includes('/v0/users/kanakwi/collections?')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 1, data: [{ subject_id: 5649, rate: 8, type: 1, subject: { id: 5649, name: '生徒会役員共', name_cn: '妄想学生会', date: '2010-07-03', score: 7.8, rank: 1000, collection_total: 321, images: { large: 'https://example.com/cover.jpg' } } }] }) });
  }
  return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
};
const domColl = createDomFrom(collectionHtml, 'https://bgm.tv/anime/list/kanakwi/wish', null, collectionFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 700));
const collDoc = domColl.window.document;
const collList = collDoc.getElementById('browserItemList');
const collItem = collDoc.getElementById('item_5649');
assert.ok(collList.classList.contains('bgm-idx-on'), 'collection list enhanced');
assert.ok(collItem.dataset.bgmDate.startsWith('2010-07'), 'collection date parsed');
assert.equal(collItem.dataset.bgmState, 'wish', 'collection state');
assert.equal(collItem.dataset.bgmScore, '7.8', 'own collection site score shown');
assert.equal(collItem.dataset.bgmCount, '321', 'own collection site count shown');
assert.equal(collItem.dataset.bgmMyRate, '8', 'visitor personal rating kept');
assert.equal(collItem.querySelector('.bgm-idx-myrate').textContent, '8', 'personal rating rendered');
assert.ok(collDoc.getElementById('bgm-idx-toolbar'), 'collection toolbar');
assert.ok(collDoc.getElementById('bgm-idx-state').closest('.bgm-idx-field').hidden, 'collection state filter hidden');
assert.equal(collDoc.querySelector('#bgm-idx-sort').closest('.bgm-idx-field').hidden, false, 'collection component sort visible');
assert.equal(collDoc.getElementById('bgm-idx-size').closest('.bgm-idx-field').hidden, false, 'collection page size visible');
assert.equal(collDoc.querySelector('#browserTools .filters').style.display, 'none', 'collection native sort hidden');
assert.equal(collItem.querySelector('h3 a.l').textContent, '妄想学生会', 'collection chinese title');
assert.equal(collItem.querySelector('h3 small').textContent, '生徒会役員共', 'collection japanese alias');
assert.equal(collItem.dataset.bgmCnName, '妄想学生会', 'collection cn name cached');
assert.ok(collDoc.getElementById('bgm-idx-pager').hidden, 'collection pager hidden');
assert.ok(collDoc.getElementById('bgm-idx-stats').hidden, 'collection stats hidden');
assert.ok(collList.classList.contains('bgm-idx-collection'), 'collection class');
assert.ok([...collDoc.querySelectorAll('style')].some((s) => s.textContent.includes('#browserItemList.bgm-idx-collection li.item p.collectInfo')), 'collection collectInfo hidden by style');
domColl.window.__BGM_IDX_READER_DESTROY__();

const otherCollectionHtml = collectionHtml.replace(/\/user\/kanakwi/g, '/user/steeto');
const otherCollectionFetch = (url) => {
  if (url.includes('/v0/users/steeto/collections?')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 1, data: [{ subject_id: 5649, rate: 6, type: 2, subject: { id: 5649, name: '生徒会役員共', name_cn: '妄想学生会', date: '2010-07-03', score: 7.8, rank: 1000, collection_total: 321, images: { large: 'https://example.com/cover.jpg' } } }] }) });
  }
  if (url.includes('/v0/users/kanakwi/collections/5649')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ rate: 8, type: 3 }) });
  }
  return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
};
const domOtherColl = createDomFrom(otherCollectionHtml, 'https://bgm.tv/anime/list/steeto/collect', null, otherCollectionFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 700));
const otherCollDoc = domOtherColl.window.document;
const otherCollItem = otherCollDoc.getElementById('item_5649');
assert.equal(otherCollItem.dataset.bgmScore, '6', 'other collection owner rate shown');
assert.equal(otherCollItem.dataset.bgmMyRate, '8', 'own rating kept on other collection');
assert.equal(otherCollItem.querySelector('.bgm-idx-myrate').textContent, '8', 'own rating rendered on other collection');
domOtherColl.window.__BGM_IDX_READER_DESTROY__();

const ownNoRateFetch = (url) => {
  if (url.includes('/v0/users/kanakwi/collections?')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 1, data: [{ subject_id: 5649, rate: 0, type: 2, subject: { id: 5649, name: '生徒会役員共', name_cn: '妄想学生会', date: '2010-07-03', score: 8.4, rank: 100, collection_total: 999, images: { large: 'https://example.com/cover.jpg' } } }] }) });
  }
  if (url.includes('/v0/users/kanakwi/collections/5649')) {
    return Promise.resolve({ ok: false, status: 404 });
  }
  return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
};
const domOwnNoRate = createDomFrom(collectionHtml, 'https://bgm.tv/anime/list/kanakwi/wish', null, ownNoRateFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 700));
const ownNoRateItem = domOwnNoRate.window.document.getElementById('item_5649');
assert.equal(ownNoRateItem.dataset.bgmScore, '8.4', 'own unrated falls back to site score');
assert.equal(ownNoRateItem.dataset.bgmCount, '999', 'own unrated shows site count');
assert.equal(ownNoRateItem.dataset.bgmMyRate, undefined, 'own unrated has no my rate');
domOwnNoRate.window.__BGM_IDX_READER_DESTROY__();

const otherNoRateFetch = (url) => {
  if (url.includes('/v0/users/steeto/collections?')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 1, data: [{ subject_id: 5649, rate: 0, type: 2, subject: { id: 5649, name: '生徒会役員共', name_cn: '妄想学生会', date: '2010-07-03', score: 8.4, rank: 100, collection_total: 999, images: { large: 'https://example.com/cover.jpg' } } }] }) });
  }
  if (url.includes('/v0/users/kanakwi/collections/5649')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ rate: 8, type: 3 }) });
  }
  return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
};
const domOtherNoRate = createDomFrom(otherCollectionHtml, 'https://bgm.tv/anime/list/steeto/collect', null, otherNoRateFetch, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 700));
const otherNoRateItem = domOtherNoRate.window.document.getElementById('item_5649');
assert.equal(otherNoRateItem.dataset.bgmScore, '', 'other unrated hides site score');
assert.equal(otherNoRateItem.dataset.bgmMyRate, '8', 'own rating still shown when owner unrated');
domOtherNoRate.window.__BGM_IDX_READER_DESTROY__();

const sortFixture = fixture.replace('</body>', '<form id="ModifyRelatedForm"></form></body>');
const domSort = createDomFrom(sortFixture, 'https://bgm.tv/index/103991', null, null, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 300));
const sortDoc = domSort.window.document;
const sortBtn = sortDoc.getElementById('bgm-idx-subject-sort');
assert.ok(sortBtn, 'subject sort button exists');
assert.equal(sortBtn.hidden, false, 'subject sort button visible for owner');
assert.equal(sortDoc.getElementById('item_1').draggable, false, 'native drag disabled; pointer drag used');
sortDoc.querySelector('#bgm-idx-view button[data-view="list"]').click();
await new Promise((resolve) => setTimeout(resolve, 100));
sortBtn.click();
assert.equal(sortDoc.getElementById('bgm-idx-subject-sortbar').hidden, false, 'subject sortbar shown');
assert.equal(sortDoc.getElementById('item_1').classList.contains('is-subj-pick'), true, 'subject pick mode');
sortDoc.getElementById('item_1').click();
assert.ok(sortDoc.querySelector('#item_1 .bgm-idx-subj-pick'), 'subject pick badge shown');
assert.ok(sortDoc.getElementById('bgm-idx-subject-sort-note').textContent.includes('1'), 'subject pick count');
sortDoc.getElementById('bgm-idx-subject-sort-cancel').click();
assert.equal(sortDoc.getElementById('bgm-idx-subject-sortbar').hidden, true, 'subject sort cancelled');
domSort.window.__BGM_IDX_READER_DESTROY__();

const domStarBatch = createDomFrom(fixture, 'https://bgm.tv/index/103991', null, null, 'steeto');
await new Promise((resolve) => setTimeout(resolve, 300));
const starDoc = domStarBatch.window.document;
const starBatchBtn = starDoc.getElementById('bgm-idx-batch-star');
assert.ok(starBatchBtn, 'batch star button exists');
assert.equal(starBatchBtn.hidden, false, 'batch star visible on other directory');
const starBar = starDoc.getElementById('bgm-idx-star-bar');
assert.ok(starBar, 'star bar exists');
assert.ok(starBar.closest('#bgm-idx-toolbar'), 'star bar inside toolbar');
assert.equal(starBar.hidden, true, 'star bar hidden initially');
starBatchBtn.click();
assert.equal(starBar.hidden, false, 'star bar shown in batch mode');
assert.ok(starDoc.querySelector('#bgm-idx-toolbar #bgm-idx-star-bar-pick'), 'pick button inside toolbar');
assert.ok(starDoc.querySelector('#bgm-idx-toolbar #bgm-idx-star-bar-cancel'), 'cancel button inside toolbar');
starDoc.getElementById('bgm-idx-star-bar-cancel').click();
assert.equal(starBar.hidden, true, 'star bar hidden after cancel');
domStarBatch.window.__BGM_IDX_READER_DESTROY__();

const domDisabled = createDomFrom(fixture, 'https://bgm.tv/index/103991', null, null, 'kanakwi', true);
await new Promise((resolve) => setTimeout(resolve, 120));
const disabledDoc = domDisabled.window.document;
assert.ok(disabledDoc.getElementById('bgm-idx-disabled-bar'), 'disabled state shows disabled bar');
assert.ok(disabledDoc.getElementById('bgm-idx-enable'), 'disabled bar has enable button');
assert.equal(disabledDoc.getElementById('bgm-idx-toolbar'), null, 'disabled state skips toolbar');
disabledDoc.getElementById('bgm-idx-enable').click();
assert.equal(domDisabled.window.localStorage.getItem('bgm-index-reader:disabled:v1'), null, 'enable button clears disabled');

const domLegacyDisabled = createDomFrom(fixture, 'https://bgm.tv/index/103991', null, null, 'kanakwi', false, { 'bgm-index-reader:disabled:v1': '1' });
await new Promise((resolve) => setTimeout(resolve, 120));
const legacyDoc = domLegacyDisabled.window.document;
assert.equal(legacyDoc.getElementById('bgm-idx-disabled-bar'), null, 'legacy disabled flag is ignored');
assert.ok(legacyDoc.getElementById('bgm-idx-toolbar'), 'legacy disabled flag keeps toolbar');
assert.equal(domLegacyDisabled.window.localStorage.getItem('bgm-index-reader:disabled:v1'), null, 'legacy disabled flag cleared');

const domMobileFilter = createDomFrom(fixture, 'https://bgm.tv/index/103991', null, null, 'kanakwi', false, null, true);
const mobileFilterDoc = domMobileFilter.window.document;
const mobileFilterToggle = mobileFilterDoc.getElementById('bgm-idx-filter-toggle');
assert.ok(mobileFilterToggle, 'mobile filter toggle exists');
assert.equal(mobileFilterToggle.nextElementSibling.id, 'bgm-idx-shutdown', 'shutdown follows filter toggle');
const mobileToolbar = mobileFilterDoc.getElementById('bgm-idx-toolbar');
mobileFilterToggle.click();
assert.ok(mobileToolbar.classList.contains('is-filter-open'), 'mobile filter opens');
mobileFilterToggle.click();
assert.ok(!mobileToolbar.classList.contains('is-filter-open'), 'mobile filter closes');

const addRowHtml = `<!DOCTYPE html><html><body>
<div id="columnSubjectBrowserA" class="column">
  <div class="grp_box clearit"><h1>我的目录</h1></div>
  <div class="segment-container">
    <div id="indexCatBox"><ul class="cat"><li><a href="/index/123">全部 8</a></li><li><a href="/index/123?cat=character">角色 8</a></li></ul></div>
    <div class="flex-auto"><a href="#TB_inline?tb&amp;inlineId=newIndexRelated" title="添加关联条目">+添加新关联</a></div>
  </div>
  <h2 class="subtitle">角色</h2>
  <div class="browserCrtList"></div>
</div>
</body></html>`;
const domDisabledMobile = createDomFrom(addRowHtml, 'https://bgm.tv/index/123', null, null, 'kanakwi', true, null, true);
await new Promise((resolve) => setTimeout(resolve, 120));
const mobileDoc = domDisabledMobile.window.document;
const mobileBar = mobileDoc.getElementById('bgm-idx-disabled-bar');
assert.ok(mobileBar, 'mobile disabled bar mounted');
assert.equal(mobileBar.previousElementSibling, mobileDoc.querySelector('.segment-container'), 'mobile disabled bar follows add_related row');

const otherDirHtml = `<!DOCTYPE html><html><body>
<div id="columnSubjectBrowserA" class="column">
  <div class="segment-container">
    <div id="indexCatBox"><ul class="cat"><li><a href="/index/456?cat=character">角色 3</a></li></ul></div>
    <div class="flex-auto"></div>
  </div>
  <div class="browserCrtList"></div>
</div>
</body></html>`;
const domDisabledOther = createDomFrom(otherDirHtml, 'https://bgm.tv/index/456', null, null, 'kanakwi', true, null, true);
await new Promise((resolve) => setTimeout(resolve, 120));
const otherDirDoc = domDisabledOther.window.document;
const otherDirBar = otherDirDoc.getElementById('bgm-idx-disabled-bar');
assert.ok(otherDirBar, 'other directory disabled bar mounted');
assert.equal(otherDirBar.previousElementSibling, otherDirDoc.querySelector('.segment-container'), 'other directory bar follows tab row');

const listAddHtml = `<!DOCTYPE html><html><body>
<div id="timeline" class="index-list"><ul>
  <li id="item_9" class="clearit tml_item index-item"><a href="/index/9/add_related">添加新关联</a></li>
</ul></div>
</body></html>`;
const domDisabledList = createDomFrom(listAddHtml, 'https://bgm.tv/user/kanakwi/index', null, null, 'kanakwi', true, null, true);
await new Promise((resolve) => setTimeout(resolve, 120));
const listDoc = domDisabledList.window.document;
const listBar = listDoc.getElementById('bgm-idx-disabled-bar');
assert.ok(listBar, 'list add row disabled bar mounted');
assert.notEqual(listBar.previousElementSibling, listDoc.getElementById('item_9'), 'list item add link not used as anchor');

const domShutdown = createDomFrom(fixture, 'https://bgm.tv/index/103991');
await new Promise((resolve) => setTimeout(resolve, 120));
assert.ok(domShutdown.window.document.getElementById('bgm-idx-shutdown'), 'toolbar shutdown button exists');
domShutdown.window.document.getElementById('bgm-idx-shutdown').click();
const shutdownRaw = domShutdown.window.localStorage.getItem('bgm-index-reader:disabled:v1');
assert.ok(shutdownRaw && JSON.parse(shutdownRaw).ts, 'shutdown sets disabled');

const collectHtml = `<!DOCTYPE html><html><body>
<div id="timeline" class="index-list"><ul>
<li id="item_3" class="clearit tml_item index-item"><span class="info"><span class="stats tip rr"><span class="ico_subject_type num subject_type_2 ll"><span class="num">5</span></span></span><a href="/index/3" class="l">收藏目录名称</a> 创建 <span class="tip_j">2024-1-1 10:00</span><span class="desc">收藏简介</span></span><p class="collectInfo">想看</p></li>
</ul></div></body></html>`;
const folderState = JSON.stringify({ folders: [{ id: 'f1', name: '季度追番表', desc: '' }], assign: { '1': 'f1' } });
const crossFetch = (url) => {
  if (url.includes('/index/collect')) return Promise.resolve({ ok: true, text: () => Promise.resolve(collectHtml) });
  return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
};
const domCross = createDomFrom(userIndexHtml, 'https://bgm.tv/user/kanakwi/index', null, crossFetch, 'kanakwi', false, { 'bgm-index-reader:user-index:v1': folderState });
await new Promise((resolve) => setTimeout(resolve, 900));
const crossDoc = domCross.window.document;
const crossStats = crossDoc.getElementById('bgm-idx-ui-stats').textContent;
assert.ok(crossStats.includes('文件夹 1'), 'cross stats folders');
assert.ok(crossStats.includes('目录 3'), 'cross stats total');
assert.ok(crossStats.includes('创建 2'), 'cross stats created');
assert.ok(crossStats.includes('收藏 1'), 'cross stats collected');
assert.ok(crossStats.includes('未归档 2'), 'cross stats unarchived');
assert.ok(/目录1\s*创建1\s*收藏0/.test(crossDoc.querySelector('.bgm-idx-ui-folder-card-count').textContent), 'folder count cross');
const crossQ = crossDoc.getElementById('bgm-idx-ui-q');
crossQ.value = '收藏目录';
crossQ.dispatchEvent(new domCross.window.Event('input', { bubbles: true }));
assert.ok(!crossDoc.getElementById('item_3').hidden, 'cross search collected visible');
assert.equal(crossDoc.querySelector('#item_3 .bgm-idx-ui-source').textContent, '收藏', 'cross search collected badge');
assert.ok(crossDoc.querySelector('.bgm-idx-ui-section-title').textContent.includes('搜索结果'), 'cross search title');
crossQ.value = '';
crossQ.dispatchEvent(new domCross.window.Event('input', { bubbles: true }));
assert.equal(crossDoc.getElementById('item_3').dataset.bgmState, 'wish', 'cross other item state parsed');
assert.equal(crossDoc.querySelector('#item_3 .bgm-idx-state').textContent, '想看', 'cross other item state badge');
assert.ok(crossDoc.querySelector('#item_3 .bgm-idx-ui-file-btn'), 'cross other item archive button');
crossDoc.querySelector('.bgm-idx-ui-folder-card').click();
assert.ok(crossDoc.querySelector('.bgm-idx-ui-section-title').textContent.includes('1 个目录'), 'cross folder count');
assert.ok(!crossDoc.getElementById('item_1').hidden, 'cross folder created item');
assert.equal(crossDoc.querySelector('#item_1 .bgm-idx-ui-source').textContent, '创建', 'cross folder created badge');
crossDoc.querySelector('.bgm-idx-ui-folder-card').click();
assert.ok(crossDoc.querySelector('.bgm-idx-ui-section-title').textContent.includes('未归档'), 'folder toggle back to loose');
assert.ok(!crossDoc.getElementById('item_2').hidden, 'loose item visible after toggle');
domCross.window.__BGM_IDX_READER_DESTROY__();

const detailHtml = '<!DOCTYPE html><html><body><div id="headerSubject"><h1 class="nameSingle"><a href="/person/1" title="人物名">人物名</a> <small class="grey">人物别名</small></h1></div></body></html>';
const domPersonDetail = createDomFrom(detailHtml, 'https://bgm.tv/person/1', null, null, 'kanakwi');
const personDetailDoc = domPersonDetail.window.document;
assert.ok(personDetailDoc.documentElement.classList.contains('bgm-idx-ready'), 'person detail adds ready class for css vars');
const personDetailStar = personDetailDoc.querySelector('#headerSubject h1.nameSingle .bgm-idx-star-btn.bgm-idx-person-star');
assert.ok(personDetailStar, 'person detail star capsule exists');
assert.equal(personDetailStar.previousElementSibling.tagName, 'SMALL', 'person detail star after alias');
assert.equal(personDetailStar.parentElement.tagName, 'H1', 'person detail star inside heading');

const charDetailHtml = detailHtml
  .replace('/person/1', '/character/1')
  .replace('人物名', '角色名')
  .replace('人物别名', '角色别名');
const domCharDetail = createDomFrom(charDetailHtml, 'https://bgm.tv/character/1', null, null, 'kanakwi');
const charDetailDoc = domCharDetail.window.document;
assert.ok(charDetailDoc.documentElement.classList.contains('bgm-idx-ready'), 'character detail adds ready class');
const charDetailStar = charDetailDoc.querySelector('#headerSubject h1.nameSingle .bgm-idx-star-btn.bgm-idx-crt-star');
assert.ok(charDetailStar, 'character detail star capsule exists');
assert.equal(charDetailStar.previousElementSibling.tagName, 'SMALL', 'character detail star after alias');

const domDrag = createDomFrom(personFixture, 'https://bgm.tv/index/72490?cat=person', null, null, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 400));
const dragDoc = domDrag.window.document;
const dragItem = dragDoc.getElementById('item_person1');
function firePointer(type, x, y, target) {
  const e = new domDrag.window.Event(type, { bubbles: true, cancelable: true });
  e.clientX = x;
  e.clientY = y;
  e.pointerId = 1;
  e.pointerType = 'mouse';
  e.button = 0;
  (target || dragDoc).dispatchEvent(e);
}
firePointer('pointerdown', 10, 10, dragItem);
firePointer('pointerup', 10, 10);
assert.equal(dragDoc.querySelector('.bgm-idx-person-ghost'), null, 'plain click creates no ghost card');
firePointer('pointerdown', 10, 10, dragItem);
firePointer('pointermove', 40, 40);
assert.equal(dragDoc.querySelector('.bgm-idx-person-ghost'), null, 'no ghost clone during drag');
assert.ok(dragItem.style.transform.indexOf('translate(') === 0, 'original card follows pointer via transform');
assert.ok(dragItem.classList.contains('is-dragging'), 'original card marked dragging');
firePointer('pointerup', 40, 40);
assert.equal(dragItem.style.transform, '', 'transform cleared after drop');
assert.ok(!dragItem.classList.contains('is-dragging'), 'dragging class cleared after drop');
domDrag.window.__BGM_IDX_READER_DESTROY__();

const staleCloud = { folders: [], assign: {}, savedAt: 1 };
const freshLocal = { folders: [{ id: 'f1', name: '季度追番表', desc: '记录' }], assign: { '1': 'f1' }, savedAt: Date.now() };
const staleCloudHtml = userIndexHtml.replace('window.__cloud = {};', 'window.__cloud = {"bgm-index-reader:user-index":' + JSON.stringify(JSON.stringify(staleCloud)) + '};');
const domStale = createDomFrom(staleCloudHtml, 'https://bgm.tv/user/kanakwi/index', null, null, 'kanakwi', false, { 'bgm-index-reader:user-index:v1': JSON.stringify(freshLocal) });
await new Promise((resolve) => setTimeout(resolve, 300));
const staleDoc = domStale.window.document;
assert.equal(staleDoc.querySelectorAll('.bgm-idx-ui-folder-card').length, 1, 'fresh local folder kept over stale cloud');
assert.ok(staleDoc.querySelector('.bgm-idx-ui-folder-card-name').textContent.includes('季度追番表'), 'fresh local folder name');
staleDoc.querySelector('.bgm-idx-ui-folder-card').click();
assert.ok(!staleDoc.getElementById('item_1').hidden, 'fresh local assign kept item in folder');
assert.equal(staleDoc.getElementById('item_2').hidden, true, 'unassigned item hidden in folder view');
const migrated = JSON.parse(domStale.window.__cloud['bgm-index-reader:user-index']);
assert.ok(migrated && migrated.savedAt > 1, 'fresh local data migrated to cloud');
domStale.window.__BGM_IDX_READER_DESTROY__();

const mixedWallHtml = '<!DOCTYPE html><html><body><div id="columnSubjectBrowserA"><div class="grp_box clearit"><a href="/user/kanakwi" class="avatar"><img src="x"></a></div><div class="browserCrtList">'
  + '<div id="item_character100857" class="light_even clearit"><a href="/character/100857" class="avatar"><img src="x"></a><div><h3><a href="/character/100857" class="l">角色名</a></h3></div></div>'
  + '<div id="item_person1" class="light_even clearit"><a href="/person/1" class="avatar"><img src="x"></a><div><h3><a href="/person/1" class="l">人物名</a></h3></div></div>'
  + '</div></div></body></html>';
const domMixedWall = createDomFrom(mixedWallHtml, 'https://bgm.tv/index/999', null, null, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 400));
const mixedWallDoc = domMixedWall.window.document;
const mixedWallCrt = mixedWallDoc.querySelector('.browserCrtList');
assert.ok(mixedWallDoc.getElementById('bgm-idx-toolbar'), 'mixed wall character toolbar');
assert.ok(mixedWallDoc.getElementById('bgm-idx-person-toolbar'), 'mixed wall person toolbar');
assert.ok(mixedWallCrt.classList.contains('bgm-idx-crt-on'), 'mixed wall character layout on');
assert.ok(mixedWallCrt.classList.contains('bgm-idx-person-on'), 'mixed wall person layout on');
assert.ok(mixedWallDoc.querySelector('.bgm-idx-person-list'), 'mixed wall person list wrapped');
const mixedPersonView = mixedWallDoc.getElementById('bgm-idx-prsn-view');
assert.ok(mixedPersonView, 'mixed wall person view control');
change(domMixedWall.window, mixedPersonView, 'cover');
assert.equal(mixedWallCrt.dataset.bgmPrsnView, 'cover', 'mixed wall person cover switch');
domMixedWall.window.__BGM_IDX_READER_DESTROY__();

const mobileSortFixture = fixture
  .replace('</body>', '<form id="ModifyRelatedForm" action="/index/103991/modify_related"></form><script>window.PointerEvent = window.MouseEvent;</script></body>');
const domSortTouch = createDomFrom(mobileSortFixture, 'https://bgm.tv/index/103991', null, null, 'kanakwi', false, null, true);
await new Promise((resolve) => setTimeout(resolve, 400));
const sortTouchDoc = domSortTouch.window.document;
const sortTouchBtn = sortTouchDoc.getElementById('bgm-idx-subject-sort');
assert.ok(sortTouchBtn && !sortTouchBtn.hidden, 'mobile batch sort button visible');
sortTouchBtn.click();
assert.ok(!sortTouchDoc.getElementById('bgm-idx-subject-sortbar').hidden, 'mobile batch sort bar opens');
const sortFirstLi = sortTouchDoc.querySelector('#browserItemList > li.item');
function fireSortPointer(type, x, y, target) {
  const e = new domSortTouch.window.Event(type, { bubbles: true, cancelable: true });
  e.clientX = x;
  e.clientY = y;
  e.pointerId = 1;
  e.pointerType = 'touch';
  e.button = 0;
  (target || sortTouchDoc).dispatchEvent(e);
}
fireSortPointer('pointerdown', 10, 10, sortFirstLi);
await new Promise((resolve) => setTimeout(resolve, 450));
assert.ok(sortFirstLi.classList.contains('is-subj-dragging'), 'long press starts touch sort drag');
fireSortPointer('pointermove', 10, 200);
assert.ok(sortFirstLi.style.transform.indexOf('translate(') === 0, 'touch sort moves original card via transform');
assert.equal(sortTouchDoc.querySelector('.bgm-idx-subj-ghost'), null, 'touch sort uses no ghost');
fireSortPointer('pointerup', 10, 200);
assert.ok(!sortFirstLi.classList.contains('is-subj-dragging'), 'touch sort drag class removed after drop');
assert.equal(sortFirstLi.style.transform, '', 'touch sort transform cleared after drop');
domSortTouch.window.__BGM_IDX_READER_DESTROY__();

const twoWallHtml = '<!DOCTYPE html><html><body><div id="columnSubjectBrowserA"><div class="grp_box clearit"><a href="/user/kanakwi" class="avatar"><img src="x"></a></div>'
  + '<div class="browserCrtList" id="charWall"><div id="item_character100857" class="light_even clearit"><a href="/character/100857" class="avatar"><img src="x"></a><div><h3><a href="/character/100857" class="l">角色名</a></h3></div></div></div>'
  + '<div class="browserCrtList" id="personWall"><div id="item_person1" class="light_even clearit"><a href="/person/1" class="avatar"><img src="x"></a><div><h3><a href="/person/1" class="l">人物名</a></h3></div></div></div>'
  + '</div></body></html>';
const domTwoWall = createDomFrom(twoWallHtml, 'https://bgm.tv/index/999', null, null, 'kanakwi');
await new Promise((resolve) => setTimeout(resolve, 400));
const twoWallDoc = domTwoWall.window.document;
const charWall = twoWallDoc.getElementById('charWall');
const personWall = twoWallDoc.getElementById('personWall');
assert.ok(twoWallDoc.getElementById('bgm-idx-crt-view'), 'two wall character toolbar');
assert.ok(twoWallDoc.getElementById('bgm-idx-person-toolbar'), 'two wall person toolbar');
assert.ok(charWall.classList.contains('bgm-idx-crt-on'), 'two wall char layout on');
assert.ok(personWall.classList.contains('bgm-idx-person-on'), 'two wall person layout on');
assert.ok(personWall.querySelector('.bgm-idx-person-list'), 'two wall person list wrapped');
assert.ok(typeof domTwoWall.window.__BGM_IDX_READER_DESTROY__ === 'function', 'two wall destroy available');
domTwoWall.window.__BGM_IDX_READER_DESTROY__();

console.log('all tests passed');