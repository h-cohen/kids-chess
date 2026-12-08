const storageKey = 'checkmate-play-time-v1';
const idleLimit = 60000;
export const reportingZone = 'America/Toronto';
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone:reportingZone, year:'numeric', month:'2-digit', day:'2-digit',
});

export function reportingWeek(timestamp) {
  const dateParts = Object.fromEntries(dayFormat.formatToParts(timestamp).map(part => [part.type, part.value]));
  const day = new Date(Date.UTC(Number(dateParts.year), Number(dateParts.month)-1, Number(dateParts.day)));
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay()+6)%7);
  return day.toISOString().slice(0,10);
}

function firstNewWeek(low, high, week) {
  while (high-low > 1) {
    const mid = Math.floor((low+high)/2);
    if (reportingWeek(mid) === week) low = mid;
    else high = mid;
  }
  return high;
}

function availableStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function deviceId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
}

export class PlayTime {
  constructor({storage = availableStorage(), now = Date.now} = {}) {
    this.storage = storage;
    this.now = now;
  }

  read() {
    if (!this.localError) {
      try {
        const stored = JSON.parse(this.storage?.getItem(storageKey) ?? 'null');
        if (stored?.device && stored.entries) this.state = stored;
      } catch {}
    }
    return this.state ??= {device:deviceId(), entries:{}};
  }

  write(state) {
    this.state = state;
    try {
      this.storage.setItem(storageKey, JSON.stringify(state));
      this.localError = false;
    } catch {
      this.localError = true;
    }
  }

  start(name, revision) {
    if (this.active?.name === name && this.active.revision === revision) return;
    this.pause();
    const now = this.now();
    this.active = {name, revision, lastSample:now, lastInput:now};
  }

  input() {
    if (!this.active) return;
    const now = this.now();
    this.sample(now);
    this.active.lastInput = now;
  }

  pause() {
    this.sample();
    this.active = null;
  }

  sample(now = this.now()) {
    if (!this.active) return;
    const session = this.active;
    let start = session.lastSample;
    const end = Math.min(now, session.lastInput + idleLimit);
    session.lastSample = now;
    if (end <= start) return;
    const state = this.read();
    while (start < end) {
      const week = reportingWeek(start);
      const stop = reportingWeek(end-1) === week ? end : firstNewWeek(start,end,week);
      const id = JSON.stringify([session.name.trim().toLowerCase(),session.revision ?? '',week]);
      const prior = state.entries[id];
      state.entries[id] = {
        KidName:session.name, revision:session.revision ?? '', week,
        ms:(prior?.ms ?? 0)+stop-start, uploaded:prior?.uploaded ?? 0, lastPlayed:stop-1,
      };
      start = stop;
    }
    this.write(state);
  }

  pending() {
    const {device, entries} = this.read();
    return Object.entries(entries).flatMap(([id,entry]) => {
      const seconds = Math.floor(entry.ms/1000);
      return seconds > entry.uploaded ? [{...entry,id,device,seconds}] : [];
    });
  }

  acknowledge(entry) {
    const state = this.read();
    const record = state.entries[entry.id];
    if (!record) return;
    record.uploaded = Math.max(record.uploaded, entry.seconds);
    this.write(state);
  }

  forget(name) {
    const state = this.read();
    const key = name.trim().toLowerCase();
    for (const [id,record] of Object.entries(state.entries)) {
      if (record.KidName.trim().toLowerCase() === key) delete state.entries[id];
    }
    this.write(state);
  }
}
