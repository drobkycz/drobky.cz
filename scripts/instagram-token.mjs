import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const day = 86400000;
export async function resolveToken(seed, keyHex, file, now = Date.now()) {
  if (!seed) throw new Error('Missing Instagram token');
  if (!/^[a-f0-9]{64}$/.test(keyHex ?? '')) throw new Error('Invalid Instagram state key');
  const key = Buffer.from(keyHex, 'hex');
  const id = createHmac('sha256', key).update(seed).digest('hex');
  const raw = await readFile(file, 'utf8').catch(e => {
    if (e.code !== 'ENOENT') throw e;
  });
  const state = raw && JSON.parse(raw);
  async function save(token, due) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(id));
    const data = Buffer.concat([iv, cipher.update(JSON.stringify({token, due})), cipher.final(), cipher.getAuthTag()]);
    await writeFile(file, JSON.stringify({id, data: data.toString('base64')}) + '\n');
  }
  if (state?.id !== id) {
    // A manually replaced secret starts a new cycle. Allow for Meta's minimum age.
    return {token: seed, initialize: () => save(seed, now + 25 * 3600000)};
  }
  const bytes = Buffer.from(state.data, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0,12));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(bytes.subarray(-16));
  const {token, due} = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12,-16)), decipher.final()]).toString());
  if (now < due) return {token};
  const url = new URL('https://graph.instagram.com/refresh_access_token');
  url.search = new URLSearchParams({grant_type:'ig_refresh_token', access_token:token});
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(20000), redirect: 'error'});
    const result = await response.json();
    if (response.ok && typeof result.access_token === 'string' && result.access_token.length > 0) {
      await save(result.access_token, now + 30 * day);
      console.log('Instagram token refreshed');
      return {token: result.access_token};
    }
    console.error('Instagram refresh HTTP', response.status, 'code', Number(result.error?.code));
  } catch {
    console.error('Instagram refresh or state update failed');
  }
  return {token, refreshFailed:true};
}
