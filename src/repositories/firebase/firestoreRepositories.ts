import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { getFirebaseServices } from './config';
import type { SyncMetadata } from '@/src/types/finance';
import type { WorkspaceRepositories } from '@/src/repositories/interfaces';

export interface SyncReport {
  pushedCount: number;
  pulledCount: number;
  syncedAt: string;
}

function mergeByUpdatedTimestamp<T extends SyncMetadata & { id: string }>(
  localItems: T[],
  remoteItems: T[],
  uid: string
): { toPush: T[]; merged: T[] } {
  const remoteMap = new Map(remoteItems.map((r) => [r.id, r]));
  const localMap = new Map(localItems.map((l) => [l.id, l]));
  const toPush: T[] = [];
  const merged: T[] = [];

  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && !remote) {
      const owned: T = { ...local, ownerId: uid, syncStatus: 'synced' };
      toPush.push(owned);
      merged.push(owned);
    } else if (!local && remote) {
      merged.push({ ...remote, syncStatus: 'synced' });
    } else if (local && remote) {
      if (local.updatedAt > remote.updatedAt || local.version > remote.version) {
        const owned: T = { ...local, ownerId: uid, syncStatus: 'synced' };
        toPush.push(owned);
        merged.push(owned);
      } else {
        merged.push({ ...remote, syncStatus: 'synced' });
      }
    }
  }

  return { toPush, merged };
}

async function fetchUserCollection<T>(
  firestore: Firestore,
  uid: string,
  subcollection: string
): Promise<T[]> {
  const colRef = collection(firestore, 'users', uid, subcollection);
  const snap = await getDocs(query(colRef, limit(5000)));
  return snap.docs.map((d) => d.data() as T);
}

async function pushBatch<T extends { id: string }>(
  firestore: Firestore,
  uid: string,
  subcollection: string,
  items: T[]
): Promise<void> {
  if (items.length === 0) return;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const batch = writeBatch(firestore);
    const slice = items.slice(i, i + CHUNK_SIZE);
    for (const item of slice) {
      const ref = doc(firestore, 'users', uid, subcollection, item.id);
      batch.set(ref, item, { merge: true });
    }
    await batch.commit();
  }
}

/**
 * Bidirectional, ownership-scoped Firestore synchronization for an authenticated user.
 * Keeps IndexedDB as local-first cache and synchronizes on explicit user trigger when Firebase is configured.
 */
export async function syncWorkspaceWithFirestore(
  uid: string,
  localRepos: WorkspaceRepositories
): Promise<SyncReport> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured. Configure VITE_FIREBASE_* variables to enable cloud sync.');
  }
  const { db: firestore } = services;
  const localData = await localRepos.portability.exportAll();

  const [
    remoteAccounts,
    remoteCategories,
    remoteTransactions,
    remotePeriods,
    remoteAllocations,
    remoteRecurring,
    remoteGoals,
    remoteContributions,
    remoteRates,
  ] = await Promise.all([
    fetchUserCollection<typeof localData.accounts[number]>(firestore, uid, 'accounts'),
    fetchUserCollection<typeof localData.categories[number]>(firestore, uid, 'categories'),
    fetchUserCollection<typeof localData.transactions[number]>(firestore, uid, 'transactions'),
    fetchUserCollection<typeof localData.budgetPeriods[number]>(firestore, uid, 'budgetPeriods'),
    fetchUserCollection<typeof localData.budgetAllocations[number]>(firestore, uid, 'budgetAllocations'),
    fetchUserCollection<typeof localData.recurringRules[number]>(firestore, uid, 'recurringRules'),
    fetchUserCollection<typeof localData.savingsGoals[number]>(firestore, uid, 'savingsGoals'),
    fetchUserCollection<typeof localData.savingsContributions[number]>(firestore, uid, 'savingsContributions'),
    fetchUserCollection<typeof localData.exchangeRates[number]>(firestore, uid, 'exchangeRates'),
  ]);

  const acc = mergeByUpdatedTimestamp(localData.accounts, remoteAccounts, uid);
  const cat = mergeByUpdatedTimestamp(localData.categories, remoteCategories, uid);
  const tx = mergeByUpdatedTimestamp(localData.transactions, remoteTransactions, uid);
  const bp = mergeByUpdatedTimestamp(localData.budgetPeriods, remotePeriods, uid);
  const ba = mergeByUpdatedTimestamp(localData.budgetAllocations, remoteAllocations, uid);
  const rec = mergeByUpdatedTimestamp(localData.recurringRules, remoteRecurring, uid);
  const goal = mergeByUpdatedTimestamp(localData.savingsGoals, remoteGoals, uid);
  const contrib = mergeByUpdatedTimestamp(localData.savingsContributions, remoteContributions, uid);
  const rate = mergeByUpdatedTimestamp(localData.exchangeRates, remoteRates, uid);

  await Promise.all([
    pushBatch(firestore, uid, 'accounts', acc.toPush),
    pushBatch(firestore, uid, 'categories', cat.toPush),
    pushBatch(firestore, uid, 'transactions', tx.toPush),
    pushBatch(firestore, uid, 'budgetPeriods', bp.toPush),
    pushBatch(firestore, uid, 'budgetAllocations', ba.toPush),
    pushBatch(firestore, uid, 'recurringRules', rec.toPush),
    pushBatch(firestore, uid, 'savingsGoals', goal.toPush),
    pushBatch(firestore, uid, 'savingsContributions', contrib.toPush),
    pushBatch(firestore, uid, 'exchangeRates', rate.toPush),
  ]);

  await localRepos.portability.restoreAll({
    accounts: acc.merged,
    categories: cat.merged,
    transactions: tx.merged,
    budgetPeriods: bp.merged,
    budgetAllocations: ba.merged,
    recurringRules: rec.merged,
    savingsGoals: goal.merged,
    savingsContributions: contrib.merged,
    exchangeRates: rate.merged,
    settings: { ...localData.settings, ownerId: uid },
  });

  const pushedCount =
    acc.toPush.length +
    cat.toPush.length +
    tx.toPush.length +
    bp.toPush.length +
    ba.toPush.length +
    rec.toPush.length +
    goal.toPush.length +
    contrib.toPush.length +
    rate.toPush.length;

  const pulledCount =
    remoteAccounts.length +
    remoteCategories.length +
    remoteTransactions.length +
    remotePeriods.length +
    remoteAllocations.length +
    remoteRecurring.length +
    remoteGoals.length +
    remoteContributions.length +
    remoteRates.length;

  return {
    pushedCount,
    pulledCount,
    syncedAt: new Date().toISOString(),
  };
}
