import { type FC, useMemo } from 'react';
import { useGetDiffQuery } from '@/state/apis/history.api';
import { buildChangesView } from '@/ui/components/shared/diff/changes-view';
import type { VersionHistoryEntry } from '@/types';

interface EditChangesProps {
    noteId: string;
    previous: VersionHistoryEntry;
    current: VersionHistoryEntry;
}

/** What an edit changed in relation to the previous one, word by word. */
export const EditChanges: FC<EditChangesProps> = ({ noteId, previous, current }) => {
    const { data, isFetching, isError } = useGetDiffQuery(
        { noteId, v1: previous, v2: current, diffType: 'words', viewMode: 'edits' }
    );
    const rows = useMemo(() => (data ? buildChangesView(data) : []), [data]);

    if (isFetching) return <div className="is-loading"><div className="loading-spinner" /><p>Comparing...</p></div>;
    if (isError) return <div className="v-error-message">Failed to compare with the previous edit.</div>;
    if (rows.length === 0) return <p className="v-meta-label">No text changes in this edit.</p>;

    return (
        <div className="v-edit-changes">
            {rows.map((row, i) => row.kind === 'gap' ? (
                <div key={i} className="v-edit-changes-gap" aria-label="Unchanged text omitted">⋯</div>
            ) : (
                <p key={i} className={row.changed ? undefined : 'v-edit-changes-context'}>
                    {row.segments.map((segment, j) => segment.type === 'unchanged'
                        ? <span key={j}>{segment.text}</span>
                        : segment.type === 'add'
                            ? <ins key={j} className="diff-word-add">{segment.text}</ins>
                            : <del key={j} className="diff-word-remove">{segment.text}</del>)}
                </p>
            ))}
        </div>
    );
};
