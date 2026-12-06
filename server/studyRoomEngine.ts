import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { WebSocket, WebSocketServer } from 'ws';
import { StudyFlashcard, StudyNote, StudyParticipant, StudyRoomState } from '../shared/types.ts';
import { ensureStudyRoom, getDb, saveDb } from './db.ts';

interface ConnectedClient {
  ws: WebSocket;
  roomId: string;
  participant: StudyParticipant;
}

const PARTICIPANT_COLORS = ['#06B6D4', '#F59E0B', '#10B981', '#8B5CF6', '#3B82F6', '#EC4899'];
const roomClients = new Map<string, Set<ConnectedClient>>();

let studyRoomWss: WebSocketServer | null = null;

function sanitizeRoomId(raw: string | null): string {
  const clean = (raw || 'quantum-foundations')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
  return clean || 'quantum-foundations';
}

export function getRoomParticipantCount(roomId: string): number {
  return roomClients.get(roomId)?.size || 0;
}

export function getRoomParticipants(roomId: string): StudyParticipant[] {
  const set = roomClients.get(roomId);
  if (!set) return [];
  return Array.from(set).map((c) => c.participant);
}

function broadcastToRoom(roomId: string, payload: unknown, excludeClientId?: string) {
  const set = roomClients.get(roomId);
  if (!set) return;
  const serialized = JSON.stringify(payload);
  for (const client of set) {
    if (excludeClientId && client.participant.clientId === excludeClientId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

export function broadcastStudyRoomEvent(roomId: string, payload: unknown) {
  broadcastToRoom(roomId, payload);
}

export function applyStudyNoteUpsert(
  roomId: string,
  input: {
    id?: string;
    title: string;
    content: string;
    linkedArticleId?: string;
    authorName: string;
    updatedAt?: number;
  }
): StudyNote {
  const room = ensureStudyRoom(roomId);
  const now = Date.now();
  const noteId = input.id && input.id.trim() ? input.id.trim() : `snote-${crypto.randomUUID().slice(0, 8)}`;
  const incomingTs = typeof input.updatedAt === 'number' && input.updatedAt > 0 ? input.updatedAt : now;

  const existingIdx = room.notes.findIndex((n) => n.id === noteId);
  if (existingIdx >= 0) {
    const existing = room.notes[existingIdx];
    if (incomingTs < existing.updatedAt) {
      return existing;
    }
    const updated: StudyNote = {
      ...existing,
      title: input.title.trim().slice(0, 140) || existing.title,
      content: input.content.trim().slice(0, 12000),
      linkedArticleId: input.linkedArticleId ?? existing.linkedArticleId,
      authorName: input.authorName.trim().slice(0, 64) || existing.authorName,
      updatedAt: Math.max(now, incomingTs),
    };
    room.notes[existingIdx] = updated;
    room.updatedAt = now;
    saveDb();
    return updated;
  }

  const created: StudyNote = {
    id: noteId,
    title: input.title.trim().slice(0, 140) || 'Untitled Study Note',
    content: input.content.trim().slice(0, 12000),
    linkedArticleId: input.linkedArticleId,
    authorName: input.authorName.trim().slice(0, 64) || 'Researcher',
    updatedAt: Math.max(now, incomingTs),
  };
  room.notes.unshift(created);
  room.updatedAt = now;
  saveDb();
  return created;
}

export function applyStudyFlashcardUpsert(
  roomId: string,
  input: {
    id?: string;
    front: string;
    back: string;
    conceptTag?: string;
    createdBy: string;
    updatedAt?: number;
  }
): StudyFlashcard {
  const room = ensureStudyRoom(roomId);
  const now = Date.now();
  const cardId = input.id && input.id.trim() ? input.id.trim() : `scard-${crypto.randomUUID().slice(0, 8)}`;
  const incomingTs = typeof input.updatedAt === 'number' && input.updatedAt > 0 ? input.updatedAt : now;

  const existingIdx = room.flashcards.findIndex((c) => c.id === cardId);
  if (existingIdx >= 0) {
    const existing = room.flashcards[existingIdx];
    if (incomingTs < existing.updatedAt) {
      return existing;
    }
    const updated: StudyFlashcard = {
      ...existing,
      front: input.front.trim().slice(0, 600) || existing.front,
      back: input.back.trim().slice(0, 2000) || existing.back,
      conceptTag: (input.conceptTag || existing.conceptTag).trim().slice(0, 64) || 'General',
      updatedAt: Math.max(now, incomingTs),
    };
    room.flashcards[existingIdx] = updated;
    room.updatedAt = now;
    saveDb();
    return updated;
  }

  const created: StudyFlashcard = {
    id: cardId,
    front: input.front.trim().slice(0, 600),
    back: input.back.trim().slice(0, 2000),
    conceptTag: (input.conceptTag || 'General').trim().slice(0, 64),
    easeFactor: 2.5,
    repetitions: 0,
    nextReviewAt: now,
    createdBy: input.createdBy.trim().slice(0, 64) || 'Researcher',
    updatedAt: Math.max(now, incomingTs),
    masteredBy: [],
  };
  room.flashcards.unshift(created);
  room.updatedAt = now;
  saveDb();
  return created;
}

export function reviewStudyFlashcard(
  roomId: string,
  cardId: string,
  quality: 'again' | 'good' | 'easy',
  reviewerName: string
): StudyFlashcard | null {
  const room = ensureStudyRoom(roomId);
  const card = room.flashcards.find((c) => c.id === cardId);
  if (!card) return null;

  const now = Date.now();
  const qScore = quality === 'again' ? 1 : quality === 'good' ? 4 : 5;

  if (qScore < 3) {
    card.repetitions = 0;
    card.nextReviewAt = now + 1000 * 60 * 5;
    card.masteredBy = card.masteredBy.filter((n) => n !== reviewerName);
  } else {
    card.repetitions += 1;
    const intervalDays =
      card.repetitions === 1 ? 1 : card.repetitions === 2 ? 6 : Math.round(6 * Math.pow(card.easeFactor, card.repetitions - 2));
    card.nextReviewAt = now + intervalDays * 24 * 60 * 60 * 1000;
    if (reviewerName && !card.masteredBy.includes(reviewerName)) {
      card.masteredBy.push(reviewerName);
    }
  }

  card.easeFactor = Math.max(
    1.3,
    Number((card.easeFactor + (0.1 - (5 - qScore) * (0.08 + (5 - qScore) * 0.02))).toFixed(2))
  );
  card.updatedAt = now;
  room.updatedAt = now;
  saveDb();
  return card;
}

export function createStudyRoomWss(): WebSocketServer {
  if (studyRoomWss) return studyRoomWss;
  studyRoomWss = new WebSocketServer({ noServer: true });

  studyRoomWss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const reqUrl = new URL(req.url || '/ws/study-room', 'http://localhost');
    const roomId = sanitizeRoomId(reqUrl.searchParams.get('room'));
    const displayName = (reqUrl.searchParams.get('name') || 'Researcher').trim().slice(0, 48) || 'Researcher';
    const role = (reqUrl.searchParams.get('role') || 'researcher').trim().slice(0, 32) || 'researcher';
    const clientId = `cli-${crypto.randomUUID().slice(0, 8)}`;

    if (!roomClients.has(roomId)) {
      roomClients.set(roomId, new Set());
    }
    const members = roomClients.get(roomId)!;
    const color = PARTICIPANT_COLORS[members.size % PARTICIPANT_COLORS.length];

    const client: ConnectedClient = {
      ws,
      roomId,
      participant: {
        clientId,
        displayName,
        role,
        color,
        activeModule: 'Study Room',
        joinedAt: Date.now(),
        lastActive: Date.now(),
      },
    };
    members.add(client);

    const room: StudyRoomState = ensureStudyRoom(roomId);

    // Authoritative full snapshot on join
    ws.send(
      JSON.stringify({
        type: 'room:sync',
        clientId,
        room,
        participants: getRoomParticipants(roomId),
      })
    );

    // Notify peers of updated presence
    broadcastToRoom(
      roomId,
      {
        type: 'presence:sync',
        participants: getRoomParticipants(roomId),
      },
      clientId
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          activeModule?: string;
          displayName?: string;
          note?: { id?: string; title?: string; content?: string; linkedArticleId?: string; updatedAt?: number };
          noteId?: string;
          flashcard?: { id?: string; front?: string; back?: string; conceptTag?: string; updatedAt?: number };
          cardId?: string;
          quality?: 'again' | 'good' | 'easy';
        };

        client.participant.lastActive = Date.now();

        if (msg.type === 'room:request_sync') {
          const latestRoom = ensureStudyRoom(roomId);
          ws.send(
            JSON.stringify({
              type: 'room:sync',
              clientId,
              room: latestRoom,
              participants: getRoomParticipants(roomId),
            })
          );
          return;
        }

        if (msg.type === 'presence:update') {
          if (typeof msg.activeModule === 'string' && msg.activeModule.trim()) {
            client.participant.activeModule = msg.activeModule.trim().slice(0, 48);
          }
          if (typeof msg.displayName === 'string' && msg.displayName.trim()) {
            client.participant.displayName = msg.displayName.trim().slice(0, 48);
          }
          broadcastToRoom(roomId, {
            type: 'presence:sync',
            participants: getRoomParticipants(roomId),
          });
          return;
        }

        if (msg.type === 'note:upsert' && msg.note && msg.note.content?.trim()) {
          const saved = applyStudyNoteUpsert(roomId, {
            id: msg.note.id,
            title: msg.note.title || 'Shared Research Note',
            content: msg.note.content,
            linkedArticleId: msg.note.linkedArticleId,
            authorName: client.participant.displayName,
            updatedAt: msg.note.updatedAt,
          });
          broadcastToRoom(roomId, {
            type: 'note:upsert',
            actorId: clientId,
            note: saved,
          });
          return;
        }

        if (msg.type === 'note:delete' && msg.noteId) {
          const r = ensureStudyRoom(roomId);
          const before = r.notes.length;
          r.notes = r.notes.filter((n) => n.id !== msg.noteId);
          if (r.notes.length !== before) {
            r.updatedAt = Date.now();
            saveDb();
            broadcastToRoom(roomId, {
              type: 'note:delete',
              actorId: clientId,
              noteId: msg.noteId,
            });
          }
          return;
        }

        if (msg.type === 'flashcard:upsert' && msg.flashcard && msg.flashcard.front?.trim() && msg.flashcard.back?.trim()) {
          const saved = applyStudyFlashcardUpsert(roomId, {
            id: msg.flashcard.id,
            front: msg.flashcard.front,
            back: msg.flashcard.back,
            conceptTag: msg.flashcard.conceptTag,
            createdBy: client.participant.displayName,
            updatedAt: msg.flashcard.updatedAt,
          });
          broadcastToRoom(roomId, {
            type: 'flashcard:upsert',
            actorId: clientId,
            flashcard: saved,
          });
          return;
        }

        if (msg.type === 'flashcard:review' && msg.cardId && msg.quality) {
          const updated = reviewStudyFlashcard(roomId, msg.cardId, msg.quality, client.participant.displayName);
          if (updated) {
            broadcastToRoom(roomId, {
              type: 'flashcard:upsert',
              actorId: clientId,
              flashcard: updated,
            });
          }
          return;
        }

        if (msg.type === 'flashcard:delete' && msg.cardId) {
          const r = ensureStudyRoom(roomId);
          const before = r.flashcards.length;
          r.flashcards = r.flashcards.filter((c) => c.id !== msg.cardId);
          if (r.flashcards.length !== before) {
            r.updatedAt = Date.now();
            saveDb();
            broadcastToRoom(roomId, {
              type: 'flashcard:delete',
              actorId: clientId,
              cardId: msg.cardId,
            });
          }
        }
      } catch {
        // Ignore malformed socket payloads gracefully
      }
    });

    ws.on('close', () => {
      members.delete(client);
      if (members.size === 0) {
        roomClients.delete(roomId);
      } else {
        broadcastToRoom(roomId, {
          type: 'presence:sync',
          participants: getRoomParticipants(roomId),
        });
      }
    });
  });

  return studyRoomWss;
}

export function handleStudyRoomUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
  const wss = createStudyRoomWss();
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
}

export function listAllStudyRoomsWithPresence() {
  const db = getDb();
  return Object.values(db.studyRooms || {}).map((r) => ({
    id: r.id,
    name: r.name,
    topicFocus: r.topicFocus,
    notesCount: r.notes.length,
    flashcardsCount: r.flashcards.length,
    activeParticipants: getRoomParticipantCount(r.id),
    updatedAt: r.updatedAt,
  }));
}
