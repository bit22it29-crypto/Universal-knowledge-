import { Check, Edit3, Lock, RotateCcw, ShieldCheck, UserPlus, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  AuditLogEntry,
  ContributionItem,
  Discipline,
  EpistemicStatus,
  KnowledgeArticle,
  SourceClassification,
  UserSession,
} from '../../shared/types.ts';
import { api, setAuthToken } from '../lib/api.ts';

interface CommunityAndAdminViewProps {
  initialTab: 'community' | 'admin';
  disciplines: Discipline[];
  user: UserSession | null;
  adminClaimed: boolean;
  onAuthChange: (user: UserSession | null, adminClaimed?: boolean) => void;
  onRefreshBootstrap: () => Promise<void>;
}

export const CommunityAndAdminView: React.FC<CommunityAndAdminViewProps> = ({
  initialTab,
  disciplines,
  user,
  adminClaimed,
  onAuthChange,
  onRefreshBootstrap,
}) => {
  const [tab, setTab] = useState<'community' | 'admin'>(initialTab);
  const [contributions, setContributions] = useState<ContributionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminArticles, setAdminArticles] = useState<KnowledgeArticle[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Community submission state
  const [cType, setCType] = useState<'new_article' | 'correction' | 'citation_addition' | 'outdated_flag'>('correction');
  const [cTitle, setCTitle] = useState('');
  const [cDisc, setCDisc] = useState(disciplines[0]?.name || 'Natural Sciences');
  const [cSubmittedBy, setCSubmittedBy] = useState('');
  const [cSummary, setCSummary] = useState('');
  const [cProposed, setCProposed] = useState('');
  const [cSource, setCSource] = useState('');

  // Auth / Admin Claim state
  const [authMode, setAuthMode] = useState<'claim' | 'login' | 'register'>(adminClaimed ? 'login' : 'claim');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [regRole, setRegRole] = useState<UserSession['role']>('researcher');

  // Admin: New Discipline / Subdiscipline
  const [taxMode, setTaxMode] = useState<'discipline' | 'subdiscipline'>('subdiscipline');
  const [parentDiscId, setParentDiscId] = useState(disciplines[0]?.id || '');
  const [newDiscCode, setNewDiscCode] = useState('M');
  const [newDiscName, setNewDiscName] = useState('');
  const [newDiscSummary, setNewDiscSummary] = useState('');
  const [newSubTopics, setNewSubTopics] = useState('');

  // Admin: Create or Edit Article
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [artTitle, setArtTitle] = useState('');
  const [artDiscId, setArtDiscId] = useState(disciplines[0]?.id || '');
  const [artSubName, setArtSubName] = useState('');
  const [artDef, setArtDef] = useState('');
  const [artDetail, setArtDetail] = useState('');
  const [artEpistemic, setArtEpistemic] = useState<EpistemicStatus>('Established framework');
  const [artSourceClass, setArtSourceClass] = useState<SourceClassification>('Expert-reviewed reference');
  const [artOutdatedNotice, setArtOutdatedNotice] = useState('');

  const isPrivileged = Boolean(user && (user.role === 'administrator' || user.role === 'editor'));

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!adminClaimed) setAuthMode('claim');
    else if (authMode === 'claim') setAuthMode('login');
  }, [adminClaimed]);

  const loadCommunity = async () => {
    try {
      const res = await api.getCommunity();
      setContributions(res.contributions);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load community queue.');
    }
  };

  const loadAdminData = async () => {
    if (user && (user.role === 'administrator' || user.role === 'editor')) {
      try {
        const [logsRes, articlesRes] = await Promise.all([api.adminAuditLogs(), api.adminGetArticles()]);
        setAuditLogs(logsRes.logs);
        setAdminArticles(articlesRes.articles);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load administrative records.');
      }
    }
  };

  useEffect(() => {
    loadCommunity();
    loadAdminData();
  }, [user]);

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!cTitle.trim() || !cSummary.trim() || !cProposed.trim()) {
      setErrorMessage('Target title, change summary, and proposed text are required.');
      return;
    }
    try {
      await api.submitContribution({
        type: cType,
        targetTitle: cTitle.trim(),
        disciplineName: cDisc,
        submittedBy: cSubmittedBy.trim() || undefined,
        summary: cSummary.trim(),
        proposedText: cProposed.trim(),
        sourceReference: cSource.trim() || undefined,
      });
      setCTitle('');
      setCSummary('');
      setCProposed('');
      setCSource('');
      setStatusMessage('Contribution submitted to the editorial review queue.');
      await loadCommunity();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Submission failed.');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (authMode === 'claim') {
        const res = await api.claimAdmin({ email, displayName, password });
        setAuthToken(res.token);
        onAuthChange(res.user, true);
        setStatusMessage('Initial administrator claimed and signed in.');
      } else if (authMode === 'register') {
        const res = await api.register({ email, displayName, password, role: regRole });
        setAuthToken(res.token);
        onAuthChange(res.user);
        setStatusMessage(`Account created (${res.user.role}).`);
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onAuthChange(res.user);
        setStatusMessage(`Signed in as ${res.user.displayName} (${res.user.role}).`);
      }
      setPassword('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const handleReview = async (id: string, status: 'approved' | 'revision_requested' | 'rejected') => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await api.adminReviewContribution(id, { status });
      setStatusMessage(`Contribution marked as ${status.replace(/_/g, ' ')}.`);
      await loadCommunity();
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Review failed.');
    }
  };

  const handleCreateTaxonomy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (taxMode === 'discipline') {
        await api.adminCreateDiscipline({
          mode: 'discipline',
          code: newDiscCode,
          name: newDiscName,
          summary: newDiscSummary,
        });
      } else {
        await api.adminCreateDiscipline({
          mode: 'subdiscipline',
          disciplineId: parentDiscId,
          subName: newDiscName,
          subDescription: newDiscSummary,
          topics: newSubTopics.split(',').map((s) => s.trim()).filter(Boolean),
        });
      }
      setNewDiscName('');
      setNewDiscSummary('');
      setNewSubTopics('');
      setStatusMessage('Knowledge taxonomy updated and persisted.');
      await onRefreshBootstrap();
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update taxonomy.');
    }
  };

  const startEditingArticle = (article: KnowledgeArticle) => {
    setEditingArticleId(article.id);
    setArtTitle(article.title);
    setArtDiscId(article.disciplineId);
    setArtSubName(article.subdisciplineName);
    setArtDef(article.shortDefinition);
    setArtDetail(article.detailedExplanation);
    setArtEpistemic(article.epistemicStatus);
    setArtSourceClass(
      article.sourceClassification === 'Unverified claim'
        ? 'Expert-reviewed reference'
        : article.sourceClassification
    );
    setArtOutdatedNotice(article.outdatedNotice || '');
    setStatusMessage(`Loaded "${article.title}" into the monograph editor.`);
    setErrorMessage(null);
  };

  const cancelEditingArticle = () => {
    setEditingArticleId(null);
    setArtTitle('');
    setArtSubName('');
    setArtDef('');
    setArtDetail('');
    setArtEpistemic('Established framework');
    setArtSourceClass('Expert-reviewed reference');
    setArtOutdatedNotice('');
  };

  const handlePublishArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await api.adminSaveArticle({
        id: editingArticleId || undefined,
        title: artTitle,
        disciplineId: artDiscId,
        subdisciplineName: artSubName,
        shortDefinition: artDef,
        detailedExplanation: artDetail || artDef,
        epistemicStatus: artEpistemic,
        sourceClassification: artSourceClass,
        outdatedNotice: artOutdatedNotice.trim() || undefined,
      });
      const wasEditing = Boolean(editingArticleId);
      cancelEditingArticle();
      setStatusMessage(
        wasEditing
          ? 'Monograph revision verified and published to repository.'
          : 'Verified article published to repository.'
      );
      await onRefreshBootstrap();
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to publish article.');
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            {tab === 'community' ? 'Community & Editorial Peer Review' : 'Administration & Governance Console'}
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Transparent contribution moderation, taxonomy expansion, verified publishing, and security audit trails.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0E131D]">
          <button
            type="button"
            onClick={() => setTab('community')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              tab === 'community'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                : 'text-stone-600 dark:text-slate-400'
            }`}
          >
            Community Queue
          </button>
          <button
            type="button"
            onClick={() => setTab('admin')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              tab === 'admin'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                : 'text-stone-600 dark:text-slate-400'
            }`}
          >
            Admin Console
          </button>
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
      {errorMessage && (
        <div className="p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'community' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSubmitContribution}
            className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4 h-fit"
          >
            <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
              Submit Correction or Proposal
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as typeof cType)}
                className="px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              >
                <option value="correction">Factual Correction</option>
                <option value="citation_addition">Add Primary Citation</option>
                <option value="new_article">Propose New Article</option>
                <option value="outdated_flag">Flag Outdated Consensus</option>
              </select>
              <select
                value={cDisc}
                onChange={(e) => setCDisc(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              >
                {disciplines.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            {!user && (
              <input
                type="text"
                value={cSubmittedBy}
                onChange={(e) => setCSubmittedBy(e.target.value)}
                placeholder="Your name or affiliation (optional)..."
                className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              />
            )}
            <input
              type="text"
              required
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Target article or proposed topic title..."
              className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            />
            <input
              type="text"
              required
              value={cSummary}
              onChange={(e) => setCSummary(e.target.value)}
              placeholder="Brief summary of change..."
              className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            />
            <textarea
              rows={3}
              required
              value={cProposed}
              onChange={(e) => setCProposed(e.target.value)}
              placeholder="Proposed text or empirical clarification..."
              className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            />
            <input
              type="text"
              value={cSource}
              onChange={(e) => setCSource(e.target.value)}
              placeholder="Primary DOI, URL, or peer-reviewed reference..."
              className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
            >
              Submit for Editorial Review
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Editorial Review Queue ({contributions.length})
            </h2>
            {contributions.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
                  <span>
                    {c.type.replace(/_/g, ' ')} · {c.disciplineName} · {c.createdAt}
                  </span>
                  <span
                    className={
                      c.status === 'approved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : c.status === 'rejected'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    ● {c.status.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>
                <h3 className="text-base font-display font-medium text-stone-900 dark:text-slate-100">
                  {c.targetTitle}
                </h3>
                <p className="text-sm text-stone-700 dark:text-slate-300">{c.summary}</p>
                <p className="text-xs text-stone-600 dark:text-slate-400 bg-stone-50 dark:bg-[#07090E] p-3 rounded-lg">
                  {c.proposedText}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-stone-500 dark:text-slate-400">
                  <span>
                    Submitted by {c.submittedBy} ({c.submitterRole}) · Source: {c.sourceReference}
                    {c.reviewedBy ? ` · Reviewed by ${c.reviewedBy}` : ''}
                  </span>
                  {isPrivileged && (c.status === 'pending' || c.status === 'revision_requested') && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleReview(c.id, 'approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview(c.id, 'revision_requested')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-white cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Request Revision</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview(c.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'admin' && (
        <div className="space-y-8">
          {user && !isPrivileged ? (
            <div className="max-w-lg mx-auto rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-7 space-y-4">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-amber-500" />
                <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                  Editorial Privileges Required
                </h2>
              </div>
              <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                You are currently signed in as <strong>{user.displayName}</strong> with the role{' '}
                <span className="font-mono text-cyan-600 dark:text-cyan-400">{user.role}</span>. Taxonomy management,
                monograph verification, and audit logs require an <strong>Administrator</strong> or{' '}
                <strong>Editor</strong> account.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthToken(null);
                    onAuthChange(null);
                    setStatusMessage('Signed out. Sign in with an Administrator or Editor account.');
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                >
                  Sign Out &amp; Switch Account
                </button>
                <button
                  type="button"
                  onClick={() => setTab('community')}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
                >
                  Return to Community Queue
                </button>
              </div>
            </div>
          ) : !isPrivileged ? (
            <div className="max-w-md mx-auto rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-7 space-y-5">
              <div className="flex items-center gap-2.5">
                {!adminClaimed ? (
                  <ShieldCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                ) : (
                  <Lock className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                )}
                <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                  {authMode === 'claim'
                    ? 'First-Run Administrator Setup'
                    : authMode === 'register'
                      ? 'Register Researcher Account'
                      : 'Sign In to Editorial Console'}
                </h2>
              </div>

              <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed">
                {authMode === 'claim'
                  ? 'No administrator account has been claimed yet. Set the initial repository administrator password below to unlock taxonomy expansion, article publishing, and audit logs.'
                  : 'Authenticate with your repository account to access governance tools.'}
              </p>

              <div className="flex gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#07090E]">
                {!adminClaimed && (
                  <button
                    type="button"
                    onClick={() => setAuthMode('claim')}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      authMode === 'claim'
                        ? 'bg-white text-stone-900 dark:bg-slate-800 dark:text-cyan-300'
                        : 'text-stone-500'
                    }`}
                  >
                    Claim Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-white text-stone-900 dark:bg-slate-800 dark:text-cyan-300'
                      : 'text-stone-500'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-white text-stone-900 dark:bg-slate-800 dark:text-cyan-300'
                      : 'text-stone-500'
                  }`}
                >
                  Register
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {(authMode === 'claim' || authMode === 'register') && (
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Full Name / Scholar Display Name"
                    className="w-full px-3.5 py-2.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Academic or Administrator Email"
                  className="w-full px-3.5 py-2.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 characters)"
                  className="w-full px-3.5 py-2.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                {authMode === 'register' && (
                  <select
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as UserSession['role'])}
                    className="w-full px-3.5 py-2.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    <option value="researcher">Researcher</option>
                    <option value="contributor">Contributor</option>
                    <option value="registered">Registered Reader</option>
                  </select>
                )}
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {authMode === 'claim'
                      ? 'Claim Initial Administrator'
                      : authMode === 'register'
                        ? 'Create Account'
                        : 'Sign In'}
                  </span>
                </button>
              </form>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Taxonomy Builder */}
              <form
                onSubmit={handleCreateTaxonomy}
                className="lg:col-span-6 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4 h-fit"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                    Expand Knowledge Taxonomy
                  </h2>
                  <select
                    value={taxMode}
                    onChange={(e) => setTaxMode(e.target.value as typeof taxMode)}
                    className="px-2.5 py-1.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    <option value="subdiscipline">Add Subdiscipline</option>
                    <option value="discipline">Add New Division</option>
                  </select>
                </div>

                {taxMode === 'subdiscipline' ? (
                  <select
                    value={parentDiscId}
                    onChange={(e) => setParentDiscId(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    {disciplines.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}. {d.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    maxLength={2}
                    value={newDiscCode}
                    onChange={(e) => setNewDiscCode(e.target.value)}
                    placeholder="Division Code (e.g. M)"
                    className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  />
                )}

                <input
                  type="text"
                  required
                  value={newDiscName}
                  onChange={(e) => setNewDiscName(e.target.value)}
                  placeholder={taxMode === 'discipline' ? 'New division name...' : 'New subdiscipline name...'}
                  className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <textarea
                  rows={2}
                  required
                  value={newDiscSummary}
                  onChange={(e) => setNewDiscSummary(e.target.value)}
                  placeholder="Scope & academic summary..."
                  className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                {taxMode === 'subdiscipline' && (
                  <input
                    type="text"
                    value={newSubTopics}
                    onChange={(e) => setNewSubTopics(e.target.value)}
                    placeholder="Comma-separated topics (e.g. Exoplanet atmospheres, Biosignatures)..."
                    className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                >
                  Persist Taxonomy Expansion
                </button>
              </form>

              {/* Publish / Edit Verified Article */}
              <form
                onSubmit={handlePublishArticle}
                className="lg:col-span-6 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                    {editingArticleId ? 'Edit & Verify Monograph' : 'Publish Verified Monograph'}
                  </h2>
                  {editingArticleId && (
                    <button
                      type="button"
                      onClick={cancelEditingArticle}
                      className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={artDiscId}
                    onChange={(e) => setArtDiscId(e.target.value)}
                    className="px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    {disciplines.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}. {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={artSubName}
                    onChange={(e) => setArtSubName(e.target.value)}
                    placeholder="Subdiscipline..."
                    className="px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={artEpistemic}
                    onChange={(e) => setArtEpistemic(e.target.value as EpistemicStatus)}
                    className="px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    <option value="Scientific consensus">Scientific consensus</option>
                    <option value="Established framework">Established framework</option>
                    <option value="Active hypothesis">Active hypothesis</option>
                    <option value="Disputed / evolving">Disputed / evolving</option>
                    <option value="Philosophical argument">Philosophical argument</option>
                    <option value="Historical / superseded">Historical / superseded</option>
                  </select>
                  <select
                    value={artSourceClass}
                    onChange={(e) => setArtSourceClass(e.target.value as SourceClassification)}
                    className="px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    <option value="Primary research">Primary research</option>
                    <option value="Peer-reviewed research">Peer-reviewed research</option>
                    <option value="Academic textbook">Academic textbook</option>
                    <option value="Government or institutional source">Government or institutional source</option>
                    <option value="Expert-reviewed reference">Expert-reviewed reference</option>
                    <option value="General educational resource">General educational resource</option>
                    <option value="Opinion or commentary">Opinion or commentary</option>
                    <option value="Unverified claim">Unverified claim</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={artTitle}
                  onChange={(e) => setArtTitle(e.target.value)}
                  placeholder="Monograph title..."
                  className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <textarea
                  rows={2}
                  required
                  value={artDef}
                  onChange={(e) => setArtDef(e.target.value)}
                  placeholder="Short verified definition..."
                  className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                <textarea
                  rows={3}
                  value={artDetail}
                  onChange={(e) => setArtDetail(e.target.value)}
                  placeholder="Detailed technical explanation..."
                  className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                />
                {editingArticleId && (
                  <input
                    type="text"
                    value={artOutdatedNotice}
                    onChange={(e) => setArtOutdatedNotice(e.target.value)}
                    placeholder="Optional outdated notice (leave blank to verify & clear any draft warning)..."
                    className="w-full px-3.5 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                >
                  {editingArticleId ? 'Save Verified Revision' : 'Publish to Repository'}
                </button>
              </form>

              {/* Repository Monographs & AI Draft Verification */}
              <div className="lg:col-span-12 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
                <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                  Manage &amp; Verify Repository Monographs ({adminArticles.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                  {adminArticles.map((art) => (
                    <div
                      key={art.id}
                      className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                          {art.disciplineName} · {art.sourceClassification}
                        </div>
                        <div className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate mt-0.5">
                          {art.title}
                        </div>
                        {art.outdatedNotice && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 truncate mt-0.5">
                            Notice: {art.outdatedNotice}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditingArticle(art)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer shrink-0"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit / Verify</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Audit Log */}
              <div className="lg:col-span-12 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-4">
                <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                  Administrative Audit Trail
                </h2>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="py-2.5 border-b border-stone-100 dark:border-slate-800/80 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono text-cyan-600 dark:text-cyan-400">{log.action}</span> ·{' '}
                        <span className="font-medium text-stone-900 dark:text-slate-100">{log.target}</span> —{' '}
                        <span className="text-stone-600 dark:text-slate-400">{log.details}</span>
                      </div>
                      <span className="font-mono text-stone-500 dark:text-slate-400 tabular-nums">
                        {log.actor} · {log.timestamp.slice(0, 19).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
