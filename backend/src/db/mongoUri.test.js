import assert from 'node:assert/strict';
import test from 'node:test';
import { getMongoIdentity } from './mongoUri.js';

test('distinguishes database names on the same MongoDB cluster', () => {
  const settings = getMongoIdentity('mongodb+srv://user:pass@cluster.example.mongodb.net/settings?retryWrites=true');
  const app = getMongoIdentity('mongodb+srv://user:pass@cluster.example.mongodb.net/application?retryWrites=true');

  assert.notEqual(settings, app);
  assert.equal(settings, 'cluster.example.mongodb.net/settings');
});

test('treats different credentials for the same cluster and database as one database', () => {
  const first = getMongoIdentity('mongodb://user:pass@db.example:27017/system');
  const second = getMongoIdentity('mongodb://other:secret@db.example:27017/system');

  assert.equal(first, second);
});

test('rejects MongoDB URIs without an explicit database name', () => {
  assert.equal(getMongoIdentity('mongodb+srv://cluster.example.mongodb.net'), '');
});
