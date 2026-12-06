import { BookOpen, Brain, FileUp, FolderPlus, Network, Plus, Search, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { KnowledgeArticle } from '../../shared/types.ts';
import { api, WorkspacePayload } from '../lib/api.ts';

interface WorkspaceViewProps {
  articles: Array<Pick<KnowledgeArticle, 'id' | 'title' | 'disciplineName' | 'shortDefinition'>>;
  refreshKey?: number;
  onOpenArticle: (id: string) => void;
  onChatWithDocument: (docId: string, title: string) => void;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  articles,
  refreshKey,
  onOpenArticle,
  onChatWithDocument,
}) => {
  const [ws, setWs] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteLinkedArticleId, setNoteLinkedArticleId] = useState('');
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [collectionSelections, setCollectionSelections] = useState<Record<string, string>>({});
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');

  const loadWorkspace = async () => {
    try {
      const data = await api.getWorkspace();
      setWs(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load personal workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [refreshKey]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setStatusMessage(null);
    if (!noteTitle.trim() || !noteContent.trim()) {
      setActionError('Please enter both a note title and content.');
      return;
    }
    try {
      await api.createNote({
        title: noteTitle.trim(),
        content: noteContent.trim(),
        linkedArticleId: noteLinkedArticleId || undefined,
      });
      setNoteTitle('');
      setNoteContent('');
      setNoteLinkedArticleId('');
      setStatusMessage('Research note saved.');
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save research note.');
    }
  };

  const handleDeleteNote = async (id: string) => {
    setActionError(null);
    setStatusMessage(null);
    try {
      await api.deleteNote(id);
      setStatusMessage('Research note deleted.');
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete research note.');
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setStatusMessage(null);
    if (!colName.trim()) {
      setActionError('Please enter a collection title.');
      return;
    }
    try {
      await api.createCollection({ name: colName.trim(), description: colDesc.trim() });
      setColName('');
      setColDesc('');
      setStatusMessage('Collection created.');
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create collection.');
    }
  };

  const handleAddToCollection = async (collectionId: string) => {
    const selectedId = collectionSelections[collectionId];
    if (!selectedId) {
      setActionError('Select a monograph first to add it to this collection.');
      return;
    }
    setActionError(null);
    setStatusMessage(null);
    try {
      await api.addArticleToCollection(collectionId, selectedId);
      setCollectionSelections((prev) => ({ ...prev, [collectionId]: '' }));
      setStatusMessage('Monograph added to collection.');
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add monograph to collection.');
    }
  };

  const handleRemoveFromCollection = async (collectionId: string, articleId: string) => {
    setActionError(null);
    setStatusMessage(null);
    try {
      await api.removeArticleFromCollection(collectionId, articleId);
      setStatusMessage('Monograph removed from collection.');
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to remove monograph from collection.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    setDocTitle(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocContent(reader.result.slice(0, 35000));
      }
    };
    reader.onerror = () => {
      setActionError('Failed to read the selected local file.');
    };
    reader.readAsText(file);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setStatusMessage(null);
    if (!docTitle.trim() || !docContent.trim()) {
      setActionError('Please enter a document title and paste or load document text.');
      return;
    }
    try {
      await api.uploadDocument({ title: docTitle.trim(), content: docContent.trim() });
      setDocTitle('');
      setDocContent('');
      setStatusMessage('Research document added to Workspace Library.');
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save research document.');
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-stone-500">Loading personal workspace...</div>;
  }

  if (loadError || !ws) {
    return (
      <div className="p-6 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-600 dark:text-rose-300">
        {loadError || 'Unable to load workspace.'}
      </div>
    );
  }

  const q = workspaceSearch.trim().toLowerCase();
  const savedArticles = articles.filter((a) => ws.bookmarks.includes(a.id));
  const filteredBookmarks = savedArticles.filter(
    (a) => !q || a.title.toLowerCase().includes(q) || a.disciplineName.toLowerCase().includes(q)
  );
  const filteredCollections = ws.collections.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.articleIds.some((aid) => {
        const match = articles.find((a) => a.id === aid);
        return match?.title.toLowerCase().includes(q);
      })
  );
  const filteredNotes = ws.notes.filter(
    (n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
  );
  const filteredDocuments = ws.documents.filter(
    (d) => !q || d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-stone-200 dark:border-slate-800 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            Personal Knowledge Workspace
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Organize saved monographs, curated collections, research notes, and permitted documents for AI synthesis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={workspaceSearch}
              onChange={(e) => setWorkspaceSearch(e.target.value)}
              placeholder="Filter workspace items..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
            />
          </div>
          <div className="text-xs font-mono text-stone-500 dark:text-slate-400 tabular-nums">
            {savedArticles.length} Saved · {ws.collections.length} Collections · {ws.notes.length} Notes ·{' '}
            {ws.documents.length} Docs
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}
      {actionError && (
        <div className="p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Saved Bookmarks, Collections & Personal Map */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
            <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
              Bookmarked Monographs ({filteredBookmarks.length})
            </h2>
            {filteredBookmarks.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400">
                {savedArticles.length === 0
                  ? 'Bookmark any knowledge article while reading to keep it in your reading list.'
                  : 'No bookmarked monographs matched your workspace filter.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredBookmarks.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onOpenArticle(a.id)}
                    className="w-full text-left p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors cursor-pointer"
                  >
                    <div className="text-xs text-stone-500 dark:text-slate-400">{a.disciplineName}</div>
                    <div className="text-sm font-medium text-stone-900 dark:text-slate-100 mt-0.5 inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      <span>{a.title}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
            <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
              Curated Collections ({filteredCollections.length})
            </h2>
            <form onSubmit={handleCreateCollection} className="space-y-2">
              <input
                type="text"
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="New collection title..."
                className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={colDesc}
                  onChange={(e) => setColDesc(e.target.value)}
                  placeholder="Scope description..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Create</span>
                </button>
              </div>
            </form>
            <div className="space-y-3">
              {filteredCollections.map((c) => {
                const availableToAdd = articles.filter((a) => !c.articleIds.includes(a.id));
                return (
                  <div key={c.id} className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-stone-900 dark:text-slate-100">{c.name}</div>
                        {c.description && (
                          <p className="text-xs text-stone-500 dark:text-slate-400">{c.description}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-stone-500 dark:text-slate-400 tabular-nums shrink-0">
                        {c.articleIds.length} items
                      </span>
                    </div>

                    {c.articleIds.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {c.articleIds.map((aid) => {
                          const art = articles.find((a) => a.id === aid);
                          return (
                            <div
                              key={aid}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-stone-50 dark:bg-[#07090E] text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => onOpenArticle(aid)}
                                className="text-left text-cyan-700 dark:text-cyan-400 hover:underline truncate cursor-pointer"
                              >
                                {art ? art.title : aid}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveFromCollection(c.id, aid)}
                                aria-label="Remove monograph from collection"
                                className="text-stone-400 hover:text-rose-500 cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {availableToAdd.length > 0 && (
                      <div className="flex gap-1.5 pt-1">
                        <select
                          value={collectionSelections[c.id] || ''}
                          onChange={(e) =>
                            setCollectionSelections((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                          aria-label={`Add monograph to ${c.name}`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                        >
                          <option value="">Add monograph to collection...</option>
                          {availableToAdd.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAddToCollection(c.id)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Personal Knowledge Map */}
          <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                Personal Knowledge Map
              </h2>
            </div>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Cross-references connecting your active collections, bookmarked monographs, linked notes, and uploaded research texts.
            </p>
            <div className="space-y-2 text-xs">
              {ws.notes
                .filter((n) => n.linkedArticleId)
                .map((n) => {
                  const target = articles.find((a) => a.id === n.linkedArticleId);
                  return (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <span className="text-stone-700 dark:text-slate-300 truncate">
                        Note: <strong className="font-medium">{n.title}</strong> →{' '}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenArticle(n.linkedArticleId!)}
                        className="text-cyan-700 dark:text-cyan-400 hover:underline shrink-0 cursor-pointer"
                      >
                        {target ? target.title : n.linkedArticleId}
                      </button>
                    </div>
                  );
                })}
              {ws.collections
                .filter((c) => c.articleIds.length > 0)
                .map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 space-y-1"
                  >
                    <div className="font-mono text-stone-500 dark:text-slate-400">
                      Collection: {c.name} ({c.articleIds.length})
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {c.articleIds.map((aid) => {
                        const art = articles.find((a) => a.id === aid);
                        return (
                          <button
                            key={aid}
                            type="button"
                            onClick={() => onOpenArticle(aid)}
                            className="text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                          >
                            {art ? art.title : aid}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              {ws.notes.every((n) => !n.linkedArticleId) && ws.collections.every((c) => c.articleIds.length === 0) && (
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Link a research note to a monograph or add monographs to a collection to map your personal knowledge trail.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Personal Notes & Uploaded Documents */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                Research Notes ({filteredNotes.length})
              </h2>
            </div>

            <form onSubmit={handleSaveNote} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <select
                  value={noteLinkedArticleId}
                  onChange={(e) => setNoteLinkedArticleId(e.target.value)}
                  aria-label="Link note to monograph"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                >
                  <option value="">Optional: Link to monograph...</option>
                  {articles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.disciplineName})
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Synthesize insights, cross-references, or open hypotheses..."
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Note</span>
              </button>
            </form>

            <div className="space-y-3 pt-2">
              {filteredNotes.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  No research notes matched your current view.
                </p>
              ) : (
                filteredNotes.map((n) => {
                  const linked = n.linkedArticleId ? articles.find((a) => a.id === n.linkedArticleId) : undefined;
                  return (
                    <div
                      key={n.id}
                      className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                          {n.updatedAt}
                          {linked && (
                            <>
                              {' '}
                              · Linked:{' '}
                              <button
                                type="button"
                                onClick={() => onOpenArticle(linked.id)}
                                className="text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                              >
                                {linked.title}
                              </button>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-medium text-stone-900 dark:text-slate-100">{n.title}</div>
                        <p className="text-xs sm:text-sm text-stone-600 dark:text-slate-300 whitespace-pre-wrap">
                          {n.content}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        aria-label="Delete note"
                        className="p-1.5 text-stone-400 hover:text-rose-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
            <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
              Permitted Research Documents &amp; Document Chat ({filteredDocuments.length})
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Upload text/markdown abstracts or paste permitted research excerpts to analyze and interrogate them directly with the AI Assistant.
            </p>
            <form onSubmit={handleSaveDocument} className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Document title..."
                  className="flex-1 px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer whitespace-nowrap">
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Load .txt / .md</span>
                  <input type="file" accept=".txt,.md,.csv,.json" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                rows={3}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste document text or paper excerpt..."
                className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
              >
                Add to Workspace Library
              </button>
            </form>

            {filteredDocuments.length > 0 && (
              <div className="space-y-2.5 pt-2">
                {filteredDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-medium text-stone-900 dark:text-slate-100">{doc.title}</div>
                      <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                        {doc.content.length} chars · Uploaded {doc.uploadedAt}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChatWithDocument(doc.id, doc.title)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 text-white hover:bg-cyan-500 cursor-pointer"
                    >
                      <Brain className="w-3.5 h-3.5" />
                      <span>Chat with Document</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
