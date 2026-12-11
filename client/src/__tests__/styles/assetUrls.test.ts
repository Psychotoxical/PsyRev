import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Style sheets under src/styles are pulled into src/app.css with @import and inlined there
// without rebasing their url()s, so a relative url must point at the file as seen from src/.
const SRC = resolve(__dirname, '../..');

function importedSheets(): string[] {
    const app = readFileSync(resolve(SRC, 'app.css'), 'utf8');
    return [...app.matchAll(/@import\s+"(\.\/[^"]+)"/g)].map((m) => m[1]);
}

describe('url() in imported style sheets', () => {
    it('resolves every relative url from src/', () => {
        const sheets = importedSheets();
        expect(sheets.length).toBeGreaterThan(0);
        const urls: string[] = [];
        for (const sheet of sheets) {
            const css = readFileSync(resolve(SRC, sheet), 'utf8');
            for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
                if (!/^(data:|https?:|\/|#)/.test(m[1])) urls.push(m[1]);
            }
        }
        expect(urls).toContain('./assets/wordmark.svg');
        for (const u of urls) expect(existsSync(resolve(SRC, u)), u).toBe(true);
    });
});
