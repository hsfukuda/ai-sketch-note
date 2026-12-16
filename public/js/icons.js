// Biblioteca de doodles: cada ícone é uma lista de traços (atributo "d" de SVG)
// em uma caixa 100x100. Traços que começam com "@" são desenhados na cor de destaque.
// Módulo só de dados: também é importado pelo servidor para montar o prompt.

const C = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

function gear(cx, cy, ro, ri, n) {
  const step = (Math.PI * 2) / n;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i * step;
    for (const [r, off] of [[ri, -0.28], [ro, -0.16], [ro, 0.16], [ri, 0.28]]) {
      pts.push(`${(cx + Math.cos(a + off * step) * r).toFixed(1)} ${(cy + Math.sin(a + off * step) * r).toFixed(1)}`);
    }
  }
  return `M${pts.join(' L')} Z`;
}

export const ICONS = {
  person: [C(50, 22, 12), 'M50 34 V66', 'M28 48 Q50 40 72 48', 'M50 66 L34 92', 'M50 66 L66 92'],
  team: [C(50, 30, 11), 'M30 72 Q30 46 50 46 Q70 46 70 72', C(20, 42, 8), 'M5 72 Q5 54 20 54 Q26 54 30 58', C(80, 42, 8), 'M95 72 Q95 54 80 54 Q74 54 70 58'],
  lightbulb: ['M38 66 C38 56 26 50 26 36 A24 24 0 0 1 74 36 C74 50 62 56 62 66 Z', 'M40 74 H60', 'M43 82 H57', 'M43 44 L48 52 L52 44 L57 52', '@M50 7 V1', '@M22 14 L17 8', '@M78 14 L83 8', '@M14 36 H7', '@M86 36 H93'],
  target: [C(50, 52, 38), C(50, 52, 24), C(50, 52, 10), '@M50 52 L90 10', '@M90 10 L76 12 M90 10 L88 24'],
  rocket: ['M50 6 C68 22 70 48 62 68 H38 C30 48 32 22 50 6 Z', C(50, 34, 8), 'M38 52 L24 70 L38 68', 'M62 52 L76 70 L62 68', '@M42 72 Q50 98 58 72', '@M47 74 Q50 86 53 74'],
  heart: ['@M50 86 C10 58 14 22 34 20 C44 19 50 28 50 34 C50 28 56 19 66 20 C86 22 90 58 50 86 Z'],
  star: ['M50 8 L61 38 L92 38 L67 57 L77 88 L50 69 L23 88 L33 57 L8 38 L39 38 Z'],
  check: [C(50, 50, 40), '@M30 52 L45 66 L72 34'],
  cross: [C(50, 50, 40), '@M34 34 L66 66 M66 34 L34 66'],
  question: ['M30 34 C30 8 72 8 72 34 C72 52 50 50 50 68', C(50, 86, 4)],
  warning: ['M50 10 L92 86 H8 Z', '@M50 36 V62', '@' + C(50, 74, 3)],
  clock: [C(50, 50, 40), '@M50 26 V50 L66 60', 'M50 14 V19 M50 81 V86 M14 50 H19 M81 50 H86'],
  calendar: ['M14 22 H86 V88 H14 Z', 'M14 38 H86', 'M32 14 V28 M68 14 V28', '@M28 52 H38 M46 52 H56 M64 52 H74 M28 68 H38 M46 68 H56'],
  money: [C(50, 50, 40), '@M62 36 C56 28 38 30 38 40 C38 52 62 48 62 60 C62 70 44 72 38 64', '@M50 24 V76'],
  chart: ['M12 10 V88 H92', 'M24 88 V64 H36 V88', 'M46 88 V48 H58 V88', 'M68 88 V30 H80 V88', '@M22 50 L44 34 L56 40 L84 14', '@M84 14 L72 15 M84 14 L83 26'],
  pie: [C(50, 50, 38), 'M50 50 V12', 'M50 50 L82 70', '@M58 24 L70 34 M62 36 L76 46 M68 48 L80 56'],
  computer: ['M12 16 H88 V66 H12 Z', 'M40 66 L36 84 M60 66 L64 84', 'M28 84 H72', '@M24 30 H52 M24 42 H66 M24 54 H44'],
  laptop: ['M22 22 H78 V62 H22 Z', 'M10 62 H90 L84 76 H16 Z', '@M34 36 H62 M34 48 H52'],
  phone: ['M32 8 H68 Q72 8 72 12 V88 Q72 92 68 92 H32 Q28 92 28 88 V12 Q28 8 32 8 Z', 'M44 16 H56', C(50, 83, 3), '@M38 34 H62 M38 46 H62 M38 58 H52'],
  cloud: ['M28 72 C8 72 6 48 26 46 C24 26 52 20 58 38 C72 28 92 40 82 56 C96 60 92 74 78 72 Z'],
  database: ['M18 24 A32 12 0 0 1 82 24 A32 12 0 0 1 18 24', 'M18 24 V76 A32 12 0 0 0 82 76 V24', 'M18 42 A32 12 0 0 0 82 42', 'M18 59 A32 12 0 0 0 82 59'],
  server: ['M16 14 H84 V36 H16 Z', 'M16 40 H84 V62 H16 Z', 'M16 66 H84 V88 H16 Z', '@' + C(28, 25, 3), '@' + C(28, 51, 3), '@' + C(28, 77, 3), 'M44 25 H72 M44 51 H72 M44 77 H72'],
  robot: ['M24 30 H76 V74 H24 Z', 'M50 30 V16', '@' + C(50, 11, 4), C(38, 48, 6), C(62, 48, 6), 'M38 62 H62', 'M24 46 H14 V58 H24 M76 46 H86 V58 H76', 'M40 74 V86 H60 V74'],
  brain: ['M50 20 C40 8 22 14 24 28 C10 30 8 48 20 54 C14 68 28 80 40 74 C44 84 50 82 50 76', 'M50 20 C60 8 78 14 76 28 C90 30 92 48 80 54 C86 68 72 80 60 74 C56 84 50 82 50 76', 'M50 20 V76', '@M34 34 Q40 40 34 48 M66 34 Q60 40 66 48 M30 60 Q38 58 40 64 M70 60 Q62 58 60 64'],
  gear: [gear(50, 50, 42, 31, 8), C(50, 50, 13)],
  code: ['M36 26 L12 50 L36 74', 'M64 26 L88 50 L64 74', '@M58 16 L42 84'],
  network: [C(50, 18, 10), C(18, 78, 10), C(82, 78, 10), '@' + C(50, 54, 7), 'M50 28 V47 M44 58 L26 71 M56 58 L74 71'],
  globe: [C(50, 50, 40), 'M10 50 H90', 'M50 10 C28 30 28 70 50 90 C72 70 72 30 50 10', 'M17 30 H83 M17 70 H83'],
  lock: ['M22 46 H78 V88 H22 Z', 'M34 46 V30 A16 16 0 0 1 66 30 V46', '@' + C(50, 62, 5), '@M50 67 V76'],
  shield: ['M50 8 L84 20 V48 C84 70 66 84 50 92 C34 84 16 70 16 48 V20 Z', '@M34 48 L46 60 L68 36'],
  key: [C(28, 50, 17), 'M45 50 H92 V64 M76 50 V62', '@' + C(24, 50, 4)],
  magnifier: [C(42, 42, 28), 'M62 62 L90 90', '@M26 40 Q30 26 44 25'],
  megaphone: ['M14 40 H30 L72 18 V82 L30 60 H14 Z', 'M30 60 L36 84 H46 L42 64', '@M82 38 L92 32 M84 50 H96 M82 62 L92 68'],
  speech: ['M10 14 H66 V52 H34 L22 64 V52 H10 Z', 'M74 36 H90 V72 H80 V84 L68 72 H44 V60', '@M22 28 H54 M22 39 H44'],
  mic: ['M38 22 A12 12 0 0 1 62 22 V48 A12 12 0 0 1 38 48 Z', 'M26 44 V48 A24 24 0 0 0 74 48 V44', 'M50 72 V88 M34 88 H66', '@M44 26 H56 M44 36 H56'],
  book: ['M50 24 C40 16 22 16 10 20 V80 C22 76 40 76 50 84 C60 76 78 76 90 80 V20 C78 16 60 16 50 24 Z', 'M50 24 V84', '@M20 34 H40 M20 46 H40 M60 34 H80 M60 46 H80'],
  pencil: ['M70 10 L90 30 L34 86 L10 90 L14 66 Z', 'M60 20 L80 40', 'M14 66 L34 86', '@M10 90 L19 88 L12 81 Z'],
  document: ['M22 8 H62 L80 26 V92 H22 Z', 'M62 8 V26 H80', '@M34 42 H68 M34 56 H68 M34 70 H54'],
  mail: ['M10 22 H90 V78 H10 Z', 'M10 22 L50 54 L90 22', '@M10 78 L38 46 M90 78 L62 46'],
  trophy: ['M30 12 H70 V40 A20 20 0 0 1 30 40 Z', 'M30 20 H14 C14 40 24 44 32 46', 'M70 20 H86 C86 40 76 44 68 46', 'M50 60 V76', 'M34 76 H66 V88 H34 Z', '@M50 20 L53 28 L61 28 L55 33 L57 41 L50 36 L43 41 L45 33 L39 28 L47 28 Z'],
  flag: ['M20 8 V92', '@M20 14 C40 4 54 26 80 14 V52 C54 64 40 42 20 52'],
  handshake: ['M4 34 H20 V66 H4', 'M96 34 H80 V66 H96', 'M20 40 L42 34 L60 44 L80 40', 'M20 62 L36 72 Q42 78 48 72 L52 76 Q58 80 62 74 L80 62', '@M42 34 L32 48 Q38 56 46 48 L54 40'],
  puzzle: ['M20 30 H40 C34 16 62 16 56 30 H80 V50 C94 44 94 72 80 66 V86 H20 Z'],
  bank: ['M50 8 L90 30 H10 Z', 'M20 38 V74 M40 38 V74 M60 38 V74 M80 38 V74', 'M8 78 H92 V90 H8 Z', '@' + C(50, 22, 3)],
  office: ['M20 92 V12 H62 V92', 'M62 40 H84 V92', '@M30 24 H38 M46 24 H54 M30 40 H38 M46 40 H54 M30 56 H38 M46 56 H54 M70 54 H76 M70 68 H76', 'M10 92 H92', 'M36 92 V74 H48 V92'],
  house: ['M10 48 L50 12 L90 48', 'M20 42 V88 H80 V42', '@M42 88 V62 H58 V88'],
  cart: ['M6 14 H20 L30 62 H78 L88 28 H24', C(38, 78, 7), C(70, 78, 7), '@M40 40 H74 M42 50 H72'],
  car: ['M8 66 V50 L22 46 L34 28 H66 L78 46 L92 50 V66 Z', 'M36 34 H64 L70 46 H30 Z', C(28, 68, 9), C(72, 68, 9)],
  plane: ['M6 46 L94 8 L62 92 L46 60 Z', 'M46 60 L94 8', '@M46 60 V84 L56 72'],
  tree: ['M44 92 V64 M56 92 V64', 'M30 64 C8 60 12 34 30 34 C28 12 66 8 68 30 C90 28 94 58 72 62 C62 70 40 70 30 64 Z', '@M30 92 H70'],
  sun: ['@' + C(50, 50, 18), '@M50 8 V20 M50 80 V92 M8 50 H20 M80 50 H92 M20 20 L29 29 M71 71 L80 80 M80 20 L71 29 M29 71 L20 80'],
  coffee: ['M20 36 H68 V70 A16 16 0 0 1 52 86 H36 A16 16 0 0 1 20 70 Z', 'M68 44 H76 A10 10 0 0 1 76 66 H68', '@M34 26 Q28 18 34 10 M46 26 Q40 18 46 10 M58 26 Q52 18 58 10', 'M12 93 H76'],
  mountain: ['M4 88 L36 28 L52 56 L64 38 L96 88 Z', 'M28 44 L36 50 L44 42', '@M36 28 V10 L50 16 L36 22'],
  pin: ['M50 92 C30 62 22 50 22 36 A28 28 0 0 1 78 36 C78 50 70 62 50 92 Z', '@' + C(50, 36, 10)],
  scale: ['M50 12 V84', 'M30 88 H70', 'M16 26 H84', 'M16 26 L6 56 H26 Z', 'M84 26 L74 56 H94 Z', '@M6 56 A10 8 0 0 0 26 56 M74 56 A10 8 0 0 0 94 56'],
  fire: ['@M50 6 C54 26 78 36 74 62 C72 80 60 92 50 92 C38 92 26 80 26 64 C26 50 36 44 38 32 C46 38 46 46 46 46 C52 34 46 18 50 6 Z', '@M50 88 C42 84 40 72 50 60 C60 72 58 84 50 88'],
  lightning: ['@M58 4 L22 54 H46 L38 96 L78 42 H54 Z'],
  tools: ['M70 10 A20 20 0 0 0 52 38 L12 78 L22 88 L62 48 A20 20 0 0 0 90 30 L76 40 L64 34 L62 22 Z'],
  funnel: ['M8 12 H92 L60 50 V84 L40 92 V50 Z', '@M24 26 H76'],
  cycle: ['M82 44 A34 34 0 0 0 20 36', '@M20 36 L18 20 M20 36 L36 34', 'M18 56 A34 34 0 0 0 80 64', '@M80 64 L82 80 M80 64 L64 66'],
  stairs: ['M8 90 H30 V68 H52 V46 H74 V24 H94', '@M14 54 L44 24', '@M44 24 L32 25 M44 24 L43 36'],
  gift: ['M14 40 H86 V56 H14 Z', 'M20 56 V90 H80 V56', 'M50 40 V90', '@M50 40 C30 36 26 16 40 18 C48 20 50 32 50 40 C50 32 52 20 60 18 C74 16 70 36 50 40'],
  camera: ['M10 28 H32 L38 18 H62 L68 28 H90 V80 H10 Z', C(50, 54, 16), '@' + C(50, 54, 7)],
  music: ['M36 74 V20 L78 12 V66', C(27, 74, 9), C(69, 66, 9), '@M36 32 L78 24'],
  thumbsup: ['M10 46 H28 V88 H10 Z', 'M28 50 C40 44 44 30 44 16 C54 14 58 24 56 40 H80 C90 40 90 52 84 54 C90 58 88 68 82 68 C86 74 82 82 76 80 C78 88 72 90 66 90 H40 L28 84'],
  hourglass: ['M22 10 H78 M22 90 H78', 'M28 10 C28 36 46 42 50 50 C54 42 72 36 72 10', 'M28 90 C28 64 46 58 50 50 C54 58 72 64 72 90', '@M40 86 L50 72 L60 86 Z'],
  eye: ['M6 50 C26 20 74 20 94 50 C74 80 26 80 6 50 Z', C(50, 50, 14), '@' + C(50, 50, 5)],
  ear: ['M34 80 C24 60 22 40 30 26 A24 24 0 0 1 76 36 C76 54 60 56 58 70 C56 84 44 92 34 80', 'M42 44 C40 30 62 28 62 40 C62 48 52 50 52 58', '@M84 22 L92 16 M88 36 H98 M84 50 L92 56'],
  bug: ['M50 30 A20 28 0 0 1 50 86 A20 28 0 0 1 50 30', C(50, 22, 9), 'M32 46 L14 38 M30 60 H10 M34 74 L16 84 M68 46 L86 38 M70 60 H90 M66 74 L84 84', '@M50 32 V86', 'M44 14 L38 6 M56 14 L62 6'],
  box: ['M50 8 L90 28 V72 L50 92 L10 72 V28 Z', 'M10 28 L50 48 L90 28', 'M50 48 V92', '@M30 18 L70 38'],
  truck: ['M6 24 H58 V72 H6 Z', 'M58 40 H78 L92 54 V72 H58', C(24, 76, 9), C(74, 76, 9), '@M16 40 H46'],
  factory: ['M8 90 V48 L32 62 V48 L56 62 V48 L70 56 V90 Z', 'M70 90 V16 H84 V90', '@M78 10 Q86 2 92 8', 'M22 76 H34 M44 76 H56'],
  health: ['M36 10 H64 V36 H90 V64 H64 V90 H36 V64 H10 V36 H36 Z'],
  school: ['M50 18 L94 38 L50 58 L6 38 Z', 'M24 48 V68 C36 82 64 82 76 68 V48', '@M94 38 V62'],
  card: ['M8 22 H92 V78 H8 Z', 'M8 38 H92', '@M18 60 H42', 'M60 60 H82'],
  smile: [C(50, 50, 40), 'M36 38 V46 M64 38 V46', '@M30 60 Q50 80 70 60'],
  sad: [C(50, 50, 40), 'M36 38 V46 M64 38 V46', '@M32 72 Q50 54 68 72'],
  up: ['M10 12 V90 H92', '@M18 76 L42 50 L56 62 L88 22', '@M88 22 L72 24 M88 22 L86 38'],
  down: ['M10 12 V90 H92', '@M18 24 L42 52 L56 40 L88 76', '@M88 76 L72 74 M88 76 L86 60'],
  compass: [C(50, 50, 40), '@M64 36 L56 56 L36 64 L44 44 Z', 'M50 10 V16 M50 84 V90 M10 50 H16 M84 50 H90'],
  umbrella: ['M6 50 A44 40 0 0 1 94 50', 'M6 50 Q17 40 28 50 Q39 40 50 50 Q61 40 72 50 Q83 40 94 50', 'M50 50 V82 A8 8 0 0 1 34 82', 'M50 10 V4'],
  wifi: ['M10 40 A56 56 0 0 1 90 40', 'M24 54 A37 37 0 0 1 76 54', 'M38 68 A17 17 0 0 1 62 68', '@' + C(50, 82, 4)],
  bell: ['M50 10 C30 10 26 30 26 50 C26 62 20 68 14 72 H86 C80 68 74 62 74 50 C74 30 70 10 50 10 Z', '@M42 80 A8 8 0 0 0 58 80', '@M84 20 L90 14 M16 20 L10 14'],
  plant: ['M50 92 V44', '@M50 62 C30 62 22 46 24 34 C40 34 50 46 50 62', '@M50 48 C50 30 62 18 78 18 C80 34 68 48 50 48', 'M28 92 H72'],
  crown: ['M12 76 L8 30 L30 50 L50 20 L70 50 L92 30 L88 76 Z', '@M14 87 H86'],
  diamond: ['M30 16 H70 L92 40 L50 90 L8 40 Z', 'M8 40 H92', 'M30 16 L40 40 L50 90 L60 40 L70 16'],
  wall: ['M8 20 H92 V84 H8 Z', 'M8 41 H92 M8 62 H92', 'M36 20 V41 M64 20 V41 M22 41 V62 M50 41 V62 M78 41 V62 M36 62 V84 M64 62 V84'],
  swords: ['M14 14 L70 70', 'M60 80 L80 60', 'M74 74 L88 88', 'M86 14 L30 70', 'M20 60 L40 80', 'M26 74 L12 88', '@M14 14 L26 16 M14 14 L16 26 M86 14 L74 16 M86 14 L84 26'],
  ballot: ['M14 48 H86 V90 H14 Z', 'M32 62 H68', '@M40 62 V16 H60 V62', '@M44 32 L48 38 L56 26'],
  flask: ['M40 10 H60', 'M44 10 V38 L20 84 Q18 90 26 90 H74 Q82 90 80 84 L56 38 V10', '@M31 66 H69', '@' + C(44, 78, 3), '@' + C(58, 76, 2)],
  pickaxe: ['M20 90 L68 32', 'M32 16 C56 8 84 22 92 50', 'M32 16 C50 20 66 30 78 46', '@M60 92 L68 76 L82 80 L92 92 Z'],
  chip: ['M28 28 H72 V72 H28 Z', '@M40 40 H60 V60 H40 Z', 'M38 28 V16 M50 28 V16 M62 28 V16 M38 72 V84 M50 72 V84 M62 72 V84 M28 38 H16 M28 50 H16 M28 62 H16 M72 38 H84 M72 50 H84 M72 62 H84'],
  map: ['M10 22 L36 12 L64 22 L90 12 V78 L64 88 L36 78 L10 88 Z', 'M36 12 V78 M64 22 V88', '@M50 60 C42 48 40 44 40 40 A10 10 0 0 1 60 40 C60 44 58 48 50 60 Z'],
  ship: ['M8 62 H92 L80 84 H20 Z', 'M26 62 V44 H50 V62', 'M50 62 V36 H74 V62', '@M26 53 H50 M50 49 H74', '@M6 95 Q16 89 26 95 Q36 101 46 95 Q56 89 66 95 Q76 101 86 95'],
  battery: ['M12 30 H80 V70 H12 Z', 'M80 42 H90 V58 H80', '@M24 40 V60 M36 40 V60 M48 40 V60'],
  bridge: ['M6 60 H94', 'M10 60 V86 M90 60 V86', 'M14 60 Q50 14 86 60', 'M30 60 V41 M50 60 V37 M70 60 V41', '@M4 76 Q26 70 50 76 Q74 82 96 76'],
  medal: ['M36 8 L46 40 M64 8 L54 40', C(50, 64, 24), '@M50 50 L54 60 L64 60 L56 66 L59 76 L50 70 L41 76 L44 66 L36 60 L46 60 Z'],
  spark: ['@M50 8 V32 M50 68 V92 M8 50 H32 M68 50 H92 M21 21 L37 37 M63 63 L79 79 M79 21 L63 37 M37 63 L21 79'],
};

export const ICON_NAMES = Object.keys(ICONS).filter((n) => n !== 'spark');

// Radicais (pt/en/es, sem acento) que apontam para cada ícone. Usado quando a IA
// devolve um nome fora da lista e no modo local (sem IA).
const SYN = {
  swords: 'batalha battle guerra war conflito conflict disputa dispute competic compet concorren rival briga luta fight',
  ballot: 'politica politic eleicao election voto vote democra president trump congresso senado',
  flask: 'ciencia science laborator experiment quimic cientific',
  pickaxe: 'mineracao mining minerio mineral terras raras recurso resource extrac litio niobio',
  chip: 'chip semicondutor semiconductor hardware processador gpu nvidia',
  map: 'territorio territory brasil china estados unidos eua europa mapa map geograf',
  ship: 'navio ship exportac export importac import comercio trade tarifa tariff porto',
  battery: 'bateria battery carga charge',
  bridge: 'ponte bridge ligacao transicao transition',
  medal: 'medalha medal ranking primeiro first lugar',
  robot: 'robo robot ia ai inteligencia artificial agente agent bot automac automat llm modelo genai chatbot',
  rocket: 'foguete lancamento lancar lanzamiento launch startup acelera rocket decol escalar',
  target: 'meta objetivo goal alvo target foco focus kpi okr objective',
  money: 'dinheiro money custo cost preco price receita revenue lucro profit investimento invest orcamento budget financ dolar reais venda sales dinero faturamento',
  team: 'equipe time team grupo pessoas people gente comunidade equipo squad',
  person: 'pessoa usuario user cliente customer human individuo funcionario colaborador persona',
  lightbulb: 'ideia idea inovac innov criativ creativ insight solucao solution solucion',
  clock: 'tempo hora prazo deadline relogio clock atraso duracao minuto tiempo demora',
  calendar: 'calendario data agenda semana mes cronograma schedule date sprint trimestre quarter ano dia janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro',
  chart: 'grafico chart metric indicador resultado result relatorio report analise analy dashboard desempenho performance estatistic',
  pie: 'participacao share fatia percent porcent distribuic proporc',
  phone: 'celular telefone phone mobile app aplicativo smartphone movil',
  computer: 'computador computer sistema system software tela screen desktop site web plataforma platform aplicacao',
  laptop: 'notebook laptop remoto remote online digital',
  cloud: 'nuvem cloud oci aws azure saas nube',
  database: 'banco de dados database dados data tabela sql armazen storage datos catalog',
  server: 'servidor server infraestrutura infra datacenter backend api',
  brain: 'cerebro brain mente mind pensar think conhecimento knowledge aprendiz memoria raciocin',
  gear: 'engrenagem gear processo process configur setting operac mecanismo engenharia engineer tecnic',
  code: 'codigo code programa develop desenvolv dev script python java',
  network: 'rede network conex connect integrac integrat ecossistema grafo graph ontolog relacion',
  globe: 'mundo world global internacional internet pais country planeta',
  lock: 'seguranca security senha password privacidade privacy cadeado lock acesso access',
  shield: 'protecao protec protect compliance governanca governance defesa seguro safe confianca trust',
  key: 'chave key credencial segredo essencial',
  magnifier: 'busca search pesquisa research investig descobr discover explor procur encontr',
  megaphone: 'marketing anuncio announce divulg comunicac communic campanha campaign propaganda promo',
  speech: 'conversa conversation chat dialogo dialog discuss feedback falar talk mensagem message reuniao meeting opiniao debate',
  mic: 'microfone microphone voz voice audio podcast palestra apresentac present speech gravac',
  book: 'livro book leitura read estudo study manual historia story aprender learn curso',
  pencil: 'desenho draw sketch escrever write lapis pencil design rascunho nota note criar create editar',
  document: 'documento document arquivo file contrato contract papel paper formulario form proposta registro pdf',
  mail: 'email e-mail mail carta correio newsletter convite inbox',
  trophy: 'trofeu trophy vitoria win venc premio award campe champion conquista',
  flag: 'bandeira flag marco milestone inicio start chegada finish',
  handshake: 'parceria partner acordo agreement deal negocia negotiat colabor alianca cooperac',
  puzzle: 'quebra-cabeca puzzle peca piece encaix complex componente modul',
  bank: 'banco bank governo government instituic institution lei law regula juridic legal',
  office: 'empresa company escritorio office predio building corporat organizac negocio business cidade city',
  house: 'casa home house lar moradia residen familia family imovel',
  cart: 'compra shop carrinho cart loja store ecommerce varejo retail consumo pedido order',
  car: 'carro car veiculo vehicle transito traffic dirigir drive automovel mobilidade',
  plane: 'aviao plane viagem travel voo flight turismo viajar',
  tree: 'arvore tree natureza nature sustentab sustainab ambiente environment verde green floresta',
  sun: 'sol sun manha morning otimis optimis verao brilh',
  coffee: 'cafe coffee pausa break intervalo descanso',
  mountain: 'montanha mountain desafio challenge cume superar ambicao',
  pin: 'local location lugar place mapa map endereco address onde where regiao region destino',
  scale: 'equilibrio balance justica justice compar trade-off tradeoff versus pros contras etica ethic',
  fire: 'fogo fire urgente urgent quente hot crise crisis incendio tendencia trend',
  lightning: 'energia energy rapido fast veloc speed agil agile poder power eletric',
  tools: 'ferramenta tool manutenc mainten consert fix reparo repair suporte support ajuste implement',
  funnel: 'funil funnel filtro filter conversao conversion selecao prioriz triagem lead',
  cycle: 'ciclo cycle loop iterac iterat repet repeat continuo continuous recicl retro atualiz update',
  stairs: 'passo step degrau etapa progres evoluc evolut nivel level carreira career maturidade',
  gift: 'presente gift bonus beneficio benefit oferta offer recompensa reward surpresa gratis free',
  camera: 'foto photo camera imagem image video film visual',
  music: 'musica music som sound cancao song ritmo harmonia',
  thumbsup: 'gostei like positivo positive bom good otimo great concordo agree aprovac recomend',
  hourglass: 'espera wait paciencia patience delay ampulheta pendente pending fila',
  eye: 'olho eye visao vision ver see observ visib monitor transparen olhar watch',
  ear: 'ouvir listen escuta hear ouvido',
  bug: 'bug defeito defect inseto',
  box: 'produto product pacote package caixa entrega deliver mvp release feature funcionalidade',
  truck: 'caminhao truck logistic transporte transport frete shipping supply fornec',
  factory: 'fabrica factory industria industry produc manufactur planta',
  health: 'saude health medic hospital doenca tratamento clinic bem-estar wellness',
  school: 'escola school educac educat formac treinamento training universidade universit capacit ensino aluno student',
  card: 'cartao card pagamento payment credito credit debito pix transac cobranca',
  smile: 'feliz happy satisf alegr sorri smile experiencia experience contente nps',
  sad: 'triste sad insatisf frustra reclama complain dor pain churn ruim bad',
  up: 'aumento aumentar increase crescer crescimento growth grow subir alta melhor improv ganho gain',
  down: 'queda decrease reduc reduz cair baixa declin menos perda loss corte cut diminu',
  compass: 'estrategia strategy direcao direction rumo bussola compass norte guia guide plano plan roadmap caminho orient',
  umbrella: 'insurance cobertura coverage guarda-chuva chuva rain',
  wifi: 'wifi sinal signal conectividade wireless 5g transmiss streaming tempo real realtime ao vivo live',
  bell: 'notific aviso alert lembrete reminder sino bell alarme',
  plant: 'plantar plant semente seed cultivar nutrir organico broto',
  crown: 'rei king lider leader coroa crown chefe boss ceo diretor principal',
  diamond: 'valor value diamante diamond precioso luxo joia raro diferencial',
  wall: 'barreira barrier muro wall bloqueio block obstaculo obstacle limite limit impedimento restric',
  heart: 'amor love paixao coracao heart cuidado care gostar empatia empathy',
  star: 'estrela star destaque qualidade quality excelen favorit premium',
  check: 'aprovado feito done concluido sucesso success certo correto valid',
  cross: 'erro error errado falha fail cancel wrong rejeit',
  question: 'duvida pergunta question incerte doubt pregunta',
  warning: 'risco risk perigo danger alerta atencao warning problema problem riesgo',
};

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const STEMS = [];
for (const [icon, list] of Object.entries(SYN)) for (const stem of list.split(' ')) STEMS.push([stem, icon]);

/** Devolve o nome do ícone que melhor casa com um texto livre, ou null. */
export function findIcon(text) {
  const t = norm(text);
  if (!t) return null;
  if (ICONS[t]) return t;
  const words = t.split(/[^a-z0-9-]+/).filter(Boolean);
  let best = null;
  let bestLen = 0;
  for (const w of words) {
    if (ICONS[w]) return w;
    for (const [stem, icon] of STEMS) {
      const hit = stem.length <= 3 ? w === stem : w.startsWith(stem);
      if (hit && stem.length > bestLen) { best = icon; bestLen = stem.length; }
    }
  }
  return best;
}

const PATH_OK = /^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]+$/;

/** Valida um doodle livre vindo da IA (lista de atributos "d"). */
export function cleanDraw(draw) {
  if (!Array.isArray(draw)) return null;
  const out = draw
    .filter((d) => typeof d === 'string' && d.length > 3 && d.length <= 500 && PATH_OK.test(d) && /^[Mm]/.test(d.trim()))
    .slice(0, 8);
  return out.length ? out : null;
}

/** Valida uma figura desenhada do zero pela IA: mais traços e traços mais longos que um doodle. */
export function cleanArt(art) {
  if (!Array.isArray(art)) return null;
  const out = art
    .filter((d) => typeof d === 'string' && d.length > 3 && d.length <= 2400 && PATH_OK.test(d) && /^[Mm]/.test(d.trim()))
    .slice(0, 14);
  return out.length ? out : null;
}

/** Valida a ilustração de uma cena inteira: mais traços que uma figura isolada. */
export function cleanScene(art) {
  if (!Array.isArray(art)) return null;
  const out = art
    .filter((d) => typeof d === 'string' && d.length > 3 && d.length <= 2400 && PATH_OK.test(d) && /^[Mm]/.test(d.trim()))
    .slice(0, 22);
  return out.length >= 2 ? out : null;
}

export { norm };
