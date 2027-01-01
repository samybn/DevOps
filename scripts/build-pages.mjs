import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);

// Contournement propre du lockfile généré sous Windows sur les runners Linux (Cloudflare Pages)
if (
  process.platform === 'linux' &&
  process.arch === 'x64' &&
  !existsSync('node_modules/@rollup/rollup-linux-x64-gnu')
) {
  const rollupPkgPath = require.resolve('rollup/package.json', {
    paths: ['.', './frontend'],
  });
  const rollupVersion = require(rollupPkgPath).version;
  console.info(
    `[build:pages] Installation de @rollup/rollup-linux-x64-gnu@${rollupVersion}...`
  );
  execSync(
    `npm install --no-save --package-lock=false "@rollup/rollup-linux-x64-gnu@${rollupVersion}"`,
    { stdio: 'inherit' }
  );
}

execSync('npm run build -w frontend', { stdio: 'inherit' });
