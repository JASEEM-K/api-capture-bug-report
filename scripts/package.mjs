import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const distDir = resolve(rootDir, 'dist');
const releaseDir = resolve(rootDir, 'release');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const archiveName = `${pkg.name}-v${pkg.version}.zip`;
const archivePath = resolve(releaseDir, archiveName);

if (!existsSync(distDir)) {
  console.error('dist/ directory not found. Run "npm run build" first.');
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });
if (existsSync(archivePath)) {
  rmSync(archivePath, { force: true });
}

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `$ProgressPreference = 'SilentlyContinue'; Compress-Archive -Path '${distDir}\\*' -DestinationPath '${archivePath}' -Force`,
    ],
    { stdio: 'inherit' },
  );
} else {
  execFileSync('zip', ['-r', '-q', archivePath, '.'], { cwd: distDir, stdio: 'inherit' });
}

console.log(`Packaged extension: release/${archiveName}`);
