const fs = require('fs');
const path = require('path');

const t0 = Date.now();
const projectRoot = path.resolve(__dirname, '..');
const srcDir = path.join(projectRoot, 'frontend');
const destDir = path.join(projectRoot, 'server', 'frontend');
const uploadsDir = path.join(projectRoot, 'server', 'uploads');

function listSafe(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

console.log('[deploy-sync] Starting frontend sync', JSON.stringify({
  time: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  cwd: process.cwd(),
  projectRoot,
  rootEntries: listSafe(projectRoot),
  srcIndexExists: fs.existsSync(path.join(srcDir, 'index.html')),
  destIndexExistsBefore: fs.existsSync(path.join(destDir, 'index.html')),
  uploadsExists: fs.existsSync(uploadsDir)
}));

if (fs.existsSync(path.join(srcDir, 'index.html'))) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.cpSync(srcDir, destDir, { recursive: true });
  const destCount = listSafe(destDir).length;
  console.log(`[deploy-sync] Synced frontend -> ${path.relative(projectRoot, destDir)} (${destCount} top entries) in ${Date.now() - t0}ms`);
} else if (fs.existsSync(path.join(destDir, 'index.html'))) {
  console.log(`[deploy-sync] Source frontend/ absent; using pre-bundled server/frontend/ (${Date.now() - t0}ms)`);
} else {
  console.warn('[deploy-sync] WARNING: Neither frontend/index.html nor server/frontend/index.html exists!', {
    srcDir,
    destDir
  });
}
