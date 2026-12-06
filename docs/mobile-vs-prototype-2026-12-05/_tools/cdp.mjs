// 极简 CDP 客户端：连 MuMu WebView，提供 evaluate / screenshot / 事件收集
export async function connect(port = 9333) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  if (!page) throw new Error('no page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  const events = [];
  const logs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.consoleAPICalled') {
      const args = (m.params.args || []).map(a => a.value ?? a.description ?? a.type).join(' ');
      logs.push({ level: m.params.type, text: args });
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      logs.push({ level: 'exception', text: (d.exception && d.exception.description) || d.text });
    }
    if (m.method === 'Log.entryAdded') {
      const e2 = m.params.entry;
      if (e2.level === 'error' || e2.level === 'warning') logs.push({ level: 'log-' + e2.level, text: e2.text + ' @' + (e2.url || '') });
    }
    // 原生 confirm/alert/prompt 会阻塞整个 JS 线程，必须自动应答
    if (m.method === 'Page.javascriptDialogOpening') {
      logs.push({ level: 'dialog', text: (m.params.type || '') + ': ' + (m.params.message || '') });
      ws.send(JSON.stringify({ id: ++seq, method: 'Page.handleJavaScriptDialog', params: { accept: true, promptText: '' } }));
    }
    events.push(m);
  };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  const evaluate = async (expression, timeout = 15000) => {
    const p = send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout });
    const guard = new Promise(r => setTimeout(() => r('__TIMEOUT__'), timeout + 3000));
    const r = await Promise.race([p, guard]);
    if (r === '__TIMEOUT__') {
      try { await send('Runtime.terminateExecution', {}); } catch (e) {}
      return { __err: 'timeout' };
    }
    if (r.result?.exceptionDetails) {
      const d = r.result.exceptionDetails;
      return { __err: (d.exception && d.exception.description) || d.text };
    }
    return r.result?.result?.value;
  };
  const screenshot = async (path) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const fs = await import('node:fs');
    fs.writeFileSync(path, Buffer.from(r.result.data, 'base64'));
  };
  const takeLogs = () => { const out = logs.slice(); logs.length = 0; return out; };
  return { ws, send, evaluate, screenshot, takeLogs, logs, events, close: () => ws.close() };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
