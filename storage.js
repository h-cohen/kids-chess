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
const stateKey = 'checkmate-trail-v1';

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
  const completed = new Set([...local.CompletedJSON, ...remote.CompletedJSON].filter(id => !id.startsWith('avatar_')));
  completed.add('avatar_' + avatarOf(avatar).id);
  const riddleStars = [...completed].filter(id => /^level_\d+_\d+$/.test(id)).length;
  return {
    KidName:local.KidName, CurrentLevel:Math.max(local.CurrentLevel, remote.CurrentLevel),
    Stars:Math.max(riddleStars, local.Stars, remote.Stars), CompletedJSON:[...completed],
  };
}

export class StorageService {
  constructor(publish, {storage = localStorage, request = (...args) => fetch(...args), endpoint = ENDPOINT} = {}) {
    this.publish = publish;
    this.storage = storage;
    this.request = request;
    this.endpoint = endpoint;
    let saved;
    try { saved = JSON.parse(this.storage.getItem(stateKey)); } catch { saved = null; }
    this.profiles = new Map((saved?.profiles ?? []).map(normalize).filter(Boolean).map(profile => [key(profile.KidName), profile]));
    this.pending = new Map(saved?.pending ?? []);
    this.stats = saved?.stats ?? {};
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
    } catch {
      this.localError = true;
    }
  }

  update(profile) {
    const id = key(profile.KidName);
    this.profiles.set(id, profile);
    this.pending.set(id, (this.pending.get(id) ?? 0) + 1);
    this.persist();
    this.sync();
  }

  create(name, avatar) {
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
    this.stats[key(name)] = {streak:0};
    this.persist();
  }

  complete(name, activity, clean) {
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
    this.publish('syncing');
    this.running = this.synchronize().catch(() => {
      this.publish(this.localError ? 'unavailable' : 'local');
    }).finally(() => { this.running = null; });
    return this.running;
  }

  async synchronize() {
    const result = await this.request(this.endpoint, {signal:AbortSignal.timeout(7000), cache:'no-store'});
    if (!result.ok) throw new Error('Profile list unavailable');
    const body = await result.json();
    const profiles = Array.isArray(body) ? body : body.profiles ?? body.data;
    if (!Array.isArray(profiles)) throw new Error('Unexpected profile list');
    for (const row of profiles) {
      const remote = normalize(row);
      if (!remote) continue;
      const id = key(remote.KidName);
      const local = this.profiles.get(id);
      this.profiles.set(id, local ? merge(local, remote, this.pending.has(id)) : remote);
    }
    this.persist();
    while (this.pending.size) {
      const [id, version] = this.pending.entries().next().value;
      const response = await this.request(this.endpoint, {
        method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify(this.profiles.get(id)), signal:AbortSignal.timeout(7000),
      });
      if (!response.ok) throw new Error('Profile save failed');
      const reply = await response.json();
      if (reply == null || reply.error || reply.success === false || reply.ok === false || reply.status === 'error') {
        throw new Error('Profile save rejected');
      }
      if (this.pending.get(id) === version) this.pending.delete(id);
      this.persist();
    }
    this.publish('synced');
  }
}
