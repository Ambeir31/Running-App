// Bundles web-artifact/main.ts (+ src/domain) into a single index.html (web-artifact/dist/index.html).
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const out = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'main.ts')], bundle: true, minify: true, format: 'iife', target: 'es2019', write: false });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8').replace('/*BUNDLE*/', () => js);
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), html);
console.log(`web-artifact/dist/index.html (${(html.length / 1024).toFixed(0)} KB)`);
