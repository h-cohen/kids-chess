import { ENDPOINT } from './storage.js';

export class AdminClient {
  #key;

  constructor(request = (...args) => fetch(...args), endpoint = ENDPOINT) {
    this.request = request;
    this.endpoint = endpoint;
  }

  async signIn(key) {
    this.signOut();
    const response = await this.request(this.endpoint, {cache:'no-store', signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error('offline');
    const capabilities = await response.json();
    if (capabilities?.admin !== 1) throw new Error('setup');
    const profiles = await this.send('admin.list', {}, key);
    this.#key = key;
    return profiles;
  }

  signOut() {
    this.#key = undefined;
  }

  async change(action, fields = {}) {
    if (!this.#key) throw new Error('unauthorized');
    return this.send(action, fields, this.#key);
  }

  async send(action, fields, key) {
    const response = await this.request(this.endpoint, {
      method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
      signal:AbortSignal.timeout(20000),
      body:JSON.stringify({action,adminKey:key,...fields}),
    });
    if (!response.ok) throw new Error('offline');
    const reply = await response.json();
    if (!reply.ok || !Array.isArray(reply.profiles)) throw new Error(reply.error ?? 'offline');
    return reply.profiles;
  }
}
