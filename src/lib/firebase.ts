import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  LabNotebookPreset,
  OralExamSession,
  PaperDraft,
  SynthesisBrief,
} from '../../shared/types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

void testConnection();

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'item'): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return clean || `${fallbackPrefix}-${Date.now()}`;
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User, preferredLanguage: string): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerUid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Scholar').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        preferredLanguage: preferredLanguage.slice(0, 24) || 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function upsertBriefCloud(uid: string, brief: SynthesisBrief): Promise<void> {
  const id = sanitizeFirestoreId(brief.id, 'brief');
  const docPath = `users/${uid}/briefs/${id}`;
  const ref = doc(db, 'users', uid, 'briefs', id);
  try {
    const existing = await getDoc(ref);
    const payload = {
      id,
      ownerUid: uid,
      title: brief.title.slice(0, 240) || 'Research Synthesis Brief',
      query: brief.query.slice(0, 1000) || brief.title.slice(0, 240),
      summaryMarkdown: brief.summaryMarkdown.slice(0, 40000) || 'Empty synthesis brief.',
      epistemicVerdict: brief.epistemicVerdict.slice(0, 120) || 'Established framework',
      ...(brief.contextLabel ? { contextLabel: brief.contextLabel.slice(0, 300) } : {}),
      citations: (brief.citations || []).slice(0, 30).map((c) => ({
        index: c.index,
        title: String(c.title || '').slice(0, 220),
        sourceType: c.sourceType,
        url: c.url ? String(c.url).slice(0, 400) : '',
        articleId: c.articleId ? String(c.articleId).slice(0, 120) : '',
        doi: c.doi ? String(c.doi).slice(0, 120) : '',
      })),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertPaperCloud(uid: string, paper: PaperDraft): Promise<void> {
  const id = sanitizeFirestoreId(paper.id, 'paper');
  const docPath = `users/${uid}/papers/${id}`;
  const ref = doc(db, 'users', uid, 'papers', id);
  try {
    const existing = await getDoc(ref);
    const payload = {
      id,
      ownerUid: uid,
      title: paper.title.slice(0, 280) || 'Untitled Manuscript',
      authors: paper.authors.slice(0, 400),
      abstract: paper.abstract.slice(0, 4000),
      latexBody: paper.latexBody.slice(0, 60000),
      bibtexEntries: (paper.bibtexEntries || []).slice(0, 40).map((b) => ({
        key: String(b.key || '').slice(0, 80),
        entryType: b.entryType,
        title: String(b.title || '').slice(0, 240),
        author: String(b.author || '').slice(0, 240),
        year: String(b.year || '').slice(0, 12),
        journal: String(b.journal || '').slice(0, 180),
        doi: String(b.doi || '').slice(0, 120),
        url: String(b.url || '').slice(0, 400),
      })),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function createOralExamCloud(uid: string, exam: OralExamSession): Promise<void> {
  const id = sanitizeFirestoreId(exam.id, 'exam');
  const docPath = `users/${uid}/oralExams/${id}`;
  const ref = doc(db, 'users', uid, 'oralExams', id);
  try {
    await setDoc(ref, {
      id,
      ownerUid: uid,
      topic: exam.topic.slice(0, 240) || 'General Inquiry',
      question: exam.question.slice(0, 1200) || 'Oral Defense Question',
      studentAnswer: exam.studentAnswer.slice(0, 6000) || '(Audio response)',
      overallScore: Math.max(0, Math.min(1, Number(exam.overallScore) || 0)),
      mastered: Boolean(exam.mastered),
      misconceptionCategory: exam.misconceptionCategory.slice(0, 120) || 'none',
      rubric: exam.rubric,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function upsertLabPresetCloud(uid: string, preset: LabNotebookPreset): Promise<void> {
  const id = sanitizeFirestoreId(preset.id, 'preset');
  const docPath = `users/${uid}/labPresets/${id}`;
  const ref = doc(db, 'users', uid, 'labPresets', id);
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      id,
      ownerUid: uid,
      title: preset.title.slice(0, 200) || 'Saved Simulation',
      domain: preset.domain,
      code: preset.code.slice(0, 30000),
      params: preset.params || {},
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCloudDocument(
  uid: string,
  subcollection: 'briefs' | 'papers' | 'oralExams' | 'labPresets',
  docId: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(docId);
  const docPath = `users/${uid}/${subcollection}/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, subcollection, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function fetchUserCloudBundle(uid: string): Promise<{
  briefs: SynthesisBrief[];
  papers: PaperDraft[];
  oralExams: OralExamSession[];
  labPresets: LabNotebookPreset[];
}> {
  const listScoped = async (sub: 'briefs' | 'papers' | 'oralExams' | 'labPresets') => {
    const colPath = `users/${uid}/${sub}`;
    try {
      const q = query(
        collection(db, 'users', uid, sub),
        where('ownerUid', '==', uid),
        limit(50)
      );
      return await getDocs(q);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const [briefSnaps, paperSnaps, examSnaps, presetSnaps] = await Promise.all([
    listScoped('briefs'),
    listScoped('papers'),
    listScoped('oralExams'),
    listScoped('labPresets'),
  ]);

  const briefs: SynthesisBrief[] = briefSnaps.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      title: String(x.title || ''),
      query: String(x.query || ''),
      summaryMarkdown: String(x.summaryMarkdown || ''),
      epistemicVerdict: String(x.epistemicVerdict || ''),
      contextLabel: x.contextLabel ? String(x.contextLabel) : undefined,
      citations: Array.isArray(x.citations) ? x.citations : [],
      createdAt: timestampToMs(x.createdAt),
      updatedAt: timestampToMs(x.updatedAt),
      syncStatus: 'synced',
    };
  });

  const papers: PaperDraft[] = paperSnaps.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      title: String(x.title || ''),
      authors: String(x.authors || ''),
      abstract: String(x.abstract || ''),
      latexBody: String(x.latexBody || ''),
      bibtexEntries: Array.isArray(x.bibtexEntries) ? x.bibtexEntries : [],
      createdAt: timestampToMs(x.createdAt),
      updatedAt: timestampToMs(x.updatedAt),
      syncStatus: 'synced',
    };
  });

  const oralExams: OralExamSession[] = examSnaps.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      topic: String(x.topic || ''),
      question: String(x.question || ''),
      studentAnswer: String(x.studentAnswer || ''),
      overallScore: Number(x.overallScore || 0),
      mastered: Boolean(x.mastered),
      masteryConfidence: Number(x.rubric?.conceptual_accuracy?.confidence || 0.8),
      misconceptionCategory: String(x.misconceptionCategory || 'none'),
      misconceptionConfidence: 0.8,
      rubric: x.rubric,
      createdAt: timestampToMs(x.createdAt),
      updatedAt: timestampToMs(x.updatedAt),
      syncStatus: 'synced',
    };
  });

  const labPresets: LabNotebookPreset[] = presetSnaps.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      title: String(x.title || ''),
      domain: (x.domain || 'python') as LabNotebookPreset['domain'],
      code: String(x.code || ''),
      params: (x.params || {}) as Record<string, string | number | boolean>,
      createdAt: timestampToMs(x.createdAt),
      updatedAt: timestampToMs(x.updatedAt),
      syncStatus: 'synced',
    };
  });

  return { briefs, papers, oralExams, labPresets };
}
