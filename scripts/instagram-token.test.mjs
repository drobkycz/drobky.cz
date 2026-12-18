import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveToken } from './instagram-token.mjs';

test('Instagram token rotation, retry and manual replacement', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'state');
  const get = (hours, seed = 'original') => resolveToken(seed, 'ab'.repeat(32), file, hours * 3600000);
  const first = await get(0);
  await first.initialize();
  const request = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.searchParams.get('access_token'), 'original');
    assert.equal(url.searchParams.get('grant_type'), 'ig_refresh_token');
    return Response.json({access_token:'rotated'});
  });
  assert.equal((await get(24)).token, 'original');
  assert.equal(request.mock.callCount(), 0);
  assert.equal((await get(25)).token, 'rotated');
  assert.equal((await get(744)).token, 'rotated');
  assert.equal(request.mock.callCount(), 1);
  assert.doesNotMatch(await readFile(file, 'utf8'), /original|rotated/);
  request.mock.mockImplementation(async () => Response.json({error:{code:190}}, {status:400}));
  assert.deepEqual(await get(745), {token:'rotated',refreshFailed:true});
  assert.equal((await get(746, 'manual')).token, 'manual');
});
