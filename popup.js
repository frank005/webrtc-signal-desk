const $ = selector => document.querySelector(selector);
let latest;
let activeTabId;
const importFile = $('#import-file');
const important = ['packetsLost','packetsSent','packetsReceived','bytesSent','bytesReceived','jitter','roundTripTime','framesEncoded','framesDecoded','framesDropped','frameWidth','frameHeight','codec','candidatePair','currentRoundTripTime','availableOutgoingBitrate','availableIncomingBitrate'];
const labels = {packetsLost:'Packets lost',packetsSent:'Packets sent',packetsReceived:'Packets received',bytesSent:'Bytes sent',bytesReceived:'Bytes received',jitter:'Jitter',roundTripTime:'Round trip time',framesEncoded:'Frames encoded',framesDecoded:'Frames decoded',framesDropped:'Frames dropped',frameWidth:'Frame width',frameHeight:'Frame height',codec:'Codec',candidatePair:'Candidate pair',currentRoundTripTime:'Current RTT',availableOutgoingBitrate:'Outgoing bitrate',availableIncomingBitrate:'Incoming bitrate'};
function pretty(value,key){ if(value === '') return '—'; const n=Number(value); if(Number.isFinite(n) && /time|jitter/i.test(key)) return `${(n*1000).toFixed(1)} ms`; if(Number.isFinite(n) && /bytes/i.test(key)) return formatBytes(n); if(Number.isFinite(n) && /bitrate/i.test(key)) return `${formatBytes(n)}/s`; return String(value).replace(/\s+/g,' ').trim(); }
function formatBytes(n){ if(!Number.isFinite(n)) return '—'; const units=['B','KB','MB','GB']; let i=0; while(n>=1024&&i<units.length-1){n/=1024;i++} return `${n.toFixed(i?1:0)} ${units[i]}`; }
function parseRows(data){ const map={}; for(const row of data.rows||[]){ if(row.length>=2){ const key=row[0].replace(/[:\s]+$/,''); const value=row.slice(1).join(' '); map[key]=value; } } const lower=data.text.toLowerCase(); const find=(terms)=>{const k=Object.keys(map).find(x=>terms.some(t=>x.toLowerCase().includes(t)));return k?map[k]:''}; return {packetsLost:find(['packets lost']),packetsSent:find(['packets sent']),packetsReceived:find(['packets received']),bytesSent:find(['bytes sent']),bytesReceived:find(['bytes received']),jitter:find(['jitter']),roundTripTime:find(['round trip time','rtt']),framesEncoded:find(['frames encoded']),framesDecoded:find(['frames decoded']),framesDropped:find(['frames dropped']),frameWidth:find(['frame width']),frameHeight:find(['frame height']),codec:find(['codec']),candidatePair:find(['candidate pair','selected candidate']),currentRoundTripTime:find(['current round trip time']),availableOutgoingBitrate:find(['available outgoing bitrate']),availableIncomingBitrate:find(['available incoming bitrate']),lower}; }
function card(label,value,klass=''){ return `<div class="card ${klass}"><div class="label">${label}</div><div class="value">${value || '—'}</div></div>`; }
function render(data){ latest=data; const m=parseRows(data); const lost=Number.parseFloat(m.packetsLost)||0; const rtt=Number.parseFloat(m.roundTripTime)||Number.parseFloat(m.currentRoundTripTime)||0; const status=lost>0?'warn':rtt>0.3?'warn':'good'; $('#summary').innerHTML=[card('Direction','Inbound + outbound'),card('Packet loss',pretty(m.packetsLost,'packetsLost')+(lost?' · inspect':' · none'),lost?'warn':'good'),card('Round trip time',pretty(m.roundTripTime||m.currentRoundTripTime,'roundTripTime'),rtt>0.3?'warn':'good'),card('Outbound bitrate',pretty(m.availableOutgoingBitrate,'availableOutgoingBitrate')),card('Inbound bitrate',pretty(m.availableIncomingBitrate,'availableIncomingBitrate')),card('Video frames dropped',pretty(m.framesDropped,'framesDropped'),Number(m.framesDropped)>0?'warn':'good')].join('');
 const keys=important.filter(k=>m[k]); $('#stats').innerHTML=keys.length?keys.map(k=>`<div class="stat"><span class="name">${labels[k]||k}</span><span class="value">${pretty(m[k],k)}</span></div>`).join(''):'<div class="muted">No parsed stats found yet. Generate traffic, then refresh.</div>';
 const signals=[]; if(Object.keys(data.connections||{}).length===0 && data.ready) signals.push(['warn','The page hook is active, but no RTCPeerConnection has been created since the page loaded. Start or rejoin the call, then wait for the next refresh.']); if(lost>0) signals.push(['bad','Packet loss is present. Check uplink/downlink loss and whether it rises over time.']); else signals.push(['','No packet loss value was reported in the selected view.']); if(rtt>0.3) signals.push(['warn','RTT is above 300 ms. Check network path, relay usage, and congestion.']); if(Number(m.framesDropped)>0) signals.push(['warn','Frames are being dropped. Compare frames dropped with frames decoded and CPU/GPU pressure.']); signals.push(['','Use the candidate pair and codec values to confirm the selected route and media format.']); $('#signals').innerHTML=signals.map(([kind,text])=>`<div class="signal ${kind}">${text}</div>`).join(''); $('#raw').textContent=data.text||''; $('#captured-at').textContent=`Updated ${new Date(data.capturedAt).toLocaleTimeString()}`; $('#connection-label').textContent=data.tabTitle||'WebRTC internals'; $('#peer-select').textContent=data.selected?.label || 'Native page selection'; $('#dashboard').hidden=false; $('#notice').textContent=''; }
function showBlocked(message){ $('#dashboard').hidden=true; $('#notice').className='notice error'; $('#notice').innerHTML='<strong>Live hook status</strong>'+message+'<br><button class="secondary import-button" id="reload-page">Reload page</button> <button class="secondary import-button" id="choose-export">Import WebRTC Internals JSON</button>'; $('#choose-export').addEventListener('click',()=>importFile.click()); $('#reload-page').addEventListener('click',()=>{ if(activeTabId!=null) chrome.tabs.reload(activeTabId); }); }
function normalizeLive(value){ const all=Object.values(value.connections||{}).flatMap(x=>x.stats||[]); const rows=[]; for(const stat of all){ for(const [key,val] of Object.entries(stat)){ if(val==null||['string','number','boolean'].includes(typeof val)) rows.push([key,String(val)]); } } return {tabId:value.tabId,tabTitle:value.tabTitle||'Live WebRTC page',url:value.url,capturedAt:value.capturedAt,text:JSON.stringify(all,null,2),rows,selected:{label:`${Object.keys(value.connections||{}).length} connection${Object.keys(value.connections||{}).length===1?'':'s'}`}}; }
async function readDumpFile(file){
  const bytes=await file.arrayBuffer();
  const view=new Uint8Array(bytes);
  if(view[0]===0x1f && view[1]===0x8b){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return new TextDecoder().decode(bytes);
}
const statFields=['availableIncomingBitrate','availableOutgoingBitrate','currentRoundTripTime','roundTripTime','packetsLost','packetsReceived','packetsSent','bytesReceived','bytesSent','framesDropped','framesDecoded','framesEncoded','framesReceived','framesSent','frameWidth','frameHeight','jitter','codecId','type','kind','state','nackCount','pliCount','firCount','framesPerSecond','encoderImplementation','candidateType'];
function rowsFromInternalsDump(dump){
  const rows=[]; const connections={};
  for(const [pcId,pc] of Object.entries(dump.PeerConnections||{})){
    const stats=[];
    for(const [key,metric] of Object.entries(pc.stats||{})){
      if(!metric || !Object.prototype.hasOwnProperty.call(metric,'values')) continue;
      let values; try{ values=JSON.parse(metric.values); }catch{ values=[]; }
      if(!values.length) continue;
      let field=statFields.find(name=>key.endsWith(`-${name}`));
      if(!field) field=key.slice(key.lastIndexOf('-')+1);
      const value=values[values.length-1];
      rows.push([field,String(value)]);
      stats.push({id:key,type:metric.statsType||'unknown',[field]:value,timestamp:Date.parse(metric.endTime)||Date.now()});
    }
    connections[pcId]={connectionId:pcId,stats};
  }
  return {tabId:'imported',tabTitle:'WebRTC Internals export',url:'file://webrtc_internals_dump',capturedAt:dump.timestamp||Date.now(),text:JSON.stringify(dump),rows,connections,selected:{label:`${Object.keys(connections).length} connections`}};
}
function rowsFromRtcStatsDump(text){
  const latest={};
  for(const line of text.split(/\r?\n/)){
    if(!line.startsWith('[')) continue;
    try{ const rec=JSON.parse(line); if(rec[0]==='getStats' && rec[1] && rec[2]) latest[rec[1]]=rec[2]; }catch{}
  }
  const rows=[]; const connections={};
  for(const [pcId,report] of Object.entries(latest)){
    const stats=[];
    for(const stat of Object.values(report)){
      if(!stat || typeof stat!=='object') continue;
      stats.push(stat); for(const [key,value] of Object.entries(stat)) if(value!==null && ['string','number','boolean'].includes(typeof value)) rows.push([key,String(value)]);
    }
    connections[pcId]={connectionId:pcId,stats};
  }
  return {tabId:'imported',tabTitle:'RTCStats export',url:'file://rtcstats_dump',capturedAt:Date.now(),text:text.slice(-300000),rows,connections,selected:{label:`${Object.keys(connections).length} connections`}};
}
async function parseDumpFile(file){ const text=await readDumpFile(file); if(text.trimStart().startsWith('RTCStatsDump')) return rowsFromRtcStatsDump(text); const value=JSON.parse(text); if(value?.PeerConnections) return rowsFromInternalsDump(value); return normalizeImported(value); }
function normalizeImported(value){ const text=JSON.stringify(value,null,2); const rows=[]; const walk=(node,path=[])=>{ if(node && typeof node==='object'){ for(const [key,val] of Object.entries(node)){ if(val==null||['string','number','boolean'].includes(typeof val)) rows.push([key,String(val)]); else walk(val,path.concat(key)); } } }; walk(value); return {tabId:'imported',tabTitle:'Imported WebRTC Internals export',url:'file://export.json',capturedAt:Date.now(),text,rows}; }
async function refresh(){ $('#refresh').textContent='…'; const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true}); activeTabId=tab?.id; if(tab?.url?.startsWith('http://')||tab?.url?.startsWith('https://')){ await chrome.runtime.sendMessage({type:'inject-current',tabId:tab.id}); const live=await chrome.runtime.sendMessage({type:'get-live-stats',tabId:tab.id}); if(live?.data){ render(normalizeLive(live.data)); } else { showBlocked('Watching this page for RTCPeerConnection objects. Start a call or reload the page, then refresh this brief.'); } $('#refresh').textContent='↻'; return; } const active=await chrome.runtime.sendMessage({type:'active-tab'}); if(!active?.tab){ showBlocked('Open a normal web page containing WebRTC, or export JSON from WebRTC Internals and import it here.'); $('#refresh').textContent='↻'; return; } const result=await chrome.runtime.sendMessage({type:'collect',tabId:active.tab.id}); if(result.ok) render(result.data); else { showBlocked('Chrome does not allow extensions to read this internal page directly. Use its JSON export as a fallback.'); } $('#refresh').textContent='↻'; }
importFile.addEventListener('change',async()=>{ const file=importFile.files?.[0]; if(!file)return; try { render(await parseDumpFile(file)); } catch(error) { showBlocked(`Could not parse ${file.name}: ${error?.message || 'unknown parser error'}. Choose webrtc_internals_dump, rtcstats_dump, or one of their .gz files.`); } importFile.value=''; });
$('#import-open').addEventListener('click',()=>importFile.click()); $('#refresh').addEventListener('click',refresh); setInterval(refresh,2500); $('#copy').addEventListener('click',async()=>{ if(!latest)return; const m=parseRows(latest); const lines=['WebRTC Internals Brief',`Page: ${latest.tabTitle}`,`Captured: ${new Date(latest.capturedAt).toISOString()}`,...important.filter(k=>m[k]).map(k=>`${labels[k]||k}: ${pretty(m[k],k)}`)]; await navigator.clipboard.writeText(lines.join('\n')); $('#copy').textContent='Copied'; setTimeout(()=>$('#copy').textContent='Copy summary',1000); }); refresh();
