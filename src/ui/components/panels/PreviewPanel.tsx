import { MarkdownRenderer } from 'obsidian';
import { moment } from '@/utils/moment';
import { type FC, useCallback, useState, useRef, useLayoutEffect, useEffect, useMemo } from 'react';
import type { VirtuosoHandle } from 'react-virtuoso';
import { useAppSelector } from '@/ui/hooks';
import type { PreviewPanel as PreviewPanelState } from '@/state';
import { Icon } from '@/ui/components';
import { VirtualizedPlaintext } from '@/ui/components/shared';
import { useApp } from '@/ui/AppContext';
import clsx from 'clsx';
import { escapeRegExp } from '@/ui/utils/strings';
import { usePanelClose } from '@/ui/hooks';
import { usePanelSearch } from '@/ui/hooks';
import { useObsidianComponent } from '@/ui/hooks';
import { useGetVersionContentQuery, useGetEditHistoryQuery } from '@/state/apis/history.api';
import { EditChanges } from './EditChanges';

interface PreviewPanelProps {
    panelState: PreviewPanelState;
}

export const PreviewPanel: FC<PreviewPanelProps> = ({ panelState }) => {
    const app = useApp();
    const { settings, notePath, noteId, viewMode } = useAppSelector(state => ({
        settings: state.app.effectiveSettings,
        notePath: state.app.file?.path ?? '',
        noteId: state.app.noteId,
        viewMode: state.app.viewMode,
    }));
    const [localRenderMarkdown, setLocalRenderMarkdown] = useState(false);
    const markdownRef = useRef<HTMLDivElement>(null);
    const virtuosoRef = useRef<VirtuosoHandle>(null);
    const { version } = panelState;

    // Manage Obsidian Component lifecycle for Markdown rendering
    const component = useObsidianComponent();

    // Fetch content using RTK Query
    const { data: content, isLoading, isError } = useGetVersionContentQuery(
        { noteId: noteId!, versionId: version.id, viewMode },
        { skip: !noteId }
    );

    // Initialize search hook
    const search = usePanelSearch();

    // An edit opens on what changed since the previous edit of the branch. Versions open on the full text.
    const isEdit = viewMode === 'edits';
    const [showFullText, setShowFullText] = useState(false);
    const { data: edits, isLoading: isLoadingEdits } = useGetEditHistoryQuery(noteId!, { skip: !noteId || !isEdit });
    const previousEdit = useMemo(() => edits
        ?.filter(edit => edit.versionNumber < version.versionNumber)
        .sort((a, b) => b.versionNumber - a.versionNumber)[0], [edits, version.versionNumber]);
    // Searching works on the full text, as before.
    const showChanges = isEdit && !!previousEdit && !showFullText && !search.isSearchActive;
    useEffect(() => { setShowFullText(false); }, [version.id]);

    // Calculate matches based on hook state
    const matches = useMemo(() => {
        if (!search.searchQuery || !content) return [];
        const regex = new RegExp(escapeRegExp(search.searchQuery), search.isCaseSensitive ? 'g' : 'gi');
        const lines = content.split('\n');
        const allMatches: { lineIndex: number; matchIndexInLine: number }[] = [];
        lines.forEach((line, lineIndex) => {
            const lineMatches = [...line.matchAll(regex)];
            lineMatches.forEach((_, matchIndexInLine) => {
                allMatches.push({ lineIndex, matchIndexInLine });
            });
        });
        return allMatches;
    }, [search.searchQuery, search.isCaseSensitive, content]);

    // Handle navigation locally since totalMatches depends on query
    const handleGoToMatch = useCallback((direction: 'next' | 'prev') => {
        if (matches.length === 0) return;
        search.setActiveMatchIndex(current => {
            if (direction === 'next') {
                return (current + 1) % matches.length;
            } else {
                return (current - 1 + matches.length) % matches.length;
            }
        });
    }, [matches.length, search.setActiveMatchIndex]);

    // Scroll effect
    useEffect(() => {
        if (search.activeMatchIndex > -1 && virtuosoRef.current) {
            const match = matches[search.activeMatchIndex];
            if (match) {
                virtuosoRef.current.scrollToIndex({
                    index: match.lineIndex,
                    align: 'center',
                    behavior: 'smooth',
                });
            }
        }
    }, [search.activeMatchIndex, matches]);

    const shouldRenderMarkdown = !showChanges && notePath.endsWith('.md') && (settings.renderMarkdownInPreview || localRenderMarkdown) && !search.isSearchActive;
    const panelClose = usePanelClose();
    const handleClose = useCallback((e: React.MouseEvent) => { e.stopPropagation(); panelClose(); }, [panelClose]);
    const toggleRenderMode = useCallback((e: React.MouseEvent) => { e.stopPropagation(); setLocalRenderMarkdown(v => !v); }, []);

    useLayoutEffect(() => {
        if (shouldRenderMarkdown && markdownRef.current && content) {
            const container = markdownRef.current;
            container.empty();
            try {
                // Pass the managed component to MarkdownRenderer
                // This ensures any resources (embeds, post-processors) are cleaned up when the panel unmounts
                MarkdownRenderer.render(app, content, container, notePath, component);
            } catch (error) {
                console.error("VC: Failed to render Markdown preview.", error);
                container.setText(content);
            }
        }
    }, [shouldRenderMarkdown, content, notePath, app, component]);
    
    const versionLabel = version.name ? `V${version.versionNumber}: ${version.name}` : `Version ${version.versionNumber}`;

    return (
        <div className="v-panel-container is-active">
            <div className="v-inline-panel v-preview-panel">
                <div className="v-preview-panel-content">
                    <div className={clsx("v-panel-header", { 'is-searching': search.isSearchActive })}>
                        <div className="v-panel-header-content">
                            <h3 title={`Timestamp: ${moment(version.timestamp).format("LLLL")} | Size: ${version.size} bytes`}>
                                {showChanges ? `${versionLabel}: changes since E${previousEdit.versionNumber}` : versionLabel}
                            </h3>
                            <div className="v-panel-header-actions">
                                {isEdit && previousEdit && !search.isSearchActive && (
                                    <button
                                        className="clickable-icon"
                                        aria-label={showFullText ? 'Show changes only' : 'Show full text'}
                                        onClick={(e) => { e.stopPropagation(); setShowFullText(v => !v); }}
                                    >
                                        <Icon name={showFullText ? 'diff' : 'file-text'} />
                                    </button>
                                )}
                                <button className="clickable-icon" aria-label="Search content" onClick={search.handleToggleSearch} disabled={!content}>
                                    <Icon name="search" />
                                </button>
                                {!showChanges && notePath.endsWith('.md') && !settings.renderMarkdownInPreview && (
                                    <button className="v-action-btn v-preview-toggle-btn" aria-label="Toggle markdown rendering" onClick={toggleRenderMode} disabled={!content}>
                                        <Icon name={localRenderMarkdown ? "code" : "book-open"} />
                                    </button>
                                )}
                                <button className="clickable-icon v-panel-close" aria-label="Close preview" onClick={handleClose}>
                                    <Icon name="x" />
                                </button>
                            </div>
                        </div>
                        <div className="v-panel-search-bar-container">
                            <div className="v-search-input-wrapper">
                                <div className="v-search-icon" role="button" aria-label="Close search" onClick={search.handleToggleSearch}>
                                    <Icon name="x-circle" />
                                </div>
                                <input
                                    ref={search.searchInputRef}
                                    type="search"
                                    placeholder="Search content..."
                                    value={search.localSearchQuery}
                                    onChange={search.handleSearchInputChange}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') { 
                                            e.preventDefault(); 
                                            handleGoToMatch(e.shiftKey ? 'prev' : 'next'); 
                                        }
                                        if (e.key === 'Escape') {
                                            search.handleToggleSearch();
                                        }
                                    }}
                                />
                                <div className="v-search-input-buttons">
                                    {search.searchQuery && matches.length > 0 && (
                                        <span className="v-search-match-count">{search.activeMatchIndex + 1} / {matches.length}</span>
                                    )}
                                    <button className="clickable-icon v-search-nav-button" aria-label="Previous match" disabled={matches.length === 0} onClick={() => handleGoToMatch('prev')}>
                                        <Icon name="chevron-up" />
                                    </button>
                                    <button className="clickable-icon v-search-nav-button" aria-label="Next match" disabled={matches.length === 0} onClick={() => handleGoToMatch('next')}>
                                        <Icon name="chevron-down" />
                                    </button>
                                    <button className={clsx('clickable-icon', { 'is-active': search.isCaseSensitive })} aria-label="Toggle case sensitivity" onClick={search.toggleCaseSensitivity}>
                                        <Icon name="case-sensitive" />
                                    </button>
                                    <button className={clsx('clickable-icon', { 'v-is-hidden': !search.localSearchQuery })} aria-label="Clear search" onClick={search.handleClearSearch}>
                                        <Icon name="x" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className={clsx("v-version-content-preview", { 'is-plaintext': !shouldRenderMarkdown && !showChanges })}>
                        {showChanges && noteId && (
                            <EditChanges noteId={noteId} previous={previousEdit} current={version} />
                        )}
                        {!showChanges && (isLoading || isLoadingEdits) && (
                            <div className="is-loading"><div className="loading-spinner" /><p>Loading content...</p></div>
                        )}
                        {!showChanges && isError && (
                            <div className="v-error-message">Failed to load content.</div>
                        )}
                        {!showChanges && !isLoading && !isLoadingEdits && !isError && content && (
                            shouldRenderMarkdown ? (
                                <div ref={markdownRef} />
                            ) : (
                                <VirtualizedPlaintext 
                                    content={content} 
                                    searchQuery={search.searchQuery} 
                                    isCaseSensitive={search.isCaseSensitive}
                                    scrollerRef={virtuosoRef}
                                    activeMatchInfo={matches[search.activeMatchIndex] ?? null}
                                />
                            )
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
