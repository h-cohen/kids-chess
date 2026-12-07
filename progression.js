export function canPlay(trail, index, completed) {
  const activity = trail[index];
  if (!activity) return false;
  if (completed.has(activity.id)) return true;
  const first = trail.findIndex(entry => !completed.has(entry.id));
  if (index === first) return true;
  const canSkip = entry => Boolean(entry?.number || entry?.matchNumber);
  return index > first && index <= first + 2 && canSkip(activity) &&
    canSkip(trail[first]) && activity.world === trail[first].world &&
    !trail.slice(first + 1, index).some(entry => !canSkip(entry) && !completed.has(entry.id));
}
