// After `expo export -p web`: fill in the base path in index.html and create 404.html (SPA fallback for GitHub Pages).
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, '..', 'dist');
const base = (process.env.EXPO_BASE_URL || '').replace(/\/$/, '');
const file = path.join(dist, 'index.html');
const html = fs.readFileSync(file, 'utf8').replace(/__BASE__/g, base);
fs.writeFileSync(file, html);
fs.writeFileSync(path.join(dist, '404.html'), html);
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`Web build ready in dist/ (base: "${base || '/'}")`);
