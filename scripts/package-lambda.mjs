#!/usr/bin/env node
import { build } from 'esbuild';
import archiver from 'archiver';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const lambdaName = process.argv[2];
if (!lambdaName) {
  console.error('Usage: pnpm package:save-auditlog');
  process.exit(1);
}

const entry = join(root, 'src', 'lambdas', lambdaName, 'handler.ts');
const tmpDir = join(root, 'dist', 'tmp', lambdaName);
const bundledFile = join(tmpDir, 'index.mjs');
const outFile = join(root, 'dist', `${lambdaName}.zip`);

await mkdir(tmpDir, { recursive: true });

try {
  console.log(`[1/2] Bundling ${lambdaName}...`);
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    external: ['pg-native'],
    outfile: bundledFile,
    minify: true,
  });

  console.log(`[2/2] Creating archive...`);
  await new Promise((resolve, reject) => {
    const output = createWriteStream(outFile);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.file(bundledFile, { name: 'index.mjs' });
    archive.finalize();
  });
} finally {
  await rm(join(root, 'dist', 'tmp'), { recursive: true, force: true });
}

console.log(`Done: dist/${lambdaName}.zip`);
