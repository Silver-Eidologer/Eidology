import type { Change } from '@/types';

/**
 * Builds the "only what changed" view of two texts from a word-refined diff.
 * Each changed paragraph appears once, with removed and added words inline.
 */

export interface ChangeSegment {
    readonly type: 'add' | 'remove' | 'unchanged';
    readonly text: string;
}

export type ChangeRow =
    | { readonly kind: 'line'; readonly changed: boolean; readonly segments: readonly ChangeSegment[] }
    | { readonly kind: 'gap' };

/** Non-empty unchanged lines kept on each side of a changed line. */
const CONTEXT_LINES = 1;
/** Shown where a line break itself was added or removed. */
const BREAK_MARK = '¶';

interface Line {
    segments: ChangeSegment[];
    /** Type of the line break that ends the line. */
    end: ChangeSegment['type'];
}

const typeOf = (change: Change): ChangeSegment['type'] =>
    change.added ? 'add' : change.removed ? 'remove' : 'unchanged';

/** Flattens the diff into one sequence, using the word parts of modified blocks. */
function toSegments(changes: readonly Change[]): ChangeSegment[] {
    const result: ChangeSegment[] = [];
    for (let i = 0; i < changes.length; i++) {
        const change = changes[i]!;
        if (change.removed && change.parts && changes[i + 1]?.added) {
            // The removed and the added block share the same parts: use them once.
            for (const part of change.parts) result.push({ type: typeOf(part), text: part.value });
            i++;
        } else {
            result.push({ type: typeOf(change), text: change.value });
        }
    }
    return result;
}

function toLines(segments: readonly ChangeSegment[]): Line[] {
    const lines: Line[] = [];
    let current: ChangeSegment[] = [];
    for (const { type, text } of segments) {
        text.split('\n').forEach((piece, index) => {
            if (index > 0) {
                // The break before this piece belongs to the segment being split.
                lines.push({ segments: current, end: type });
                current = [];
            }
            if (piece !== '') current.push({ type, text: piece });
        });
    }
    if (current.length > 0) lines.push({ segments: current, end: 'unchanged' });
    return lines;
}

export function buildChangesView(changes: readonly Change[]): ChangeRow[] {
    const lines = toLines(toSegments(changes));

    const rows = lines.map((line, i) => {
        const hasText = line.segments.some(s => s.type !== 'unchanged');
        // A changed break is worth showing when the line is otherwise empty, or when it
        // splits or joins text that already existed. Appending a paragraph is neither.
        const showBreak = line.end !== 'unchanged' && !hasText
            && (line.segments.length === 0 || !!lines[i + 1]?.segments.some(s => s.type === 'unchanged'));
        const segments = showBreak ? [...line.segments, { type: line.end, text: BREAK_MARK }] : line.segments;
        return { kind: 'line' as const, changed: hasText || showBreak, segments };
    }).filter(row => row.changed || row.segments.some(s => s.text.trim() !== ''));

    const keep = rows.map(() => false);
    rows.forEach((row, i) => {
        if (!row.changed) return;
        for (let j = i - CONTEXT_LINES; j <= i + CONTEXT_LINES; j++) {
            if (j >= 0 && j < rows.length) keep[j] = true;
        }
    });
    if (!keep.includes(true)) return [];

    const view: ChangeRow[] = [];
    rows.forEach((row, i) => {
        if (keep[i]) view.push(row);
        else if (view[view.length - 1]?.kind !== 'gap') view.push({ kind: 'gap' });
    });
    return view;
}
