'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1, 'expected one inline script');
const script = scripts[0][1];
const coreSource = script.split('/* CORE_START */')[1].split('/* CORE_END */')[0];
const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(`${coreSource}\nthis.HP12CCore = HP12CCore; this.helpers = { solveTvm, calculateNpv, calculateIrr, computeStatistics, parseHpDate, days360 };`, sandbox);
const { HP12CCore, helpers } = sandbox;

const layoutSandbox = { console };
vm.createContext(layoutSandbox);
vm.runInContext(`${script}\nthis.KEY_ROWS = KEY_ROWS; this.shortcutForKey = shortcutForKey;`, layoutSandbox);
const { KEY_ROWS, shortcutForKey } = layoutSandbox;

function approx(actual, expected, tolerance = 1e-6, message = '') {
  assert.ok(Number.isFinite(actual), `${message}: actual value is not finite: ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: expected ${expected}, got ${actual}`);
}

function seq(core, keys) {
  for (const key of keys) core.press(key);
}

function type(core, value) { core.enterNumber(value); }

function freshWithFin() {
  const core = new HP12CCore();
  seq(core, ['f', 'swap']);
  return core;
}

test('HTML is self-contained and has unique element IDs', () => {
  assert.equal(/<script\s+[^>]*src\s*=/i.test(html), false, 'external script found');
  assert.equal(/<link\s+[^>]*stylesheet/i.test(html), false, 'external stylesheet found');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate HTML IDs');
  for (const id of ['keyboard', 'displayValue', 'panel-stack', 'panel-tvm', 'panel-cashflow', 'panel-stats', 'panel-date', 'helpDialog']) {
    assert.ok(ids.includes(id), `missing #${id}`);
  }
});

test('complete inline JavaScript parses', () => {
  assert.doesNotThrow(() => new Function(script));
});

test('keyboard matches the classic HP 12C four-row by ten-column matrix', () => {
  const expectedIds = [
    ['n', 'i', 'pv', 'pmt', 'fv', 'chs', '7', '8', '9', 'div'],
    ['yx', 'inv', 'pctT', 'deltaPct', 'pct', 'eex', '4', '5', '6', 'mul'],
    ['rs', 'sst', 'rdown', 'swap', 'clx', 'enter', '1', '2', '3', 'sub'],
    ['on', 'f', 'g', 'sto', 'rcl', null, '0', 'dot', 'sumPlus', 'add']
  ];
  const actualIds = KEY_ROWS.map(row => row.map(key => key ? key.id : null));
  assert.deepEqual(JSON.parse(JSON.stringify(actualIds)), expectedIds);
  assert.ok(KEY_ROWS.every(row => row.length === 10));
  const keys = KEY_ROWS.flat().filter(Boolean);
  assert.equal(keys.length, 39);
  assert.equal(new Set(keys.map(key => key.id)).size, 39);
  assert.equal(keys.some(key => key.id === 'sumMinus'), false, 'Sigma minus must not be a separate key');
  assert.equal(KEY_ROWS[2][5].rowSpan, 2, 'ENTER spans rows three and four');
  assert.equal(KEY_ROWS[3][5], null, 'the second ENTER grid cell remains occupied');
  assert.equal(KEY_ROWS[1][0].group, 'BOND');
  assert.equal(KEY_ROWS[1][0].groupSpan, 2);
  assert.equal(KEY_ROWS[1][2].group, 'DEPRECIATION');
  assert.equal(KEY_ROWS[1][2].groupSpan, 3);
  assert.equal(KEY_ROWS[2][1].group, 'CLEAR');
  assert.equal(KEY_ROWS[2][1].groupSpan, 5);
  assert.match(html, /grid-template-columns:\s*repeat\(10, minmax\(0, 1fr\)\)/);
  assert.match(html, /\.key-cell\.enter-cell \.key/);
});

test('gold and blue keyboard labels match the classic HP 12C', () => {
  const expectedF = [
    ['AMORT', 'INT', 'NPV', 'RND', 'IRR', null, null, null, null, null],
    ['PRICE', 'YTM', 'SL', 'SOYD', 'DB', null, null, null, null, null],
    ['P/R', 'Σ', 'PRGM', 'FIN', 'REG', 'PREFIX', null, null, null, null],
    [null, null, null, null, null, null, null, null, null, null]
  ];
  const expectedG = [
    ['12×', '12÷', 'CFo', 'CFj', 'Nj', 'DATE', 'BEG', 'END', 'MEM', null],
    ['√x', 'eˣ', 'LN', 'FRAC', 'INTG', 'ΔDYS', 'D.MY', 'M.DY', 'x̄w', null],
    ['PSE', 'BST', 'GTO', 'x≤y', 'x=0', 'LSTx', 'x̂,r', 'ŷ,r', 'n!', null],
    [null, null, null, null, null, null, 'x̄', 's', 'Σ−', null]
  ];
  const actualF = KEY_ROWS.map(row => row.map(key => key ? (key.f || null) : null));
  const actualG = KEY_ROWS.map(row => row.map(key => key ? (key.g || null) : null));
  assert.deepEqual(JSON.parse(JSON.stringify(actualF)), expectedF);
  assert.deepEqual(JSON.parse(JSON.stringify(actualG)), expectedG);
});

test('shift dispatch uses the corrected MEM and programming key assignments', () => {
  const cases = [
    [['g', '9'], 'MEM'],
    [['f', 'rs'], 'P/R'],
    [['g', 'rs'], 'PSE'],
    [['g', 'sst'], 'BST'],
    [['g', 'rdown'], 'GTO'],
    [['f', 'rdown'], 'CLEAR PRGM']
  ];
  for (const [sequence, label] of cases) {
    const core = new HP12CCore();
    seq(core, sequence);
    assert.ok(core.state.lastMessage.includes(label), `${sequence.join(' ')} produced: ${core.state.lastMessage}`);
  }
  const decimals = new HP12CCore();
  seq(decimals, ['f', '9']);
  assert.equal(decimals.state.decimals, 9);
  assert.ok(decimals.state.lastMessage.includes('Dezimalstellen'));
});

test('physical keyboard shortcuts are centralized and case-insensitive', () => {
  const cases = [
    ['0', '0'], ['9', '9'], ['.', 'dot'], [',', 'dot'], ['Enter', 'enter'],
    ['+', 'add'], ['-', 'sub'], ['*', 'mul'], ['x', 'mul'], ['X', 'mul'], ['/', 'div'],
    ['Backspace', 'backspace'], ['Escape', 'clx'], ['Delete', 'clx'],
    ['F', 'f'], ['G', 'g'], ['H', 'chs'], ['C', 'clx'], ['S', 'sto'], ['R', 'rcl'],
    ['E', 'eex'], ['Q', 'rdown'], ['W', 'swap'], ['N', 'n'], ['I', 'i'],
    ['P', 'pv'], ['M', 'pmt'], ['V', 'fv'], ['a', 'sumPlus'], ['A', 'sumPlus'],
    ['o', 'on'], ['O', 'on']
  ];
  for (const [key, expected] of cases) assert.equal(shortcutForKey(key), expected, `shortcut ${key}`);
  assert.equal(shortcutForKey('?'), null);
  assert.equal(shortcutForKey(''), null);
  assert.equal(shortcutForKey(null), null);
});

test('workbench tabs and calculator keyboard have accessible semantics', () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]));
  const tabTags = [...html.matchAll(/<button\b[^>]*class="tab[^"]*"[^>]*>/g)].map(match => match[0]);
  assert.equal(tabTags.length, 5);
  for (const tag of tabTags) {
    assert.match(tag, /role="tab"/);
    assert.match(tag, /aria-selected="(?:true|false)"/);
    assert.match(tag, /tabindex="(?:0|-1)"/);
    const id = tag.match(/\sid="([^"]+)"/);
    const controls = tag.match(/aria-controls="([^"]+)"/);
    assert.ok(id && ids.has(id[1]), 'tab ID must be unique and present');
    assert.ok(controls && ids.has(controls[1]), 'aria-controls must reference an existing panel');
  }
  const panelTags = [...html.matchAll(/<section\b[^>]*class="panel"[^>]*>/g)].map(match => match[0]);
  assert.equal(panelTags.length, 5);
  for (const tag of panelTags) {
    assert.match(tag, /role="tabpanel"/);
    const labelledBy = tag.match(/aria-labelledby="([^"]+)"/);
    assert.ok(labelledBy && ids.has(labelledBy[1]), 'aria-labelledby must reference an existing tab');
  }
  assert.match(html, /<div class="tabs" role="tablist"/);
  assert.match(html, /id="keyboard" role="group"/);
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
    assert.ok(script.includes(`event.key === '${key}'`), `missing tab keyboard handling for ${key}`);
  }
});

test('switchTab updates selection, panels, tabindex and optional focus', () => {
  const match = script.match(/    function switchTab\(name, focusTab = false\) \{[\s\S]*?\n    \}/);
  assert.ok(match, 'switchTab source not found');
  const makeClassList = initial => {
    const values = new Set(initial);
    return {
      toggle(name, force) { if (force) values.add(name); else values.delete(name); },
      contains(name) { return values.has(name); }
    };
  };
  const names = ['stack', 'tvm', 'cashflow', 'stats', 'date'];
  const tabs = names.map(name => ({
    dataset: { tab: name },
    classList: makeClassList(name === 'stack' ? ['active'] : []),
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = String(value); },
    tabIndex: name === 'stack' ? 0 : -1,
    focused: false,
    focus() { this.focused = true; }
  }));
  const panels = names.map(name => ({ id: `panel-${name}`, hidden: name !== 'stack' }));
  const document = {
    querySelectorAll(selector) {
      if (selector === '.tab') return tabs;
      if (selector === '.panel') return panels;
      throw new Error(`Unexpected selector: ${selector}`);
    }
  };
  const context = { document, activeTab: 'stack' };
  vm.createContext(context);
  vm.runInContext(`${match[0]}\nthis.switchTab = switchTab;`, context);
  context.switchTab('stats', true);
  assert.equal(context.activeTab, 'stats');
  for (const tab of tabs) {
    const selected = tab.dataset.tab === 'stats';
    assert.equal(tab.attributes['aria-selected'], String(selected));
    assert.equal(tab.tabIndex, selected ? 0 : -1);
    assert.equal(tab.classList.contains('active'), selected);
    assert.equal(tab.focused, selected);
  }
  for (const panel of panels) assert.equal(panel.hidden, panel.id !== 'panel-stats');
  context.switchTab('tvm');
  assert.equal(context.activeTab, 'tvm');
  assert.equal(tabs.find(tab => tab.dataset.tab === 'tvm').focused, false);
  context.switchTab('missing', true);
  assert.equal(context.activeTab, 'tvm');
  assert.equal(tabs.find(tab => tab.dataset.tab === 'tvm').attributes['aria-selected'], 'true');
});

test('keyboard construction preserves grid placement and exposes toggle states', () => {
  const match = script.match(/    function buildKeyboard\(\) \{[\s\S]*?\n    \}/);
  assert.ok(match, 'buildKeyboard source not found');
  class FakeElement {
    constructor(tagName) {
      this.tagName = tagName;
      this.dataset = {};
      this.children = [];
      this.attributes = {};
      this.className = '';
      this.textContent = '';
      this.style = { setProperty: (name, value) => { this.style[name] = value; } };
    }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    appendChild(child) { this.children.push(child); return child; }
  }
  const document = {
    createElement: tag => new FakeElement(tag),
    createDocumentFragment: () => new FakeElement('#fragment')
  };
  const keyboard = new FakeElement('div');
  const context = { document, elements: { keyboard }, KEY_ROWS };
  vm.createContext(context);
  vm.runInContext(`${match[0]}\nthis.buildKeyboard = buildKeyboard;`, context);
  context.buildKeyboard();
  assert.equal(keyboard.children.length, 1);
  const fragment = keyboard.children[0];
  const cells = fragment.children;
  assert.equal(cells.length, 39);
  const buttons = [];
  const visit = node => {
    if (node.dataset.key) buttons.push(node);
    node.children.forEach(visit);
  };
  visit(fragment);
  assert.equal(buttons.length, 39);
  const byId = new Map(buttons.map(button => [button.dataset.key, button]));
  assert.equal(byId.has('sumMinus'), false);
  for (const id of ['f', 'g', 'on']) assert.equal(byId.get(id).attributes['aria-pressed'], 'false');
  assert.equal(byId.get('n').attributes['aria-pressed'], undefined);
  const enterCell = cells.find(cell => cell.dataset.keyCell === 'enter');
  assert.equal(enterCell.style.gridColumn, '6');
  assert.equal(enterCell.style.gridRow, '3 / span 2');
  assert.match(enterCell.className, /enter-cell/);
  assert.equal(enterCell.children[0].textContent, 'PREFIX');
  assert.equal(enterCell.children[0].attributes['aria-hidden'], 'true');
  assert.match(byId.get('enter').attributes['aria-label'], /Gold PREFIX, Blau LSTx/);
  const bondCell = cells.find(cell => cell.dataset.keyCell === 'yx');
  assert.equal(bondCell.dataset.group, 'BOND');
  assert.equal(bondCell.style['--group-width'], 'calc(200% + 6px)');
  assert.match(script, /button\.classList\.toggle\('shift-active', active\)/);
  assert.match(script, /button\.setAttribute\('aria-pressed', String\(active\)\)/);
  assert.match(script, /if \(key === 'on'\) button\.setAttribute\('aria-pressed', String\(state\.power\)\)/);
});

test('RPN: 2 ENTER 3 + drops the stack to 5', () => {
  const core = new HP12CCore();
  seq(core, ['2', 'enter', '3', 'add']);
  approx(core.state.stack.X, 5);
  approx(core.state.stack.Y, 0);
  approx(core.state.stack.Z, 0);
  approx(core.state.stack.T, 0);
});

test('RPN: ENTER duplicates X and the next entry replaces X only', () => {
  const core = new HP12CCore();
  core.typeString('42');
  core.press('enter');
  approx(core.state.stack.X, 42);
  approx(core.state.stack.Y, 42);
  core.typeString('8');
  approx(core.state.stack.X, 8);
  approx(core.state.stack.Y, 42);
});

test('RPN: chained calculations lift and drop correctly', () => {
  const core = new HP12CCore();
  core.typeString('2'); core.press('enter'); core.typeString('3'); core.press('add');
  core.typeString('4'); core.press('mul');
  approx(core.state.stack.X, 20);
  const second = new HP12CCore();
  second.typeString('10'); second.press('enter'); second.typeString('5'); second.press('add');
  second.typeString('2'); second.press('enter'); second.typeString('1'); second.press('add'); second.press('div');
  approx(second.state.stack.X, 5);
});

test('RPN: roll down and x exchange preserve all four levels', () => {
  const core = new HP12CCore();
  core.state.stack = { X: 1, Y: 2, Z: 3, T: 4 };
  core.press('rdown');
  assert.deepEqual(JSON.parse(JSON.stringify(core.state.stack)), { X: 2, Y: 3, Z: 4, T: 1 });
  core.press('swap');
  assert.deepEqual(JSON.parse(JSON.stringify(core.state.stack)), { X: 3, Y: 2, Z: 4, T: 1 });
});

test('LAST X recalls the previous X value', () => {
  const core = new HP12CCore();
  seq(core, ['2', 'enter', '3', 'add']);
  approx(core.state.lastX, 3);
  seq(core, ['g', 'enter']);
  approx(core.state.stack.X, 3);
});

test('CHS, backspace and CLx edit entry without algebraic equals', () => {
  const core = new HP12CCore();
  core.typeString('123');
  core.press('backspace');
  approx(core.getX(), 12);
  core.press('chs');
  approx(core.getX(), -12);
  core.press('clx');
  approx(core.state.stack.X, 0);
  assert.equal(core.state.entering, false);
});

test('EEX supports positive and negative exponents', () => {
  const core = new HP12CCore();
  core.typeString('2e6');
  approx(core.getX(), 2000000);
  core.press('enter');
  core.typeString('2e-3');
  core.press('mul');
  approx(core.state.stack.X, 4000);
  const small = new HP12CCore();
  small.enterNumber(-1e-7);
  approx(small.getX(), -1e-7, 1e-15);
});

test('percentage functions use Y as base or total', () => {
  const percent = new HP12CCore();
  percent.typeString('200'); percent.press('enter'); percent.typeString('15'); percent.press('pct');
  approx(percent.state.stack.X, 30);
  const delta = new HP12CCore();
  delta.typeString('100'); delta.press('enter'); delta.typeString('125'); delta.press('deltaPct');
  approx(delta.state.stack.X, 25);
  const total = new HP12CCore();
  total.typeString('200'); total.press('enter'); total.typeString('50'); total.press('pctT');
  approx(total.state.stack.X, 25);
});

test('math functions cover roots, powers, logs and factorial', () => {
  const core = new HP12CCore();
  core.typeString('2'); core.press('enter'); core.typeString('10'); core.press('yx');
  approx(core.state.stack.X, 1024);
  seq(core, ['g', 'yx']);
  approx(core.state.stack.X, 32);
  core.typeString('5'); seq(core, ['g', '3']);
  approx(core.state.stack.X, 120);
  core.typeString('1'); seq(core, ['g', 'pctT']);
  approx(core.state.stack.X, 0);
});

test('STO, RCL and register arithmetic work for R0–R9 and TVM', () => {
  const core = new HP12CCore();
  core.typeString('12'); seq(core, ['sto', '0']);
  approx(core.state.storage[0], 12);
  core.typeString('3'); seq(core, ['sto', 'add', '0']);
  approx(core.state.storage[0], 15);
  core.clearX(); seq(core, ['rcl', '0']);
  approx(core.state.stack.X, 15);
  core.typeString('360'); seq(core, ['sto', 'n']);
  approx(core.state.fin.n, 360);
  core.clearX(); seq(core, ['rcl', 'n']);
  approx(core.state.stack.X, 360);
});

test('TVM: mortgage PMT matches the HP example', () => {
  const core = freshWithFin();
  seq(core, ['g', '8']);
  type(core, 360); core.press('n');
  type(core, 0.5); core.press('i');
  type(core, 250000); core.press('pv');
  type(core, 0); core.press('fv');
  core.press('pmt');
  approx(core.state.fin.PMT, -1498.8763128818923, 1e-7, 'PMT');
  assert.equal(core.state.error, null);
});

test('TVM: BEGIN-mode PV matches HP manual example 1', () => {
  const core = freshWithFin();
  seq(core, ['g', '7']);
  type(core, 48); core.press('n');
  type(core, 0.5); core.press('i');
  type(core, 500); core.press('pmt');
  type(core, 0); core.press('fv');
  core.press('pv');
  approx(core.state.fin.PV, -21396.609685869695, 1e-6, 'PV');
});

test('TVM: compound FV matches HP manual example 2', () => {
  const core = freshWithFin();
  type(core, 28); core.press('n');
  type(core, 5.35 / 2); core.press('i');
  type(core, -5000); core.press('pv');
  type(core, 0); core.press('pmt');
  core.press('fv');
  approx(core.state.fin.FV, 10470.849732339873, 1e-6, 'FV');
});

test('TVM: iterative n and i solutions recover 5 periods and 8 percent', () => {
  const nCore = freshWithFin();
  type(nCore, 8); nCore.press('i');
  type(nCore, -1000); nCore.press('pv');
  type(nCore, 0); nCore.press('pmt');
  type(nCore, 1469.3280768); nCore.press('fv');
  nCore.press('n');
  approx(nCore.state.fin.n, 5, 1e-6, 'n');
  const iCore = freshWithFin();
  type(iCore, 5); iCore.press('n');
  type(iCore, -1000); iCore.press('pv');
  type(iCore, 0); iCore.press('pmt');
  type(iCore, 1469.3280768); iCore.press('fv');
  iCore.press('i');
  approx(iCore.state.fin.i, 8, 1e-6, 'i');
});

test('TVM: monthly shortcuts store n and i', () => {
  const core = freshWithFin();
  type(core, 30); seq(core, ['g', 'n']);
  type(core, 6); seq(core, ['g', 'i']);
  approx(core.state.fin.n, 360);
  approx(core.state.fin.i, 0.5);
});

test('simple interest provides 30/360 and actual/365 values', () => {
  const core = freshWithFin();
  type(core, 100); core.press('n');
  type(core, 5); core.press('i');
  type(core, -1000); core.press('pv');
  seq(core, ['f', 'i']);
  approx(core.state.simpleInterest.interest360, 1000 * 0.05 * 100 / 360);
  approx(core.state.simpleInterest.interest365, 1000 * 0.05 * 100 / 365);
});

test('AMORT updates interest, principal, balance and cumulative n', () => {
  const core = freshWithFin();
  type(core, 360); core.press('n');
  type(core, 0.5); core.press('i');
  type(core, 250000); core.press('pv');
  core.press('pmt');
  type(core, 12); seq(core, ['f', 'n']);
  approx(core.state.amort.interest, -14916.50, 0.02, 'interest');
  approx(core.state.amort.balance, 246929.94, 0.02, 'balance');
  approx(core.state.fin.n, 12);
  core.press('swap');
  approx(core.state.stack.X, core.state.amort.principal);
  core.press('rdown');
  approx(core.state.stack.X, core.state.amort.balance);
});

test('NPV handles grouped Nj cash flows and delayed receipts', () => {
  approx(helpers.calculateNpv(10, -1000, [{ amount: 0, n: 2 }, { amount: 1500, n: 1 }]), 126.97220135236626, 1e-8);
  approx(helpers.calculateNpv(10, -1000, [{ amount: 500, n: 2 }]), -132.2314049586777, 1e-8);
});

test('IRR solves the manual-style delayed cash flow', () => {
  approx(helpers.calculateIrr(-1000, [{ amount: 0, n: 2 }, { amount: 1500, n: 1 }]), 14.47142425533318, 1e-7);
});

test('IRR rejects cash flows without mixed signs', () => {
  const core = new HP12CCore();
  core.state.cf0Set = true;
  core.state.cf0 = 1000;
  core.state.cashFlows = [{ amount: 500, n: 1 }];
  seq(core, ['f', 'fv']);
  assert.equal(core.state.error.code, 3);
});

test('cash flow entry supports CF0, CFj and Nj with limits', () => {
  const core = new HP12CCore();
  type(core, -1000); seq(core, ['g', 'pv']);
  type(core, 250); seq(core, ['g', 'pmt']);
  type(core, 4); seq(core, ['g', 'fv']);
  assert.equal(core.state.cf0, -1000);
  assert.deepEqual(JSON.parse(JSON.stringify(core.state.cashFlows)), [{ amount: 250, n: 4 }]);
  type(core, 0); seq(core, ['g', 'fv']);
  assert.equal(core.state.error.code, 4);
});

test('statistics: mean and sample standard deviation match reference data', () => {
  const core = new HP12CCore();
  for (const value of [2, 4, 4, 4, 5, 5, 7, 9]) { type(core, value); core.press('sumPlus'); }
  seq(core, ['g', '0']);
  approx(core.state.stack.X, 5);
  const sd = new HP12CCore();
  for (const value of [2, 4, 4, 4, 5, 5, 7, 9]) { type(sd, value); sd.press('sumPlus'); }
  seq(sd, ['g', 'dot']);
  approx(sd.state.stack.X, 2.138089935299395, 1e-12);
});

test('statistics: g Sigma plus removes the latest point', () => {
  const core = new HP12CCore();
  for (const value of [2, 4, 9]) { type(core, value); core.press('sumPlus'); }
  seq(core, ['g', 'sumPlus']);
  assert.equal(core.state.stats.length, 2);
  seq(core, ['g', '0']);
  approx(core.state.stack.X, 3);
});

test('statistics: two-variable regression predicts y and correlation r', () => {
  const core = new HP12CCore();
  for (const x of [1, 2, 3]) {
    type(core, 2 * x + 1); core.press('enter'); type(core, x); core.press('sumPlus');
  }
  assert.ok(core.state.stats.every(point => point.paired));
  type(core, 4); seq(core, ['g', '2']);
  approx(core.state.stack.X, 9, 1e-10);
  core.press('swap');
  approx(core.state.stack.X, 1, 1e-10);
});

test('statistics: weighted mean uses item ENTER weight Sigma plus', () => {
  const core = new HP12CCore();
  type(core, 10); core.press('enter'); type(core, 1); core.press('sumPlus');
  type(core, 20); core.press('enter'); type(core, 3); core.press('sumPlus');
  seq(core, ['g', '6']);
  approx(core.state.stack.X, 17.5);
});

test('dates: actual and 30/360 difference match the HP manual', () => {
  const core = new HP12CCore();
  core.setDateDifferenceISO('2004-06-03', '2005-10-14');
  assert.equal(core.state.error, null);
  approx(core.state.lastDays.actual, 498);
  approx(core.state.lastDays.basis360, 491);
  core.press('swap');
  approx(core.state.stack.X, 491);
  core.press('swap');
  approx(core.state.stack.X, 498);
});

test('dates: DATE offset returns the correct date and weekday', () => {
  const core = new HP12CCore();
  core.setDateOffsetISO('2004-05-14', 120);
  assert.equal(core.state.error, null);
  assert.equal(core.state.lastDate.year, 2004);
  assert.equal(core.state.lastDate.month, 9);
  assert.equal(core.state.lastDate.day, 11);
  assert.equal(core.state.lastDate.weekday, 6);
  assert.equal(core.displayText(), '11.09.2004 6');
});

test('dates: M.DY mode and invalid dates are handled', () => {
  const core = new HP12CCore();
  seq(core, ['g', '5']);
  core.setDateDifferenceISO('2026-03-15', '2026-11-26');
  approx(core.state.lastDays.actual, 256);
  approx(core.state.lastDays.basis360, 251);
  const invalid = new HP12CCore();
  invalid.setDateOffsetISO('2026-02-31', 1);
  assert.equal(invalid.state.error.code, 8);
});

test('display formatting supports decimal places and scientific mode', () => {
  const core = new HP12CCore();
  core.state.stack.X = 1.23456;
  seq(core, ['f', '4']);
  assert.equal(core.displayText(), '1.2346');
  seq(core, ['f', 'dot']);
  assert.match(core.displayText(), /e/);
});

test('power off preserves registers and serialization restores state', () => {
  const core = new HP12CCore();
  core.state.fin.PV = 12345;
  core.press('on');
  assert.equal(core.state.power, false);
  assert.equal(core.displayText(), '');
  core.press('on');
  const restored = new HP12CCore();
  restored.loadPersistent(core.serialize());
  approx(restored.state.fin.PV, 12345);
  assert.equal(restored.state.power, true);
});

test('division by zero and invalid TVM signs produce calculator errors', () => {
  const core = new HP12CCore();
  seq(core, ['1', 'enter', '0', 'div']);
  assert.equal(core.state.error.code, 0);
  const tvm = freshWithFin();
  type(tvm, 10); tvm.press('n');
  type(tvm, 5); tvm.press('i');
  type(tvm, 1000); tvm.press('pv');
  type(tvm, 1000); tvm.press('pmt');
  type(tvm, 1000); tvm.press('fv');
  tvm.press('i');
  assert.equal(tvm.state.error.code, 5);
});
