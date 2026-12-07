import test from 'node:test';
import assert from 'node:assert/strict';
import { AdminClient } from '../admin-client.js';

test('admin credentials are never posted to a legacy gameplay endpoint', async () => {
  const calls = [];
  const client = new AdminClient((url, options) => {
    calls.push(options.method);
    return Promise.resolve(Response.json([]));
  });
  await assert.rejects(client.signIn('test-key'), {message:'setup'});
  assert.deepEqual(calls, [undefined]);
});

test('an authenticated admin can remove a specific revision and sign out', async () => {
  const calls = [];
  const client = new AdminClient((_url, options) => {
    const body = options.body && JSON.parse(options.body);
    calls.push(body);
    return Promise.resolve(Response.json(body ? {ok:true,profiles:[]} : {admin:1,profiles:[]}));
  });
  await client.signIn('test-key');
  await client.change('admin.remove', {original:'Tilly', revision:'r1'});
  assert.deepEqual(calls.at(-1), {action:'admin.remove', adminKey:'test-key', original:'Tilly', revision:'r1'});
  client.signOut();
  await assert.rejects(client.change('admin.list'), {message:'unauthorized'});
});
