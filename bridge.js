if (!window.__webrtcBriefBridgeInstalled) {
  window.__webrtcBriefBridgeInstalled = true;
  window.addEventListener('message', event => {
    if (event.source !== window || event.data?.source !== 'webrtc-internals-brief') return;
    chrome.runtime.sendMessage({ type: 'page-event', payload: event.data.payload }).catch(() => {});
  });
}
