import { courseDefinitions } from './curriculum.js';

export const ENDPOINT = 'https://script.google.com/macros/s/AKfycbwxEoEQf_Q_an0-E_rMvdlcRJjHqT59hjWjYVHaF-Hf8iP5efm56bPRYRqkfX83aTyJrA/exec';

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
async function profileHash(id) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}
export const stateKey = 'checkmate-trail-v1';
const roundPrefix = 'checkmate-trail-round:';
const roundKey = (name, course) => (!course || course === 'basic' ? roundPrefix : `checkmate-trail-round-${course}:`) + key(name);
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

function decodeCloudProfiles(rows) {
  if (!rows.length || rows.some(row => typeof row?.KidName === 'string')) return rows;
  // Legacy deployments can mistake the first player row for the column headers.
  const names = Object.keys(rows[0] ?? {});
  const completion = names.find(name => {
    try { return Array.isArray(JSON.parse(name)); } catch { return false; }
  });
  const timestamp = names.find(name => /^\d{4}-\d{2}-\d{2}T/.test(name));
  const nickname = names.find(name => ![completion,timestamp,'0','1'].includes(name));
  if (names.length !== 5 || !nickname || !completion || !timestamp || !names.includes('0') || !names.includes('1')) {
    throw new Error('Unrecognized profile columns');
  }
  const decoded = rows.map(row => ({
    KidName:row[nickname], CurrentLevel:row['1'], Stars:row['0'], CompletedJSON:row[completion],
  })).filter(row => typeof row.KidName === 'string' && Number(row.CurrentLevel) >= 1 && Number(row.Stars) >= 0);
  return [{KidName:nickname,CurrentLevel:1,Stars:0,CompletedJSON:completion}, ...decoded];
}

function merge(local, remote, writable) {
  const avatar = writable ? local : remote.CompletedJSON.some(id => id.startsWith('avatar_')) ? remote : local;
  const avatarId = avatar.CompletedJSON.find(id => id.startsWith('avatar_'));
  const completed = new Set([...local.CompletedJSON, ...remote.CompletedJSON]
    .filter(id => !id.startsWith('avatar_') || id === avatarId));
  const localRiddles = new Set(local.CompletedJSON.filter(id => /^level_\d+_\d+$/.test(id)));
  const remoteRiddles = new Set(remote.CompletedJSON.filter(id => /^level_\d+_\d+$/.test(id)));
  const remoteOnly = [...remoteRiddles].filter(id => !localRiddles.has(id)).length;
  const localOnly = [...localRiddles].filter(id => !remoteRiddles.has(id)).length;
  return {
    KidName:remote.KidName, CurrentLevel:Math.max(local.CurrentLevel, remote.CurrentLevel),
    Stars:Math.max(local.Stars + remoteOnly, remote.Stars + localOnly), CompletedJSON:[...completed],
  };
}

export class StorageService {
  constructor(publish, {storage = browserStorage(), request = (...args) => fetch(...args),
    endpoint = ENDPOINT, schedule = (run, delay) => setTimeout(run, delay),
    cancel = timer => clearTimeout(timer), activity} = {}) {
    this.publish = publish;
    this.storage = storage;
    this.request = request;
    this.endpoint = endpoint;
    this.schedule = schedule;
    this.cancel = cancel;
    this.activity = activity;
    this.retryDelay = 2000;
    this.profiles = new Map();
    this.pending = new Map();
    this.revisions = new Map();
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
    const revisions = new Map(Array.isArray(saved.revisions) ? saved.revisions : []);
    for (const [id, state] of revisions) {
      if (state.deleted) this.profiles.delete(id);
    }
    for (const row of Array.isArray(saved.profiles) ? saved.profiles : []) {
      const other = normalize(row);
      if (!other) continue;
      const id = key(other.KidName);
      const local = this.profiles.get(id);
      if (revisions.get(id)?.deleted) continue;
      const unchanged = revisions.get(id)?.revision === this.revisions.get(id)?.revision;
      this.profiles.set(id, local && unchanged ? merge(local, other, false) : other);
    }
    this.revisions = revisions;
  }

  list() {
    return [...this.profiles.values()].sort((a,b) => a.KidName.localeCompare(b.KidName));
  }

  get(name) {
    return name ? this.profiles.get(key(name)) : undefined;
  }

  acceptsName(name) {
    return !this.revisions.get(key(name))?.deleted;
  }

  revision(name) {
    return this.revisions.get(key(name))?.revision;
  }

  persist() {
    try {
      this.storage.setItem(stateKey, JSON.stringify({profiles:this.list(), pending:[...this.pending], stats:this.stats, revisions:[...this.revisions]}));
      this.localError = false;
    } catch {
      this.localError = true;
    }
  }

  saveRound(name, checkpoint, course) {
    const id = roundKey(name, course);
    try {
      this.storage.setItem(id, JSON.stringify(checkpoint));
      this.unsavedRounds.delete(id);
      return true;
    } catch {
      this.unsavedRounds.set(id, checkpoint);
      return false;
    }
  }

  getRound(name, course) {
    const id = roundKey(name, course);
    if (this.unsavedRounds.has(id)) return this.unsavedRounds.get(id);
    try {
      return JSON.parse(this.storage?.getItem(id) ?? 'null');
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
    if (!this.acceptsName(name)) throw new Error('retired');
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
    if (!profile || profile.CompletedJSON.includes(activity.id)) return false;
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

    await this.mergeCloud(decodeCloudProfiles(profiles), body.revisions);
    this.persist();

    await this.uploadProfiles();
    this.activitySupported = body.activity === 1;
    if (this.activitySupported && this.activity) {
      await this.uploadActivity();
      await this.uploadProfiles();
    }
  }

  async uploadProfiles() {
    while (this.pending.size) {
      const [id, uploadedVersion] = this.pending.entries().next().value;
      const profile = this.profiles.get(id);
      const revision = this.revisions.get(id)?.revision;
      const response = await this.request(this.endpoint, {
        method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify(revision ? {...profile,Revision:revision} : profile), signal:AbortSignal.timeout(7000), keepalive:true,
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

  async uploadActivity() {
    for (const entry of this.activity.pending().slice(0,12)) {
      const {KidName,device,week,seconds,lastPlayed,revision} = entry;
      if (!this.get(KidName) || (this.revision(KidName) ?? '') !== revision) {
        this.activity.acknowledge(entry);
        continue;
      }
      try {
        const response = await this.request(this.endpoint, {
          method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'}, signal:AbortSignal.timeout(7000),
          body:JSON.stringify({action:'activity.record',KidName,device,week,seconds,lastPlayed,revision}),
        });
        if (!response.ok) break;
        const reply = await response.json();
        if (!reply.ok && reply.error !== 'stale_profile' && reply.error !== 'invalid') break;
        this.activity.acknowledge(entry);
      } catch {
        break;
      }
    }
  }

  async mergeCloud(rows, revisions) {
    const cloud = new Map();
    for (const row of rows) {
      const profile = normalize(row);
      if (!profile) continue;
      const id = key(profile.KidName);
      const prior = cloud.get(id);
      cloud.set(id,prior ? merge(prior,profile,false) : profile);
    }
    this.refresh();
    if (revisions && Object.keys(revisions).length) {
      const ids = new Set([...this.profiles.keys(), ...cloud.keys(), ...this.revisions.keys()]);
      const hashes = await Promise.all([...ids].map(async id => [id, await profileHash(id)]));
      this.refresh();
      for (const [id, hash] of hashes) {
        const state = revisions[hash];
        if (!state || state.revision === this.revisions.get(id)?.revision) continue;
        this.revisions.set(id, state);
        this.pending.delete(id);
        const remote = cloud.get(id);
        if (remote && !state.deleted) this.profiles.set(id, remote);
        else this.profiles.delete(id);
        if (state.deleted) this.activity?.forget(id);
        this.stats[id] = {streak:state.streak ?? 0};
        for (const course of courseDefinitions) this.saveRound(id,null,course.id);
      }
    }
    for (const [id, remote] of cloud) {
      if (this.revisions.get(id)?.deleted) continue;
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
  }
}
