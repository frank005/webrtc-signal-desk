const INTERNAL_URL = 'chrome://webrtc-internals/';
const attached = new Set();
const liveStats = new Map();

function isInternals(tab) { return Boolean(tab?.url?.startsWith(INTERNAL_URL)); }
function isWebPage(tab) { return Boolean(tab?.url?.startsWith('http://') || tab?.url?.startsWith('https://')); }

async function updateAction() {
  // The popup performs page eligibility checks. Keeping the action enabled avoids
  // relying on action enable/disable APIs that vary across Chrome versions.
}

async function activeInternalsTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return isInternals(tab) ? tab : null;
}

async function sendDebugger(tabId, method, params = {}) {
  const target = { tabId };
  if (!attached.has(tabId)) {
    await chrome.debugger.attach(target, '1.3');
    attached.add(tabId);
  }
  return chrome.debugger.sendCommand(target, method, params);
}

async function evaluate(tabId, expression) {
  const result = await sendDebugger(tabId, 'Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
    userGesture: false
  });
  if (result?.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Page evaluation failed');
  return result?.result?.value;
}

async function collect(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!isInternals(tab)) throw new Error('Open chrome://webrtc-internals/ in the active tab first.');
  const payload = await evaluate(tabId, `(() => {
    const safe = (value) => value == null ? '' : String(value);
    const text = document.body?.innerText || '';
    const rows = [...document.querySelectorAll('table tr')].map(row => [...row.querySelectorAll('th,td')].map(cell => safe(cell.innerText).trim()).filter(Boolean)).filter(r => r.length);
    const headings = [...document.querySelectorAll('h1,h2,h3,h4,.peer-connection-header,.stats-header')].map(x => safe(x.innerText).trim()).filter(Boolean);
    const select = document.querySelector('select');
    const selected = select ? { value: select.value, label: select.selectedOptions?.[0]?.textContent?.trim() || '' } : null;
    const stats = [...document.querySelectorAll('stats-report, .stats-report, [class*="stats"]')].slice(0, 100).map(x => safe(x.innerText).trim()).filter(Boolean);
    return { title: document.title, text: text.slice(0, 300000), rows: rows.slice(0, 500), headings, selected, stats };
  })()`);
  return { tabId, tabTitle: tab.title || 'WebRTC internals', url: tab.url, capturedAt: Date.now(), ...payload };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'inject-current') {
    chrome.scripting.executeScript({ target: { tabId: message.tabId, allFrames: true }, files: ['page-hook.js'], world: 'MAIN' })
      .then(() => chrome.scripting.executeScript({ target: { tabId: message.tabId, allFrames: true }, files: ['bridge.js'], world: 'ISOLATED' }))
      .then(() => sendResponse({ ok: true }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'page-event') {
    if (sender.tab?.id != null && (message.payload?.type === 'stats' || message.payload?.type === 'ready' || message.payload?.type === 'connection')) {
      const previous = liveStats.get(sender.tab.id) || { connections: {} };
      previous.ready = true;
      if (message.payload.type === 'stats') previous.connections[message.payload.connectionId] = message.payload;
      if (message.payload.type === 'connection' && !previous.connections[message.payload.connectionId]) previous.connections[message.payload.connectionId] = { connectionId: message.payload.connectionId, stats: [] };
      previous.tabId = sender.tab.id; previous.tabTitle = sender.tab.title || 'Web page'; previous.url = sender.tab.url; previous.capturedAt = message.payload.timestamp || Date.now();
      liveStats.set(sender.tab.id, previous);
    }
    return false;
  }
  if (message?.type === 'get-live-stats') {
    liveStats.get(message.tabId) ? sendResponse({ ok: true, data: liveStats.get(message.tabId) }) : sendResponse({ ok: true, data: null });
    return false;
  }
  if (message?.type === 'collect') {
    collect(message.tabId).then(data => sendResponse({ ok: true, data })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'active-tab') {
    activeInternalsTab().then(tab => sendResponse({ ok: true, tab: tab ? { id: tab.id, title: tab.title, url: tab.url } : null })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
});

chrome.tabs.onRemoved.addListener(tabId => { attached.delete(tabId); liveStats.delete(tabId); });
chrome.debugger.onDetach.addListener(({ tabId }) => attached.delete(tabId));

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => { if (changeInfo.url || tab.url) updateAction(tabId, tab).catch(() => {}); });
chrome.tabs.onActivated.addListener(async ({ tabId }) => { try { updateAction(tabId, await chrome.tabs.get(tabId)); } catch {} });
chrome.windows.onFocusChanged.addListener(async () => { try { const tab = await activeInternalsTab(); if (tab) updateAction(tab.id, tab); } catch {} });

async function initializeActions() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.filter(tab => tab.id != null).map(tab => updateAction(tab.id, tab).catch(() => {})));
}
chrome.runtime.onInstalled.addListener(() => initializeActions().catch(() => {}));
chrome.runtime.onStartup.addListener(() => initializeActions().catch(() => {}));
