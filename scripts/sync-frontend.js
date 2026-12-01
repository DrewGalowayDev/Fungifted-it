const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const srcDir = path.join(projectRoot, 'frontend');
const destDir = path.join(projectRoot, 'server', 'frontend');

if (fs.existsSync(path.join(srcDir, 'index.html'))) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.cpSync(srcDir, destDir, { recursive: true });
  console.log(`Synced frontend -> ${path.relative(projectRoot, destDir)}`);
} else if (fs.existsSync(path.join(destDir, 'index.html'))) {
  console.log('Using existing server/frontend bundle.');
} else {
  console.warn('Warning: frontend/index.html not found.');
}
