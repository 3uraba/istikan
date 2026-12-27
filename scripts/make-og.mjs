// Draws public/og.png from scripts/og.html with an installed Chrome: node scripts/make-og.mjs [path to chrome]
import { execFileSync } from 'node:child_process';
import path from 'node:path';
execFileSync(process.argv[2] ?? 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files', '--window-size=1200,630', `--screenshot=${path.resolve('public/og.png')}`, `file://${path.resolve('scripts/og.html')}`], { stdio: 'inherit' });
