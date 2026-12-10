import type { Part, Report } from './types';

export const TG = [60, 90, 120, 60];
export const CARD = { no: '8600 1234 5678 9012', name: 'SPEAKUP' };

const FL: Record<string, string[]> = {
  uz: ['e+', 'eh+', 'mm+', 'ya[ʼ’\'`]?ni', 'mana', 'aytaylik', 'xullas', 'nu', 'vot', 'tipa', 'znachit', 'korotche'],
  ru: ['э+', 'эм+', 'мм+', 'ну', 'типа', 'как бы', 'короче', 'значит', 'вот', 'это самое'],
  en: ['um+', 'uh+', 'er', 'like', 'you know', 'so', 'basically', 'actually']
};

export function fmt(s: number): string {
  s = Math.round(s);
  return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
}

export function dayKey(ts: number | Date): string {
  const d = new Date(ts);
  return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function analyze(text: string, fr: number[] | null, tgt: number, lg: string): Report {
  const words = (text.match(/[\p{L}\p{N}ʻ’']+/gu) || []).length;
  const re = new RegExp('(^|[^\\p{L}])(' + (FL[lg] || FL.uz).join('|') + ')(?=[^\\p{L}]|$)', 'giu');

  const parts: Part[] = [];
  let n = 0;
  let pos = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const start = m.index + m[1].length;
    if (start > pos) parts.push({ text: text.slice(pos, start), mark: false });
    parts.push({ text: m[2], mark: true });
    pos = start + m[2].length;
    n++;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos), mark: false });

  const r: Report = { words, fill: n, parts, wpm: null, lp: null, vol: null, tips: [], tgt, score: null, prev: null };
  const q: [number, number][] = [];

  if (fr && fr.length > 20) {
    const sm = fr.map((_, i) => {
      const a = fr.slice(Math.max(0, i - 2), i + 3);
      return sum(a) / a.length;
    });
    const th = Math.max(0.012, Math.min(...sm) * 3);
    const v = sm.map((x) => x > th);
    const a = v.indexOf(true);
    const b = v.lastIndexOf(true);
    if (a >= 0 && b > a) {
      let run = 0;
      let lp = 0;
      const vs: number[] = [];
      for (let i = a; i <= b; i++) {
        if (v[i]) {
          if (run >= 20) lp++;
          run = 0;
          vs.push(fr[i]);
        } else run++;
      }
      const sp = (b - a + 1) / 10;
      r.lp = lp;
      r.vol = sum(vs) / vs.length;
      if (words > 3) r.wpm = Math.round((words / sp) * 60);
    }
    r.dur = fr.length / 10;
    if (r.dur < tgt * 0.5) r.tips.push('tip.short');
  }

  if (r.wpm != null) {
    const d = Math.max(0, 110 - r.wpm, r.wpm - 150);
    q.push([Math.max(0, 100 - d * 1.5), 3]);
    if (r.wpm < 105) r.tips.push('tip.slow');
    if (r.wpm > 155) r.tips.push('tip.fast');
  }
  if (words >= 5) {
    const rate = (n / words) * 100;
    q.push([Math.max(0, 100 - rate * 9), 3]);
    if (n >= 3 && rate > 4) r.tips.push('tip.fill');
  }
  if (r.lp != null) {
    q.push([Math.max(0, 100 - r.lp * 15), 2]);
    if (r.lp >= 2) r.tips.push('tip.pause');
  }
  if (r.vol != null) {
    q.push([r.vol < 0.02 ? 40 : r.vol < 0.035 ? 75 : 100, 1]);
    if (r.vol < 0.025) r.tips.push('tip.quiet');
  }

  let sw = 0;
  let ss = 0;
  q.forEach((x) => {
    ss += x[0] * x[1];
    sw += x[1];
  });
  r.score = sw ? Math.round(ss / sw) : null;
  if (!r.tips.length) r.tips.push('tip.good');
  return r;
}
