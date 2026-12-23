/** Trechos confirmados e compactados até o limite do contexto enviado. */
export function tailSegments(segments, limit = 2500) {
  let left = limit;
  const recent = [];
  for (let i = segments.length - 1; i >= 0 && left > 0; i -= 1) {
    const s = segments[i];
    if (!s || typeof s.text !== 'string' || typeof s.id !== 'string' || !/^[a-z0-9-]{1,60}$/i.test(s.id)) continue;
    const text = s.text.trim().slice(-left);
    if (!text) continue;
    recent.unshift({ id: s.id, text,
      ...(Number.isFinite(s.start) ? { start: s.start } : {}),
      ...(Number.isFinite(s.end) ? { end: s.end } : {}) });
    left -= text.length + 1;
  }
  return recent;
}
