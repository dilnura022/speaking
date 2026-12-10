import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalAudience, buildLocalFeedback } from '../src/lib/advanced-analysis.ts';

test('local speech feedback returns bounded metrics and actionable guidance', () => {
  const text = 'Avvalo, men ushbu g‘oyani tushuntiraman. Masalan, maktabda bu juda foydali. Xulosa qilib aytganda, birgalikda ishlash natijani yaxshilaydi.';
  const result = buildLocalFeedback(text, 'uz', 125, 1);
  for (const key of ['clarity', 'structure', 'vocabulary', 'completeness']) {
    assert.equal(Number.isInteger(result[key]), true);
    assert.ok(result[key] >= 0 && result[key] <= 100);
  }
  assert.ok(result.strengths.length > 0);
  assert.equal(result.source, 'local');
});

test('virtual audience returns three safe, language-matched reactions', () => {
  const audience = buildLocalAudience('First, I want to explain my idea. For example, it helps students. In conclusion, teamwork matters.', 'en');
  assert.equal(audience.length, 3);
  assert.ok(audience.every(person => ['engaged', 'thinking', 'distracted'].includes(person.mood)));
  assert.ok(audience.every(person => person.reaction.length > 0));
});
