import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';

const distFile = (name: string) => path.resolve('dist', name.replace(/^\//, ''));

test('production exposes one manifest with decodable Android install icons', async () => {
  const html = readFileSync(distFile('index.html'), 'utf8');
  const links = html.match(/<link\b[^>]*rel="manifest"[^>]*>/g) ?? [];
  assert.equal(links.length, 1, 'Multiple manifests can select different install metadata');
  const href = links[0].match(/href="([^"]+)"/)?.[1];
  assert.ok(href);
  const manifest = JSON.parse(readFileSync(distFile(href), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((entry: { sizes: string; type: string }) =>
      entry.sizes === `${size}x${size}` && entry.type === 'image/png'
    );
    assert.ok(icon, `Missing ${size}px PNG icon`);
    const { info } = await sharp(distFile(icon.src)).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, size);
    assert.equal(info.height, size);
  }
  const appleIcon = await sharp(distFile('apple-touch-icon.png')).metadata();
  assert.equal(appleIcon.format, 'png');
});

test('service worker installation stays below 50 files and 6 MiB', () => {
  const worker = readFileSync(distFile('sw.js'), 'utf8');
  const files = [...worker.matchAll(/url:"([^"]+)"/g)].map(match => match[1]);
  assert.ok(files.length > 0, 'Expected a generated precache manifest');
  assert.ok(files.length < 50, `Installation waits for ${files.length} downloads`);
  assert.ok(files.some(file => file.endsWith('.pbf')), 'Barcelona basemap must remain available offline');
  const bytes = files.reduce((total, file) => total + statSync(distFile(file)).size, 0);
  assert.ok(bytes < 6 * 1024 * 1024, `Installation requires ${bytes} bytes`);
});
