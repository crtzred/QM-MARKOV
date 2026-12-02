const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');

// Inline external stylesheet
html = html.replace(
  '<link rel="stylesheet" href="styles.css">',
  () => '<style>' + fs.readFileSync(path.join(root, 'dist/styles.css'), 'utf8') + '</style>'
);

// Inline external scripts
for (const file of ['math.js', 'app.js']) {
  html = html.replace(
    `<script src="${file}" defer></script>`,
    () => '<script defer>' + fs.readFileSync(path.join(root, 'dist', file), 'utf8') + '</script>'
  );
}

// Inline scripts must execute after the document exists; move them to the end of body.
const scripts = html.match(/<script defer>[\s\S]*?<\/script>/g);
html = html
  .replace(/<script defer>[\s\S]*?<\/script>/g, '')
  .replace(
    '</body>',
    scripts.join('').replaceAll('<script defer>', '<script>') + '</body>'
  );

fs.writeFileSync(path.join(root, 'markov-lab.html'), html);
console.log('Created dependency-free markov-lab.html');