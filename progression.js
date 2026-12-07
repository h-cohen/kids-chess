export function canPlay(trail, index, completed) {
  const activity = trail[index];
  if (!activity) return false;
  if (completed.has(activity.id)) return true;
  const first = trail.findIndex(entry => !completed.has(entry.id));
  if (index === first) return true;
  return index > first && index <= first + 2 && Boolean(activity.number) &&
    Boolean(trail[first]?.number) && activity.world === trail[first].world &&
    !trail.slice(first + 1, index).some(entry => !entry.number && !completed.has(entry.id));
}
