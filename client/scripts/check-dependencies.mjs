// A partial node_modules installation otherwise produces a misleading Vite import error.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
try {
  const manifestPath = require.resolve('lucide-react/package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entry = manifest.exports?.['.']?.import || manifest.module;
  if (typeof entry !== 'string' || !existsSync(resolve(dirname(manifestPath), entry))) {
    throw new Error('Lucide ESM entry is missing');
  }
  require.resolve('lucide-react');
} catch {
  console.error('\nKhông tìm thấy hoặc cài đặt lucide-react chưa đầy đủ.');
  console.error('Dừng Vite, sau đó chạy tại thư mục gốc dự án:');
  console.error('  npm ci --prefix client --legacy-peer-deps');
  console.error('  npm --prefix client run dev -- --force\n');
  process.exitCode = 1;
}
