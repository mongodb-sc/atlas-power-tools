'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createAtlasApiClient } = require('../src/atlasApiClient');

function makeHttpMock(responses) {
  const calls = [];
  const next = function (method, req) {
    calls.push({ method: method, req: req });
    const handler = responses.shift();
    if (!handler) throw new Error('Unexpected HTTP call: ' + method + ' ' + req.url);
    return Promise.resolve(typeof handler === 'function' ? handler(req) : handler);
  };
  return {
    calls: calls,
    get: function (req) { return next('GET', req); },
    post: function (req) { return next('POST', req); },
    patch: function (req) { return next('PATCH', req); }
  };
}

function jsonResp(statusCode, obj) {
  return {
    statusCode: statusCode,
    headers: {},
    body: { text: function () { return JSON.stringify(obj); } }
  };
}

describe('atlasApiClient', () => {
  it('authenticates via OAuth2 Service Account and paginates projects', async () => {
    const http = makeHttpMock([
      jsonResp(200, { access_token: 'tok-123', expires_in: 3600 }),
      jsonResp(200, { results: [{ id: 'p1', name: 'Proj 1' }], totalCount: 2 }),
      jsonResp(200, { results: [{ id: 'p2', name: 'Proj 2' }], totalCount: 2 })
    ]);

    const client = createAtlasApiClient({
      http: http,
      authMode: 'oauth',
      clientId: 'mdb_sa_id_123',
      clientSecret: 'sec_456',
      orgId: 'org1',
      apiVersion: '2025-03-12',
      pageSize: 1
    });

    const projects = await client.listProjects();
    assert.equal(projects.length, 2);
    assert.equal(projects[0].id, 'p1');
    assert.equal(projects[1].id, 'p2');
    // Token requested only once and reused
    assert.equal(http.calls.length, 3);
    assert.equal(http.calls[0].method, 'POST');
    assert.equal(http.calls[1].req.headers.Authorization[0], 'Bearer tok-123');
  });

  it('supports legacy HTTP Digest API key authentication', async () => {
    const http = makeHttpMock([
      jsonResp(200, { results: [{ name: 'c1', stateName: 'IDLE' }], totalCount: 1 })
    ]);

    const client = createAtlasApiClient({
      http: http,
      authMode: 'digest',
      publicKey: 'pub123',
      privateKey: 'priv456',
      orgId: 'org1'
    });

    const clusters = await client.listClusters('p1');
    assert.equal(clusters.length, 1);
    assert.equal(http.calls[0].req.digestAuth, true);
    assert.equal(http.calls[0].req.username, 'pub123');
    assert.equal(http.calls[0].req.password, 'priv456');
  });

  it('sends PATCH bodies as plain JSON numbers, never Extended JSON $numberDouble wrappers', async () => {
    const http = makeHttpMock([
      jsonResp(200, { id: 'c1' })
    ]);
    const client = createAtlasApiClient({
      http: http,
      authMode: 'digest',
      publicKey: 'pub',
      privateKey: 'priv',
      orgId: 'org1',
      apiVersion: '2025-03-12'
    });

    await client.patchCluster('p1', 'test-m10', {
      replicationSpecs: [{ regionConfigs: [{ priority: 7, electableSpecs: { instanceSize: 'M20', nodeCount: 3 } }] }]
    });

    const req = http.calls[0].req;
    assert.equal(typeof req.body, 'string', 'body must be a JSON string, not an object Atlas Functions would EJSON-encode');
    assert.equal(req.encodeBodyAsJSON, undefined);
    assert.doesNotMatch(req.body, /\$numberDouble|\$numberInt|\$numberLong/);
    const parsed = JSON.parse(req.body);
    assert.equal(parsed.replicationSpecs[0].regionConfigs[0].priority, 7);
    assert.equal(parsed.replicationSpecs[0].regionConfigs[0].electableSpecs.nodeCount, 3);
  });

  it('logs responseBody, statusCode, durationMs, and errors (redacting OAuth access_token)', async () => {
    const logged = [];
    const http = makeHttpMock([
      jsonResp(200, { access_token: 'super-secret-jwt', token_type: 'Bearer', expires_in: 3600 }),
      jsonResp(400, { errorCode: 'OUT_OF_CAPACITY', detail: 'No capacity for M20' })
    ]);
    const client = createAtlasApiClient({
      http: http,
      authMode: 'oauth',
      clientId: 'sa-id',
      clientSecret: 'sa-secret',
      orgId: 'org1',
      onRequest: (entry) => logged.push(entry)
    });

    await assert.rejects(() => client.patchCluster('p1', 'c1', { paused: true }), /OUT_OF_CAPACITY|No capacity/);
    assert.equal(logged.length, 2);
    assert.equal(logged[0].source, 'atlas_oauth');
    assert.equal(logged[0].statusCode, 200);
    assert.equal(typeof logged[0].durationMs, 'number');
    assert.equal(logged[0].responseBody.access_token, '[REDACTED]');
    assert.equal(logged[0].responseBody.token_type, 'Bearer');

    assert.equal(logged[1].source, 'atlas_admin_api');
    assert.equal(logged[1].statusCode, 400);
    assert.equal(logged[1].ok, false);
    assert.equal(logged[1].responseBody.errorCode, 'OUT_OF_CAPACITY');
    assert.match(logged[1].error, /No capacity for M20/);
  });
});
