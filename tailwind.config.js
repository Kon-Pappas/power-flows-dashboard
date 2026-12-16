// H11 / D55: το CSS της σελίδας χτίζεται από πριν (css/tailwind.css) αντί για το play CDN της Tailwind.
// Ξαναχτίζεται σε κάθε batch που προσθέτει ή αλλάζει κλάσεις στο index.html ή στο dashboard.js:
//   npx tailwindcss@3.4.17 -c tailwind.config.js -i css/tailwind.in.css -o css/tailwind.css --minify
// Το accent μένει σε ένα σημείο (D02): διαβάζεται από το window.ACCENT του index.html.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/window\.ACCENT\s*=\s*(\{[^}]*\})/);
if (!m) throw new Error('window.ACCENT not found in index.html');
const ACCENT = Function(`return (${m[1]});`)();

module.exports = {
    content: [path.join(__dirname, 'index.html'), path.join(__dirname, 'dashboard.js')],
    theme: { extend: { colors: { acc: ACCENT } } },
};
