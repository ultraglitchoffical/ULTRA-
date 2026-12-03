import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  serverTimestamp,
  setDoc
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType
} from '../../lib/firebase';
import { VerificationRecord } from '../types';

const VERIFICATIONS_COL = 'lab_verifications';
const AUDIT_LOGS_COL = 'lab_audit_logs';

export async function testLabFirestoreConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'test/connection');
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Firestore connection failed'
    };
  }
}

export async function fetchFirestoreVerifications(): Promise<VerificationRecord[]> {
  try {
    const snap = await getDocs(collection(db, VERIFICATIONS_COL));
    const records: VerificationRecord[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, any>;
      if (data && data.tmdbId && data.provider && data.status) {
        records.push({
          id: String(data.id || docSnap.id),
          tmdbId: Number(data.tmdbId),
          title: String(data.title || 'Untitled'),
          releaseYear: typeof data.releaseYear === 'number' ? data.releaseYear : null,
          posterPath: typeof data.posterPath === 'string' ? data.posterPath : null,
          rating: typeof data.rating === 'number' ? data.rating : 0,
          genres: Array.isArray(data.genres) ? data.genres.map(String) : [],
          provider: data.provider === 'cinesrc' ? 'cinesrc' : 'cinezo',
          serverUsed: String(data.serverUsed || ''),
          observedResolution: String(data.observedResolution || ''),
          status: data.status,
          notes: String(data.notes || ''),
          testedByUid: String(data.testedByUid || ''),
          testedByEmail: String(data.testedByEmail || ''),
          testedAt: String(data.testedAt || new Date().toISOString()),
          updatedAt: String(data.updatedAt || new Date().toISOString()),
          history: Array.isArray(data.history) ? data.history : []
        });
      }
    });
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, VERIFICATIONS_COL);
    throw error;
  }
}

export async function saveFirestoreVerification(
  record: VerificationRecord,
  isNew: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const docId = `${record.provider}_${Math.trunc(record.tmdbId)}`;
  const ref = doc(db, VERIFICATIONS_COL, docId);

  const boundedGenres = (record.genres || [])
    .map((g) => String(g).trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 15);

  const boundedHistory = (record.history || []).slice(0, 50).map((h) => ({
    id: String(h.id || '').slice(0, 64),
    timestamp: String(h.timestamp || new Date().toISOString()).slice(0, 64),
    adminUid: String(h.adminUid || user.uid).slice(0, 128),
    adminEmail: String(h.adminEmail || user.email || '').slice(0, 200),
    previousStatus: h.previousStatus ?? null,
    newStatus: h.newStatus,
    serverUsed: String(h.serverUsed || '').slice(0, 120),
    observedResolution: String(h.observedResolution || '').slice(0, 40),
    notes: String(h.notes || '').slice(0, 2000)
  }));

  const payload: Record<string, unknown> = {
    id: docId,
    tmdbId: Math.trunc(record.tmdbId),
    title: String(record.title).trim().slice(0, 300),
    ...(record.releaseYear ? { releaseYear: Math.trunc(record.releaseYear) } : {}),
    ...(record.posterPath ? { posterPath: String(record.posterPath).slice(0, 500) } : {}),
    rating: Number(Math.max(0, Math.min(10, Number(record.rating || 0))).toFixed(1)),
    genres: boundedGenres,
    provider: record.provider,
    serverUsed: String(record.serverUsed || '').slice(0, 120),
    observedResolution: String(record.observedResolution || '').slice(0, 40),
    status: record.status,
    notes: String(record.notes || '').slice(0, 2000),
    testedByUid: user.uid,
    testedByEmail: String(user.email || record.testedByEmail).slice(0, 200),
    testedAt: String(record.testedAt).slice(0, 64),
    updatedAt: String(record.updatedAt).slice(0, 64),
    serverUpdatedAt: serverTimestamp(),
    history: boundedHistory
  };

  if (isNew) {
    payload.serverCreatedAt = serverTimestamp();
  }

  try {
    await setDoc(ref, payload, isNew ? undefined : { merge: true });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `${VERIFICATIONS_COL}/${docId}`);
    throw error;
  }
}

export async function deleteFirestoreVerification(provider: string, tmdbId: number): Promise<void> {
  const docId = `${provider}_${Math.trunc(tmdbId)}`;
  try {
    await deleteDoc(doc(db, VERIFICATIONS_COL, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${VERIFICATIONS_COL}/${docId}`);
    throw error;
  }
}

export async function recordFirestoreAuditLog(action: string, targetId: string, details: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const logId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, AUDIT_LOGS_COL, logId), {
      id: logId,
      adminUid: user.uid,
      adminEmail: String(user.email || '').slice(0, 200),
      action: String(action).slice(0, 80),
      targetId: String(targetId).slice(0, 128),
      details: String(details).slice(0, 1000),
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${AUDIT_LOGS_COL}/${logId}`);
  }
}
