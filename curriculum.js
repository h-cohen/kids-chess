export const courseDefinitions = [
  {id:'basic', label:'basicCourse', file:'./levels.json'},
  {id:'basic-ii', label:'basicIICourse', file:'./basic-ii.json'},
  {id:'basic-iii', label:'basicIIICourse', file:'./basic-iii.json'},
];

export function chapterTrail(chapter) {
  const practice = chapter.practice ?? [];
  return [
    ...chapter.levels.flatMap((level, index) => [level, ...practice.filter(game => game.after === index + 1)]),
    chapter.boss,
  ];
}

export function prepareCourse(id, groups) {
  const chapters = groups.map((group, world) => {
    const entries = group.warmup ? [group.warmup, ...group.matches.map(match => ({...match, lesson:group.warmup.lesson}))] : chapterTrail(group);
    const activities = entries.map(entry => ({...entry, world}));
    return {
      ...group, activities, levels:activities.filter(activity => activity.number),
      ...(group.warmup ? {warmup:activities[0], matches:activities.slice(1)} : {boss:activities.at(-1)}),
    };
  });
  return {id, chapters, trail:chapters.flatMap(chapter => chapter.activities)};
}
