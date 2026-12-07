export function chapterTrail(chapter) {
  const practice = chapter.practice ?? [];
  return [
    ...chapter.levels.flatMap((level, index) => [level, ...practice.filter(game => game.after === index + 1)]),
    chapter.boss,
  ];
}
