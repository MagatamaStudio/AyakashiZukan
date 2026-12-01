const fs = require('fs');
const file = process.argv[2] || '.research/selftest.html';
const h = fs.readFileSync(file, 'utf8');
const marker = 'id="probe"';
const i = h.indexOf(marker);
if (i < 0) {
  console.log('no probe block; file size=' + h.length);
  process.exit(0);
}
const start = h.indexOf('>', i) + 1;
const end = h.indexOf('</pre>', start);
console.log(h.slice(start, end));
