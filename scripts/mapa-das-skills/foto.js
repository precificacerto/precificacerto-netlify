const { chromium } = require('playwright');
(async () => { const w = +process.argv[4]; const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file://' + process.argv[2]); await p.screenshot({ path: process.argv[3], fullPage: true }); await b.close(); })();
