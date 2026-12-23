// Modo local: quando a IA não está disponível (sem chave ou sem rede), o desenho
// continua a partir de palavras-chave da fala. É mais simples que a IA, mas não para.

import { findIcon, norm } from './icons.js';
import { discussionContent } from './speech-content.js';

const STOP = new Set(('a o e de da do das dos um uma uns umas que para pra por com sem em no na nos nas ao aos as os '
  + 'ser esta estao foi era sao tem ter mais menos muito muita muitos muitas como mas ou se ja tambem so isso isto esse essa '
  + 'este aquele aquela ele ela eles elas eu nos voce voces gente me te lhe meu minha seu sua nosso nossa entao ai ne tipo assim '
  + 'bem vai vamos vou pode podem sobre ate entre quando onde porque hoje aqui la cada toda todo tudo fazer faz feito '
  + 'the an of to in on for and or but with is are was were be been it this that these those we you they he she our your their '
  + 'at by from so if then very really just about into will can could should would have has had do does did not yes '
  + 'el los las y del con es son al lo su sus pero').split(' '));

const cap = (w) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

function pieces(chunk) {
  const out = [];
  for (const s of chunk.split(/(?<=[.!?;:])\s+/)) {
    const words = s.trim().split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += 12) out.push(words.slice(i, i + 12));
  }
  return out;
}

/** Cada trecho vira um desenho: detalhe da última cena ou, quando ela enche, uma cena nova. */
export function localSketch(chunk, state) {
  const ops = [];
  const story = Array.isArray(state?.beats);
  const last = (state?.scenes || state?.sections || []).at(-1);
  let room = last ? 4 - (last.details || last.items || []).length : 0;
  for (const words of pieces(discussionContent(chunk))) {
    if (ops.length >= 3) break;
    const clean = words.map((w) => w.replace(/[.,;:!?()"“”]/g, ''));
    const keys = clean.filter((w) => w.length > 3 && !STOP.has(norm(w)));
    if (!keys.length) continue;
    const text = clean.join(' ');
    const item = {
      icon: findIcon(text) || '',
      label: keys.slice(0, 2).map(cap).join(' '),
      value: /\d[\d.,]*\s?%|\d[\d.,]*\s?x\b/i.exec(text)?.[0] || '',
    };
    if (story) { ops.push({ op: 'scene', ...item, label: words.join(' '), fact: true }); continue; }
    if (/\p{N}|\b(não|no|not|nunca|never)\b/iu.test(text)) {
      item.label = words.join(' ');
      item.fact = true;
    }
    // Sem "of", o detalhe vai para a cena mais recente (inclusive a criada neste trecho).
    if (room > 0) { ops.push({ op: 'detail', ...item }); room -= 1; }
    else { ops.push({ op: 'scene', ...item }); room = 3; }
  }
  return { title: null, ops };
}
