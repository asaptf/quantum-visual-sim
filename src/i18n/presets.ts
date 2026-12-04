// Preset titles and one-line notes in the three UI languages.
import type { Lang } from './index';

type Text = { title: string; note: string };

export const PRESET_TEXT: Record<string, Record<Lang, Text>> = {
  twoH: {
    en: { title: 'Two H in a row', note: 'Two paths lead to |1⟩ with opposite signs and cancel. H·H does nothing.' },
    ru: { title: 'Два H подряд', note: 'К |1⟩ ведут два пути с противоположными знаками и гасят друг друга. H·H ничего не делает.' },
    es: { title: 'Dos H seguidas', note: 'Dos caminos llegan a |1⟩ con signos opuestos y se anulan. H·H no hace nada.' },
  },
  interferometer: {
    en: { title: 'Interferometer', note: 'Split, rotate by a phase, recombine. P(0) = cos²(φ/2). Try other angles.' },
    ru: { title: 'Интерферометр', note: 'Разделить, повернуть фазу, свести. P(0) = cos²(φ/2). Попробуйте другие углы.' },
    es: { title: 'Interferómetro', note: 'Dividir, girar la fase, reunir. P(0) = cos²(φ/2). Prueba otros ángulos.' },
  },
  bell: {
    en: { title: 'Bell pair', note: 'Two qubits that always agree. Each one alone is pure noise: its Bloch arrow shrinks to zero.' },
    ru: { title: 'Пара Белла', note: 'Два кубита, которые всегда совпадают. Каждый по отдельности — чистый шум: стрелка Блоха сжимается в ноль.' },
    es: { title: 'Par de Bell', note: 'Dos cúbits que siempre coinciden. Cada uno por separado es puro ruido: su flecha de Bloch se reduce a cero.' },
  },
  ghz: {
    en: { title: 'GHZ state', note: 'Three qubits: all zeros or all ones, never anything in between.' },
    ru: { title: 'Состояние GHZ', note: 'Три кубита: либо все нули, либо все единицы, и ничего посередине.' },
    es: { title: 'Estado GHZ', note: 'Tres cúbits: todos ceros o todos unos, nunca nada intermedio.' },
  },
  bomb: {
    en: { title: 'Bomb tester', note: 'A measurement in the middle (the live bomb) destroys the interference: now |1⟩ shows up half the time.' },
    ru: { title: 'Проверка бомбы', note: 'Измерение посередине (живая бомба) разрушает интерференцию: теперь |1⟩ выпадает в половине случаев.' },
    es: { title: 'Prueba de la bomba', note: 'Una medición en medio (la bomba activa) destruye la interferencia: ahora |1⟩ sale la mitad de las veces.' },
  },
  paths32: {
    en: { title: 'Thirty-two paths, one answer', note: 'H on five qubits makes 32 paths, Z marks the secret 10110, H brings them back. Every wrong answer cancels.' },
    ru: { title: 'Тридцать два пути и один ответ', note: 'H на пяти кубитах даёт 32 пути, Z помечает секрет 10110, H сводит пути обратно. Все неправильные ответы гасятся.' },
    es: { title: 'Treinta y dos caminos y una respuesta', note: 'H en cinco cúbits da 32 caminos, Z marca el secreto 10110 y H los vuelve a juntar. Todas las respuestas erróneas se anulan.' },
  },
  deutschJozsa: {
    en: { title: 'Deutsch–Jozsa', note: 'One call tells constant from balanced. Balanced f(x) = x0 ⊕ x2 ⊕ x3 always gives 1101.' },
    ru: { title: 'Дойч–Йожа', note: 'Один вызов отличает постоянную функцию от сбалансированной. Сбалансированная f(x) = x0 ⊕ x2 ⊕ x3 всегда даёт 1101.' },
    es: { title: 'Deutsch–Jozsa', note: 'Una sola llamada distingue constante de equilibrada. La equilibrada f(x) = x0 ⊕ x2 ⊕ x3 siempre da 1101.' },
  },
  bernsteinVazirani: {
    en: { title: 'Bernstein–Vazirani', note: 'The secret string 101101 in one call instead of six.' },
    ru: { title: 'Бернштейн–Вазирани', note: 'Секретная строка 101101 за один вызов вместо шести.' },
    es: { title: 'Bernstein–Vazirani', note: 'La cadena secreta 101101 en una llamada en lugar de seis.' },
  },
  grover2: {
    en: { title: 'Grover, 2 qubits', note: 'The oracle marks |11⟩ with a minus; one reflection about the mean makes it certain.' },
    ru: { title: 'Гровер, 2 кубита', note: 'Оракул помечает |11⟩ минусом; одно отражение относительно среднего делает ответ достоверным.' },
    es: { title: 'Grover, 2 cúbits', note: 'El oráculo marca |11⟩ con un signo menos; una reflexión sobre la media lo vuelve seguro.' },
  },
  grover3: {
    en: { title: 'Grover, 3 qubits', note: 'Searching for |101⟩. Two iterations: P ≈ 0.945. A third would overshoot.' },
    ru: { title: 'Гровер, 3 кубита', note: 'Ищем |101⟩. Две итерации: P ≈ 0,945. Третья проскочила бы мимо.' },
    es: { title: 'Grover, 3 cúbits', note: 'Buscamos |101⟩. Dos iteraciones: P ≈ 0,945. Una tercera se pasaría.' },
  },
  qft3: {
    en: { title: 'QFT, 3 qubits', note: 'Input with period 4 (x = 1, 5). After the QFT only 0, 2, 4, 6 remain: the rest cancel.' },
    ru: { title: 'QFT, 3 кубита', note: 'Вход с периодом 4 (x = 1, 5). После QFT остаются только 0, 2, 4, 6: остальное гасится.' },
    es: { title: 'QFT, 3 cúbits', note: 'Entrada con periodo 4 (x = 1, 5). Tras la QFT solo quedan 0, 2, 4, 6: el resto se anula.' },
  },
  teleport: {
    en: { title: 'Teleportation', note: 'Qubit 0’s state moves to qubit 2. Whatever the measurements say, the corrections put it back.' },
    ru: { title: 'Телепортация', note: 'Состояние кубита 0 переезжает на кубит 2. Что бы ни показали измерения, поправки его восстанавливают.' },
    es: { title: 'Teletransporte', note: 'El estado del cúbit 0 pasa al cúbit 2. Den lo que den las mediciones, las correcciones lo restauran.' },
  },
};
