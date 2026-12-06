import { DBSchema, IDBPDatabase, openDB } from 'idb';
import {
  AgentMacro,
  LabNotebookPreset,
  OSWindowState,
  OralExamSession,
  PaperDraft,
  SynthesisBrief,
  WorkspaceLayoutPreset,
} from '../../shared/types.ts';

export type SyncCollectionName = 'briefs' | 'papers' | 'oralExams' | 'labPresets';

export interface SyncQueueItem {
  id: string;
  collection: SyncCollectionName;
  action: 'upsert' | 'delete';
  docId: string;
  payload?: SynthesisBrief | PaperDraft | OralExamSession | LabNotebookPreset;
  queuedAt: number;
}

export interface StoredDesktopLayout {
  id: 'active';
  preset: WorkspaceLayoutPreset;
  windows: OSWindowState[];
  focusedWindowId: string | null;
  updatedAt: number;
}

interface WorkstationOfflineSchema extends DBSchema {
  briefs: {
    key: string;
    value: SynthesisBrief;
    indexes: { 'by-updated': number };
  };
  papers: {
    key: string;
    value: PaperDraft;
    indexes: { 'by-updated': number };
  };
  oralExams: {
    key: string;
    value: OralExamSession;
    indexes: { 'by-updated': number };
  };
  labPresets: {
    key: string;
    value: LabNotebookPreset;
    indexes: { 'by-updated': number };
  };
  syncQueue: {
    key: string;
    value: SyncQueueItem;
    indexes: { 'by-queued': number };
  };
  macros: {
    key: string;
    value: AgentMacro;
    indexes: { 'by-created': number };
  };
  desktopLayout: {
    key: string;
    value: StoredDesktopLayout;
  };
}

let dbPromise: Promise<IDBPDatabase<WorkstationOfflineSchema>> | null = null;

function getOfflineDb() {
  if (!dbPromise) {
    dbPromise = openDB<WorkstationOfflineSchema>('universal-knowledge-offline-v1', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('briefs')) {
          const s = db.createObjectStore('briefs', { keyPath: 'id' });
          s.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('papers')) {
          const s = db.createObjectStore('papers', { keyPath: 'id' });
          s.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('oralExams')) {
          const s = db.createObjectStore('oralExams', { keyPath: 'id' });
          s.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('labPresets')) {
          const s = db.createObjectStore('labPresets', { keyPath: 'id' });
          s.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const q = db.createObjectStore('syncQueue', { keyPath: 'id' });
          q.createIndex('by-queued', 'queuedAt');
        }
        if (!db.objectStoreNames.contains('macros')) {
          const m = db.createObjectStore('macros', { keyPath: 'id' });
          m.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('desktopLayout')) {
          db.createObjectStore('desktopLayout', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export const offlineStore = {
  async listAll(): Promise<{
    briefs: SynthesisBrief[];
    papers: PaperDraft[];
    oralExams: OralExamSession[];
    labPresets: LabNotebookPreset[];
    queueCount: number;
  }> {
    try {
      const db = await getOfflineDb();
      const [briefs, papers, oralExams, labPresets, queue] = await Promise.all([
        db.getAll('briefs'),
        db.getAll('papers'),
        db.getAll('oralExams'),
        db.getAll('labPresets'),
        db.getAll('syncQueue'),
      ]);
      const sortDesc = <T extends { updatedAt: number }>(arr: T[]) => arr.sort((a, b) => b.updatedAt - a.updatedAt);
      return {
        briefs: sortDesc(briefs),
        papers: sortDesc(papers),
        oralExams: sortDesc(oralExams),
        labPresets: sortDesc(labPresets),
        queueCount: queue.length,
      };
    } catch {
      return { briefs: [], papers: [], oralExams: [], labPresets: [], queueCount: 0 };
    }
  },

  async putLocal<K extends SyncCollectionName>(
    storeName: K,
    value: WorkstationOfflineSchema[K]['value']
  ): Promise<void> {
    try {
      const db = await getOfflineDb();
      await db.put(storeName, value);
    } catch {
      // ignore IndexedDB unavailable
    }
  },

  async deleteLocal(storeName: SyncCollectionName, id: string): Promise<void> {
    try {
      const db = await getOfflineDb();
      await db.delete(storeName, id);
    } catch {
      // ignore
    }
  },

  async enqueueMutation(item: Omit<SyncQueueItem, 'id' | 'queuedAt'>): Promise<number> {
    try {
      const db = await getOfflineDb();
      const existing = await db.getAll('syncQueue');
      const dup = existing.find((e) => e.collection === item.collection && e.docId === item.docId);
      const id = dup ? dup.id : `q-${item.collection}-${item.docId}`;
      await db.put('syncQueue', {
        ...item,
        id,
        queuedAt: Date.now(),
      });
      return (await db.getAll('syncQueue')).length;
    } catch {
      return 0;
    }
  },

  async getQueue(): Promise<SyncQueueItem[]> {
    try {
      const db = await getOfflineDb();
      const all = await db.getAll('syncQueue');
      return all.sort((a, b) => a.queuedAt - b.queuedAt);
    } catch {
      return [];
    }
  },

  async removeQueueItem(id: string): Promise<void> {
    try {
      const db = await getOfflineDb();
      await db.delete('syncQueue', id);
    } catch {
      // ignore
    }
  },

  async listMacros(): Promise<AgentMacro[]> {
    try {
      const db = await getOfflineDb();
      const all = await db.getAll('macros');
      return all.sort((a, b) => b.createdAt - a.createdAt);
    } catch {
      return [];
    }
  },

  async putMacro(macro: AgentMacro): Promise<void> {
    try {
      const db = await getOfflineDb();
      await db.put('macros', macro);
    } catch {
      // ignore
    }
  },

  async deleteMacro(id: string): Promise<void> {
    try {
      const db = await getOfflineDb();
      await db.delete('macros', id);
    } catch {
      // ignore
    }
  },

  async loadDesktopLayout(): Promise<StoredDesktopLayout | null> {
    try {
      const db = await getOfflineDb();
      const saved = await db.get('desktopLayout', 'active');
      return saved || null;
    } catch {
      return null;
    }
  },

  async saveDesktopLayout(layout: StoredDesktopLayout): Promise<void> {
    try {
      const db = await getOfflineDb();
      await db.put('desktopLayout', layout);
    } catch {
      // ignore
    }
  },
};

