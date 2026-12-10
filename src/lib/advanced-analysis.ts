import type { AdvancedFeedback, AudienceMember } from './types';

const CONNECTORS: Record<string, string[]> = {
  uz: ['avvalo', 'birinchidan', 'ikkinchidan', 'bundan tashqari', 'masalan', 'shuning uchun', 'xulosa qilib', 'nihoyat'],
  ru: ['во-первых', 'во-вторых', 'кроме того', 'например', 'поэтому', 'таким образом', 'в заключение'],
  en: ['firstly', 'first', 'secondly', 'moreover', 'for example', 'because', 'therefore', 'in conclusion', 'finally']
};
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const wordsOf = (text: string) => text.toLocaleLowerCase().match(/[\p{L}\p{N}ʻ’']+/gu) || [];

/** Deterministic estimates only. Grammar and argument quality require an AI provider. */
export function buildLocalFeedback(text: string, language: string, wordsPerMinute: number | null, fillerCount: number): AdvancedFeedback {
  const words = wordsOf(text);
  const sentences = text.split(/[.!?؟]+/).map(x => x.trim()).filter(Boolean);
  const connectors = CONNECTORS[language] || CONNECTORS.uz;
  const lower = text.toLocaleLowerCase();
  const connectorCount = connectors.reduce((n, term) => n + (lower.includes(term) ? 1 : 0), 0);
  const uniqueRatio = words.length ? new Set(words).size / words.length : 0;
  const pace = wordsPerMinute == null ? 70 : clamp(100 - Math.abs(wordsPerMinute - 130) * 1.25);
  const fillerRate = words.length ? fillerCount / words.length : 0;
  const clarity = clamp(pace * 0.65 + (100 - fillerRate * 900) * 0.35);
  const structure = clamp(45 + Math.min(25, sentences.length * 4) + Math.min(30, connectorCount * 10));
  const vocabulary = clamp(35 + uniqueRatio * 80);
  const completeness = clamp(30 + Math.min(35, words.length * 1.1) + Math.min(20, sentences.length * 3) + Math.min(15, connectorCount * 5));
  const strengths: string[] = [];
  const improvements: string[] = [];
  if (words.length >= 80) strengths.push('feedback.lengthGood');
  if (connectorCount >= 2) strengths.push('feedback.connectorsGood');
  if (uniqueRatio >= 0.55) strengths.push('feedback.vocabularyGood');
  if (!strengths.length) strengths.push('feedback.keepPractising');
  if (words.length < 60) improvements.push('feedback.addDetail');
  if (sentences.length < 3) improvements.push('feedback.moreSentences');
  if (connectorCount < 2) improvements.push('feedback.useStructure');
  if (fillerRate > 0.035) improvements.push('feedback.reduceFillers');
  if (wordsPerMinute != null && (wordsPerMinute < 100 || wordsPerMinute > 160)) improvements.push('feedback.adjustPace');
  return { clarity, structure, vocabulary, completeness, strengths, improvements, summary: 'feedback.localDisclaimer', source: 'local' };
}

export function buildLocalAudience(text: string, language: string): AudienceMember[] {
  const words = wordsOf(text);
  const hasExample = /masalan|например|for example|such as/i.test(text);
  const hasConclusion = /xulosa|таким образом|in conclusion|finally/i.test(text);
  const hasQuestion = /\?/.test(text);
  const reactions = language === 'ru'
    ? ['Слушаю внимательно. Приведи конкретный пример.', 'Хорошая мысль. Какой главный вывод?', 'Я понял идею. Объясни её чуть подробнее.']
    : language === 'en'
      ? ['I’m following your idea. Could you add a concrete example?', 'That is interesting. What is your main takeaway?', 'I understand your point. Could you explain it a little more?']
      : ['Fikringni diqqat bilan tinglayapman. Aniq misol keltir.', 'Yaxshi fikr. Asosiy xulosang nima?', 'G‘oyangni tushundim. Biroz batafsilroq tushuntir.'];
  return [
    { name: 'Maya', role: 'audience.peer', reaction: hasExample ? reactions[0] : reactions[2], mood: words.length > 55 ? 'engaged' : 'thinking' },
    { name: 'Aziz', role: 'audience.analyst', reaction: hasConclusion ? reactions[1] : reactions[0], mood: hasConclusion ? 'engaged' : 'thinking' },
    { name: 'Sam', role: 'audience.listener', reaction: hasQuestion ? reactions[2] : reactions[1], mood: words.length < 25 ? 'distracted' : 'engaged' }
  ];
}
