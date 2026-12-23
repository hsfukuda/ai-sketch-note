// Arquivo para playwright-cli run-code. Usa o perfil de desenho ativo no app local.
async (page) => {
  const appURL = new URL(page.url());
  if (appURL.protocol !== 'http:' || appURL.hostname !== '127.0.0.1') throw new Error('Abra primeiro o app local em 127.0.0.1.');
  const endpoint = 'http://127.0.0.1:42172/replay';
  const config = await (await page.request.get(new URL('/api/config', appURL).href)).json();
  if (!config.multilingual || !config.sketchModels?.length) throw new Error('Configure o perfil multilíngue do app.');
  await page.goto(appURL.href);
  await page.waitForFunction(() => Boolean(window.sketchnote));

  const result = await page.evaluate(async (streamURL) => {
    const sk = window.sketchnote;
    if (sk.board.count) throw new Error('Abra o app em uma sessão de benchmark vazia.');
    sk.board.setStyle('marker');
    sk.board.artist = null;
    sk.board.setArt(false);
    sk.diag.start();
    const events = [];
    const deltas = new Map();
    let audioStart;
    let firstDrawing = null;
    let observing = true;
    function observe() {
      if (!observing) return;
      for (const path of sk.board.svg.querySelectorAll('#L-blocks .inner path.ink:not(.ghost)')) {
        const style = getComputedStyle(path);
        const box = path.getBoundingClientRect();
        if (style.visibility !== 'visible' || style.stroke === 'none' || Number(style.opacity) < 0.05) continue;
        if (box.right < 0 || box.bottom < 0 || box.left >= innerWidth || box.top >= innerHeight) continue;
        if (path.classList.contains('draw') && parseFloat(style.strokeDashoffset) >= 0.98) continue;
        const id = path.closest('[data-id]')?.dataset.id;
        firstDrawing = { at: Date.now(), id, scene: sk.board.view.get(id)?.data };
        return;
      }
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);

    try {
      const response = await fetch(streamURL, { method: 'POST', signal: AbortSignal.timeout(65000) });
      if (!response.ok || !response.body) throw new Error('Replay indisponível, HTTP ' + response.status);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      let sha256;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop();
          for (const line of lines) {
            if (!line) continue;
            const event = JSON.parse(line);
            if (event.type === 'error') throw new Error(event.message);
            events.push(event);
            if (event.type === 'start') audioStart = event.audioStart;
            if (event.type === 'delta') {
              deltas.set(event.itemId, `${deltas.get(event.itemId) || ''}${event.text || ''}`.slice(0, 1000));
              sk.preview(deltas.values().next().value || '');
            }
            if (event.type === 'final') {
              deltas.delete(event.itemId);
              sk.preview(deltas.values().next().value || '');
              if (event.text) sk.heard(event.text, event.closes, event.since, event.voiceEnd);
            }
            if (event.type === 'end') sha256 = event.sha256;
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      if (audioStart == null || !sha256) throw new Error('Replay incompleto.');
      const busy = () => sk.state.thinking || sk.state.buffer || sk.board.running
        || sk.state.reviewing || (sk.board.count && sk.state.reviewDue);
      const deadline = Date.now() + 55000;
      while (busy() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 60));
      if (busy()) throw new Error('Interpretação ou desenho incompleto.');
      return {
        sha256, audioStart, events, firstDrawing,
        firstDrawingMs: firstDrawing ? firstDrawing.at - audioStart : null,
        metrics: sk.diag.samples, summary: sk.diag.sessionSummary(), board: sk.board.getState(), sources: sk.board.factSources(),
      };
    } finally {
      observing = false;
      sk.preview('');
      sk.diag.stop();
    }
  }, endpoint);
  const model = result.events.find((event) => event.type === 'start')?.model;
  if (!['gpt-live-transcribe', 'gpt-transcribe'].includes(model)) throw new Error('Modelo confirmado ausente no replay.');
  const image = `${model}-${result.audioStart}.png`;
  await page.locator('#stage').screenshot({ path: image, animations: 'disabled' });
  return { ...result, image };
}
