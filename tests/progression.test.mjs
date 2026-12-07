import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlay } from '../progression.js';

const trail = [
  ...Array.from({length:5}, (_,i) => ({id:'a'+i,number:i+1,world:0})),
  {id:'boss1',world:0},
  ...Array.from({length:4}, (_,i) => ({id:'b'+i,number:i+6,world:1})),
  {id:'boss2',world:1},
];
const open = ids => trail.map((_,i) => canPlay(trail, i, new Set(ids))).flatMap((allowed,i) => allowed ? [i] : []);

test('players can skip up to two puzzles from the earliest unfinished puzzle', () => {
  assert.deepEqual(open([]), [0,1,2]);
  assert.deepEqual(open(['a1','a2']), [0,1,2]);
  assert.deepEqual(open(['a0','a1','a2']), [0,1,2,3,4]);
});

test('each boss and the following world require all earlier activities', () => {
  const puzzles = ['a0','a1','a2','a3','a4'];
  assert.deepEqual(open(puzzles), [0,1,2,3,4,5]);
  assert.deepEqual(open([...puzzles,'boss1']), [0,1,2,3,4,5,6,7,8]);
});

test('the skip window stops at a practice match', () => {
  const course = [trail[0], {id:'practice',world:0}, trail[1], trail[2]];
  assert.equal(canPlay(course, 2, new Set()), false);
  assert.equal(canPlay(course, 1, new Set(['a0'])), true);
  assert.equal(canPlay(course, 2, new Set(['a0','practice'])), true);
});

test('every world has practice checkpoints and preserves its original riddle numbers', async () => {
  const { readFile } = await import('node:fs/promises');
  const { chapterTrail } = await import('../curriculum.js');
  const { lessonText } = await import('../lessons.js');
  const { chapters } = JSON.parse(await readFile(new URL('../levels.json', import.meta.url)));
  const course = chapters.flatMap(chapterTrail);
  assert.equal(new Set(course.map(entry => entry.id)).size, 85);
  assert.deepEqual(course.filter(entry => entry.number).map(entry => entry.number),
    Array.from({length:68}, (_,index) => index+1));
  assert.deepEqual(chapters.map(chapter => chapter.practice.length), [2,2,2,3,3]);
  for (const entry of course) {
    if (entry.practiceGoal) assert.ok(entry.lesson, entry.id);
    if (entry.lesson) {
      assert.ok(lessonText(entry.lesson,'he')?.body, entry.id);
      assert.ok(lessonText(entry.lesson,'en')?.body, entry.id);
    }
  }
});
