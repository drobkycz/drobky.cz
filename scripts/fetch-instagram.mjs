import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outputPath = path.resolve(__dirname, '../src/data/instagram.json');

const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
const userId = process.env.INSTAGRAM_USER_ID;
const apiVersion = process.env.INSTAGRAM_GRAPH_VERSION || 'v24.0';

const directory = path.resolve(__dirname, '../public/instagram');

if (!token) throw new Error('Missing INSTAGRAM_ACCESS_TOKEN');

async function cacheImage(item) {
  const url = item.thumbnail_url || (item.media_type !== 'VIDEO' && item.media_url);
  if (!url) throw new Error('Missing preview for ' + item.id);
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('Instagram image HTTP ' + response.status);
  const data = await sharp(Buffer.from(await response.arrayBuffer()))
    .rotate().resize({ width: 1080, withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  const name = createHash('sha256').update(data).digest('hex') + '.webp';
  await writeFile(path.join(directory, name), data);
  return '/instagram/' + name;
}

const fields = ['id', 'caption', 'media_type', 'media_url', 'thumbnail_url', 'permalink', 'timestamp'].join(',');
const endpoint = userId ? `${userId}/media` : 'me/media';
const urls = [
  `https://graph.instagram.com/${endpoint}?fields=${fields}&limit=12&access_token=${token}`,
  `https://graph.facebook.com/${apiVersion}/${endpoint}?fields=${fields}&limit=12&access_token=${token}`
];

try {

  let json = null;
  const errors = [];

  for (const url of urls) {
    const response = await fetch(url);
    const raw = await response.text();
    const parsed = raw ? JSON.parse(raw) : {};

    if (response.ok && !parsed?.error?.message) {
      json = parsed;
      break;
    }

    errors.push(new URL(url).hostname + " HTTP " + response.status + " code " + parsed?.error?.code);
  }

  if (!json) {
    throw new Error(errors.join(', '));
  }

  if (!json.data?.length) throw new Error('Empty Instagram feed');
  await mkdir(directory, { recursive: true });
  const items = [];
  for (const item of json.data.slice(0, 12)) {
    items.push({
      id: item.id,
      caption: item.caption ?? '',
      image: await cacheImage(item),
      url: item.permalink ?? '',
      mediaType: item.media_type ?? '',
      timestamp: item.timestamp ?? ''
    });
  }

  const existing = JSON.parse(await readFile(outputPath, 'utf8'));
  if (JSON.stringify(existing.items) !== JSON.stringify(items)) {
    const payload = { updatedAt: new Date().toISOString(), items };
    await writeFile(outputPath, JSON.stringify(payload, null, 2) + '\n');
  }
  for (const name of await readdir(directory)) {
    if (/^[a-f0-9]{64}\.webp$/.test(name) && !items.some(i => i.image === '/instagram/' + name)) {
      await unlink(path.join(directory, name));
    }
  }
  console.log('Instagram cache ready:', items.length);
} catch (error) {
  console.error('Instagram sync failed:', error.message.replaceAll(token, '[redacted]'));
  process.exitCode = 1;
}
