// Temporizadores que continuam pontuais com a janela oculta.
//
// Com a janela coberta, minimizada ou em outra aba, o Chrome segura os temporizadores da
// página (no mínimo 1 s cada um e, depois de alguns minutos oculta, cerca de um por minuto).
// O reconhecimento de voz continua ouvindo nesse tempo, mas o que depende de temporizador
// parava: o envio do texto à IA e a detecção da escuta presa. Os temporizadores de um Worker
// não sofrem essa contenção, então quem precisa de hora certa usa estes.

let worker = null;
let seq = 0;
const jobs = new Map();

try {
  const src = `const t = new Map();
onmessage = (e) => {
  const [id, ms] = e.data;
  if (ms < 0) { clearTimeout(t.get(id)); t.delete(id); return; }
  t.set(id, setTimeout(() => { t.delete(id); postMessage(id); }, ms));
};`;
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = (e) => {
    const fn = jobs.get(e.data);
    jobs.delete(e.data);
    fn?.();
  };
} catch { worker = null; /* sem Worker: usa os temporizadores normais */ }

/** Como setTimeout. Devolve um identificador para cancel(). */
export function later(fn, ms = 0) {
  if (!worker) return setTimeout(fn, ms);
  const id = ++seq;
  jobs.set(id, fn);
  worker.postMessage([id, Math.max(0, ms)]);
  return -id; // negativo: veio do Worker (os de setTimeout são positivos)
}

/** Como clearTimeout, para o que later() devolveu. */
export function cancel(handle) {
  if (!handle) return;
  if (handle < 0) {
    jobs.delete(-handle);
    worker?.postMessage([-handle, -1]);
  } else clearTimeout(handle);
}

/** Como setInterval (repete até cancelar com o objeto devolvido). */
export function every(fn, ms) {
  const h = { on: true, id: 0 };
  const loop = () => { if (!h.on) return; fn(); if (h.on) h.id = later(loop, ms); };
  h.id = later(loop, ms);
  return h;
}

export function stopEvery(h) {
  if (!h) return;
  h.on = false;
  cancel(h.id);
}

export const usesWorker = () => Boolean(worker);
