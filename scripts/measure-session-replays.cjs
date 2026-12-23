// Playwright CLI run-code. Reproduz WAV a 1× pelo microfone virtual e usa o fluxo normal do app.
async (page) => {
  const port = Number(new URL(page.url()).searchParams.get('bancada') || 43030);
  if (!Number.isInteger(port) || port < 1024 || port > 65000) throw new Error('Porta de bancada inválida.');
  const controller = `http://127.0.0.1:${port}`;
  const { schedule, output } = await (await page.request.get(controller + '/cases')).json();
  await page.addInitScript(() => localStorage.clear());
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    return route.abort();
  });

  const results = [];
  for (const item of schedule) {
    const app = 'http://127.0.0.1:' + item.port;
    const config = await (await page.request.get(app + '/api/config')).json();
    if (!config.multilingual || config.capture.chunkMs !== item.chunkMs || config.capture.stream !== Boolean(item.stream)) {
      throw new Error('Configuração de captura diferente do manifesto.');
    }
    const fixture = await (await page.request.get(controller + '/wav/' + item.id)).body();
    const issues = [];
    const onError = (error) => issues.push(error.message);
    page.on('pageerror', onError);
    let result;
    try {
      await page.goto(app, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.sketchnote));
      result = await page.evaluate(async ({ source, style }) => {
        const sk = window.sketchnote;
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        sk.board.clear();
        sk.board.setStyle(style || 'marker');
        sk.board.setArt(false);
        sk.diag.start();

        const delivered = [];
        const original = sk.mic.onWords;
        sk.mic.onWords = (...args) => {
          if (args[0]) delivered.push({ text: args[0], closes: args[1], voiceEnd: args[3], at: Date.now() });
          original(...args);
        };
        let audioStart, duration, context, playback;
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          configurable: true,
          value: async () => {
            const wav = Uint8Array.from(atob(source), c => c.charCodeAt(0));
            context = new AudioContext({ sampleRate: 16000 });
            const decoded = await context.decodeAudioData(wav.buffer);
            duration = decoded.duration;
            await context.resume();
            const destination = context.createMediaStreamDestination();
            const voice = context.createBufferSource();
            voice.buffer = decoded;
            voice.connect(destination);
            playback = new Promise(resolve => { voice.onended = resolve; });
            const lead = 0.75;
            audioStart = Date.now() + lead * 1000;
            voice.start(context.currentTime + lead);
            return destination.stream;
          },
        });

        let firstVisible, previewAt, observing = true;
        function observe() {
          if (!observing) return;
          if (previewAt == null && sk.state.interim) previewAt = Date.now();
          if (!firstVisible && audioStart) {
            for (const path of sk.board.svg.querySelectorAll('#L-blocks .inner path.ink:not(.ghost)')) {
              const box = path.getBoundingClientRect();
              const css = getComputedStyle(path);
              if (css.visibility !== 'visible' || css.stroke === 'none' || Number(css.opacity) < 0.05) continue;
              if (box.right <= 0 || box.bottom <= 0 || box.left >= innerWidth || box.top >= innerHeight) continue;
              if (path.classList.contains('draw') && parseFloat(css.strokeDashoffset) >= 0.98) continue;
              firstVisible = { ms: Date.now() - audioStart, id: path.closest('[data-id]')?.dataset.id };
              break;
            }
          }
          requestAnimationFrame(observe);
        }
        requestAnimationFrame(observe);
        try {
          await sk.mic.start();
          if (!playback || !sk.mic.session?.capture) throw new Error('Captura de áudio indisponível.');
          await playback;
          await wait(620);
          sk.mic.stop();
          await context.close();
          const deadline = Date.now() + 58000;
          const pending = () => sk.state.finishingMic || sk.state.thinking || sk.state.buffer || sk.board.running
            || sk.state.reviewing || (sk.board.count && sk.state.reviewDue);
          while (pending() && Date.now() < deadline) await wait(60);
          const timedOut = Boolean(pending());
          return { duration, audioStart, firstVisible, timedOut, delivered,
            firstPreviewMs: previewAt == null ? null : previewAt - audioStart,
            settledMs: Date.now() - audioStart, board: sk.board.getState(), sources: sk.board.factSources(),
            summary: sk.diag.sessionSummary(), samples: sk.diag.samples };
        } finally {
          observing = false;
          sk.diag.stop();
        }
      }, { source: fixture.toString('base64'), style: item.style });
      await page.locator('#stage').screenshot({ path: output + '/' + item.id + '.png', animations: 'disabled' });
    } catch (error) {
      result = { timedOut: true };
      issues.push(error.message);
    } finally {
      page.off('pageerror', onError);
    }
    const row = { id: item.id, config, ...result, errors: issues };
    const saved = await page.request.post(controller + '/results/' + item.id, { data: row });
    if (!saved.ok()) throw new Error('O replay não foi registrado.');
    results.push({ id: item.id, first: result.firstVisible?.ms, errors: issues });
  }
  return results;
}
