import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaultLanguage, text, activityText } from '../language.js';

test('Hebrew is the default and dynamic status text follows the language selection', () => {
  assert.equal(defaultLanguage, 'he');
  assert.equal(text('he', 'movesLeft', 2), 'נותרו 2 מהלכים');
  assert.equal(text('en', 'movesLeft', 2), '2 moves left');
});

test('all chapter names, riddles and battles have concise Hebrew text', async () => {
  const {chapters} = JSON.parse(await readFile(new URL('../levels.json', import.meta.url)));
  for (const chapter of chapters) {
    for (const field of ['title', 'place']) {
      assert.match(activityText('he', chapter, field), /\p{Script=Hebrew}/u);
      assert.equal(activityText('en', chapter, field), chapter[field]);
    }
    for (const activity of [...chapter.levels, chapter.boss]) {
      assert.match(activityText('he', activity, 'title'), /\p{Script=Hebrew}/u, activity.id);
      for (const lang of ['he', 'en']) {
        const instruction = activityText(lang, activity, 'instruction');
        assert.ok(instruction.trim().split(/\s+/).length < 12, activity.id);
        if (lang === 'he') assert.match(instruction, /\p{Script=Hebrew}/u, activity.id);
      }
    }
  }
});
