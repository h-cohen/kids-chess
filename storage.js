export const ENDPOINT = 'https://script.google.com/macros/s/AKfycbxkwqT_OKOyCBmOL01sjYdtrUbqQGkC8UY3jUJ0bulrGt5RjQq7E_51ZvyBWH-w8_0U/exec';

export const avatars = [
  {id:'fox', emoji:'🦊', label:'Fox', color:'#ffe2cd'},
  {id:'frog', emoji:'🐸', label:'Frog', color:'#def4d3'},
  {id:'bear', emoji:'🐻', label:'Bear', color:'#f6e4d3'},
  {id:'owl', emoji:'🦉', label:'Owl', color:'#f4e7fb'},
  {id:'rabbit', emoji:'🐰', label:'Rabbit', color:'#f5dcf2'},
  {id:'panda', emoji:'🐼', label:'Panda', color:'#e3ebff'},
  {id:'cat', emoji:'🐱', label:'Cat', color:'#fff0bf'},
  {id:'penguin', emoji:'🐧', label:'Penguin', color:'#d9f2ff'},
];

export const avatarOf = profile => avatars.find(avatar => profile?.CompletedJSON.includes('avatar_' + avatar.id)) ?? avatars[0];
const key = name => name.trim().toLowerCase();
export const stateKey = 'checkmate-trail-v1';
const roundPrefix = 'checkmate-trail-round:';
const version = () => globalThis.crypto.randomUUID();
const browserStorage = () => { try { return globalThis.localStorage; } catch { return undefined; } };

function normalize(data) {
  if (typeof data?.KidName !== 'string' || !data.KidName.trim()) return null;
  let completed = data.CompletedJSON;
  if (typeof completed === 'string') {
    try { completed = JSON.parse(completed); } catch { completed = []; }
  }
  return {
    KidName:data.KidName.trim(), CurrentLevel:Math.max(1, Number(data.CurrentLevel) || 1),
    Stars:Math.max(0, Number(data.Stars) || 0),
    CompletedJSON:Array.isArray(completed) ? [...new Set(completed.filter(item => typeof item === 'string'))] : [],
  };
}

function merge(local, remote, writable) {
  const avatar = writable ? local : remote.CompletedJSON.some(id => id.startsWith('avatar_')) ? remote : local;
  const avatarId = avatar.CompletedJSON.find(id => id.startsWith('avatar_'));
  const completed = new Set([...local.CompletedJSON, ...remote.CompletedJSON]
    .filter(id => !id.startsWith('avatar_') || id === avatarId));
  const riddleStars = [...completed].filter(id => /^level_\d+_\d+$/.test(id)).length;
  return {
    KidName:remote.KidName, CurrentLevel:Math.max(local.CurrentLevel, remote.CurrentLevel),
    Stars:Math.max(riddleStars, local.Stars, remote.Stars), CompletedJSON:[...completed],
  };
}

export class StorageService {
  constructor(publish, {storage = browserStorage(), request = (...args) => fetch(...args),
    endpoint = ENDPOINT, schedule = (run, delay) => setTimeout(run, delay),
    cancel = timer => clearTimeout(timer)} = {}) {
    this.publish = publish;
    this.storage = storage;
    this.request = request;
    this.endpoint = endpoint;
    this.schedule = schedule;
    this.cancel = cancel;
    this.retryDelay = 2000;
    this.profiles = new Map();
    this.pending = new Map();
    this.stats = Object.create(null);
    this.unsavedRounds = new Map();
    this.refresh();
  }

  refresh() {
    if (this.localError) return;
    let saved;
    try { saved = JSON.parse(this.storage?.getItem(stateKey) ?? 'null'); } catch { return; }
    if (!saved) return;
    this.pending = new Map(Array.isArray(saved.pending) ? saved.pending : []);
    this.stats = Object.assign(Object.create(null), saved.stats);
    for (const row of Array.isArray(saved.profiles) ? saved.profiles : []) {
      const other = normalize(row);
      if (!other) continue;
      const id = key(other.KidName);
      const local = this.profiles.get(id);
      this.profiles.set(id, local ? merge(local, other, false) : other);
    }
  }

  list() {
    return [...this.profiles.values()].sort((a,b) => a.KidName.localeCompare(b.KidName));
  }

  get(name) {
    return name ? this.profiles.get(key(name)) : undefined;
  }

  persist() {
    try {
      this.storage.setItem(stateKey, JSON.stringify({profiles:this.list(), pending:[...this.pending], stats:this.stats}));
      this.localError = false;
    } catch {
      this.localError = true;
    }
  }

  saveRound(name, checkpoint) {
    const id = key(name);
    try {
      this.storage.setItem(roundPrefix + id, JSON.stringify(checkpoint));
      this.unsavedRounds.delete(id);
      return true;
    } catch {
      this.unsavedRounds.set(id, checkpoint);
      return false;
    }
  }

  getRound(name) {
    const id = key(name);
    if (this.unsavedRounds.has(id)) return this.unsavedRounds.get(id);
    try {
      return JSON.parse(this.storage?.getItem(roundPrefix + id) ?? 'null');
    } catch {
      return null;
    }
  }

  update(profile) {
    const id = key(profile.KidName);
    this.profiles.set(id, profile);
    this.pending.set(id, version());
    this.persist();
    this.sync();
  }

  create(name, avatar) {
    this.refresh();
    if (this.get(name)) return this.get(name);
    const profile = normalize({KidName:name, CurrentLevel:1, Stars:0, CompletedJSON:['avatar_' + avatar]});
    if (!profile) throw new Error('Enter a nickname to play.');
    this.update(profile);
    return profile;
  }

  streak(name) {
    return this.stats[key(name)]?.streak ?? 0;
  }

  breakStreak(name) {
    this.refresh();
    this.stats[key(name)] = {streak:0};
    this.persist();
  }

  complete(name, activity, clean) {
    this.refresh();
    const profile = this.get(name);
    if (profile.CompletedJSON.includes(activity.id)) return false;
    const riddle = Number.isInteger(activity.number);
    const updated = {
      ...profile, CurrentLevel:riddle ? Math.max(profile.CurrentLevel, activity.number + 1) : profile.CurrentLevel,
      Stars:profile.Stars + Number(riddle), CompletedJSON:[...profile.CompletedJSON, activity.id],
    };
    if (riddle) this.stats[key(name)] = {streak:clean ? this.streak(name) + 1 : 0};
    this.update(updated);
    return true;
  }

  sync() {
    if (this.running) return this.running;
    this.cancel(this.retryTimer);
    this.retryTimer = null;
    this.publish('syncing');
    const synchronize = () => this.synchronize();
    this.running = Promise.resolve().then(() => {
      const locks = globalThis.navigator?.locks;
      return locks ? locks.request(stateKey + ':sync', synchronize) : synchronize();
    }).then(() => {
      this.retryDelay = 2000;
      this.publish('synced');
    }).catch(() => {
      if (this.pending.size) {
        this.retryTimer = this.schedule(() => this.sync(), this.retryDelay);
        this.retryTimer?.unref?.();
        this.retryDelay = Math.min(this.retryDelay * 2, 60000);
      }
      this.publish(this.localError ? 'unavailable' : 'local');
    }).finally(() => { this.running = null; });
    return this.running;
  }

  async synchronize() {
    this.refresh();
    const result = await this.request(this.endpoint, {signal:AbortSignal.timeout(7000), cache:'no-store'});
    if (!result.ok) throw new Error('Profile list unavailable');
    const body = await result.json();
    const profiles = Array.isArray(body) ? body : body.profiles ?? body.data;
    if (!Array.isArray(profiles)) throw new Error('Unexpected profile list');

    this.refresh();
    for (const row of profiles) {
      const remote = normalize(row);
      if (!remote) continue;
      const id = key(remote.KidName);
      const local = this.profiles.get(id);
      if (!local) {
        this.profiles.set(id, remote);
        continue;
      }
      const merged = merge(local, remote, this.pending.has(id));
      this.profiles.set(id, merged);
      const missingProgress = merged.CurrentLevel > remote.CurrentLevel || merged.Stars > remote.Stars ||
        merged.CompletedJSON.some(item => !item.startsWith('avatar_') && !remote.CompletedJSON.includes(item));
      if (missingProgress && !this.pending.has(id)) this.pending.set(id, version());
    }
    this.persist();

    while (this.pending.size) {
      const [id, uploadedVersion] = this.pending.entries().next().value;
      const response = await this.request(this.endpoint, {
        method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify(this.profiles.get(id)), signal:AbortSignal.timeout(7000), keepalive:true,
      });
      if (!response.ok) throw new Error('Profile save failed');
      const reply = await response.json();
      if (reply == null || reply.error || reply.success === false || reply.ok === false || reply.status === 'error') {
        throw new Error('Profile save rejected');
      }
      this.refresh();
      if (this.pending.get(id) === uploadedVersion) this.pending.delete(id);
      this.persist();
    }
  }
}
