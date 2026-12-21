import { describe, expect, it, vi } from 'vitest';

const worker = vi.hoisted(() => ({ api: null as any }));
vi.mock('comlink', () => ({ expose: (a: any) => { worker.api = a; }, transfer: (b: any) => b }));

import '@/workers/diff.worker';
import { buildChangesView, type ChangeRow } from '@/ui/components/shared/diff/changes-view';
import { processLineChanges } from '@/ui/components/shared/diff/processors';

async function words(before: string, after: string) {
    return JSON.parse(new TextDecoder().decode(await worker.api.computeDiff('words', before, after)));
}
/** Compact form: [-removed-] {+added+}, "..." for collapsed lines. */
const text = (rows: readonly ChangeRow[]) => rows.map(row => row.kind === 'gap' ? '...' : row.segments
    .map(s => s.type === 'add' ? `{+${s.text}+}` : s.type === 'remove' ? `[-${s.text}-]` : s.text).join(''));
const view = async (a: string, b: string) => text(buildChangesView(await words(a, b)));

describe('buildChangesView', () => {
    it('shows a changed paragraph once, marking only the changed word', async () => {
        expect(await view('uma frase com várias palavras\n', 'uma frase com muitas palavras\n'))
            .toEqual(['uma frase com [-várias-]{+muitas+} palavras']);
    });

    it('keeps one paragraph of context on each side and collapses the rest', async () => {
        const a = 'a\n\nb\n\nc\n\nd\n\ne\n';
        expect(await view(a, a.replace('c', 'C'))).toEqual(['...', 'b', '[-c-]{+C+}', 'd', '...']);
    });

    it('shows an added paragraph without flagging the paragraph before it', async () => {
        expect(await view('abc', 'abc\ndef')).toEqual(['abc', '{+def+}']);
    });

    it('shows two joined paragraphs as a change', async () => {
        expect((await view('um\ndois\n', 'um dois\n')).join('|')).toContain('[-¶-]');
    });

    it('returns no rows for identical texts', async () => {
        expect(await view('a\nb\n', 'a\nb\n')).toEqual([]);
    });
});

describe('processLineChanges with word refinement', () => {
    it('keeps highlights on their own line when the changed block has an empty line', () => {
        const lines = processLineChanges([
            { value: 'a\n\nb\n', removed: true, parts: [{ value: 'a\n\n' }, { value: 'b', removed: true }, { value: 'c', added: true }, { value: '\n' }] },
            { value: 'a\n\nc\n', added: true, parts: [{ value: 'a\n\n' }, { value: 'b', removed: true }, { value: 'c', added: true }, { value: '\n' }] },
        ], 'words');
        for (const line of lines) {
            if (line.segments) expect(line.segments.map(s => s.text).join('')).toBe(line.content);
        }
    });
});
