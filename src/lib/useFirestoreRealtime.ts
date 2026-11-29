import { useState, useEffect, useCallback, type Dispatch, type SetStateAction } from 'react';
import { safeParseJson } from './safeJson';

interface CollectionStoreEntry<T> {
  data: T[];
  hasData: boolean;
  error: string | null;
  subscribers: Set<(items: T[], err: string | null) => void>;
  fetchInFlight: boolean;
  lastFingerprint: string;
}

const collectionRegistry = new Map<string, CollectionStoreEntry<any>>();

function computeItemsFingerprint<T>(items: T[]): string {
  try {
    return JSON.stringify(items);
  } catch {
    return String(items.length);
  }
}

async function fetchMysqlCollection<T>(collectionName: string): Promise<T[] | null> {
  try {
    const res = await fetch(`/api/v1/cloud/collection/${encodeURIComponent(collectionName)}`);
    if (!res.ok) return null;
    const json = await safeParseJson<{ data?: T[] }>(res);
    if (json && Array.isArray(json.data)) {
      return json.data as T[];
    }
    return null;
  } catch (err) {
    console.warn(`MySQL collection read warning for [${collectionName}]:`, err);
    return null;
  }
}

function notifySubscribers<T>(entry: CollectionStoreEntry<T>): void {
  entry.subscribers.forEach((cb) => {
    try {
      cb(entry.data, entry.error);
    } catch (_) {}
  });
}

function updateEntryData<T>(entry: CollectionStoreEntry<T>, items: T[], clearError = false): boolean {
  const nextFp = computeItemsFingerprint(items);
  const errorChanged = clearError && entry.error !== null;
  if (entry.hasData && nextFp === entry.lastFingerprint && !errorChanged) {
    return false;
  }
  entry.data = items;
  entry.hasData = true;
  entry.lastFingerprint = nextFp;
  if (clearError) {
    entry.error = null;
  }
  notifySubscribers(entry);
  return true;
}

function getOrCreateEntry<T>(collectionName: string): CollectionStoreEntry<T> {
  let entry = collectionRegistry.get(collectionName) as CollectionStoreEntry<T> | undefined;
  if (!entry) {
    entry = {
      data: [],
      hasData: false,
      error: null,
      subscribers: new Set(),
      fetchInFlight: false,
      lastFingerprint: '',
    };
    collectionRegistry.set(collectionName, entry);
  }
  return entry;
}

function ensureCollectionLoaded<T extends { id: string }>(
  collectionName: string,
  entry: CollectionStoreEntry<T>,
  fallbackFetch?: () => Promise<T[]>
): void {
  if (entry.fetchInFlight) return;
  entry.fetchInFlight = true;

  const runLoad = async () => {
    try {
      if (fallbackFetch) {
        try {
          const customItems = await fallbackFetch();
          if (Array.isArray(customItems)) {
            updateEntryData(entry, customItems, true);
            return;
          }
        } catch (err) {
          console.warn(`MySQL primary fetch warning for [${collectionName}]:`, err);
        }
      }
      const serverItems = await fetchMysqlCollection<T>(collectionName);
      if (serverItems) {
        updateEntryData(entry, serverItems, true);
      }
    } finally {
      entry.fetchInFlight = false;
    }
  };

  void runLoad();
}

/**
 * Collection sync hook backed exclusively by Express.js REST API + MySQL Hostinger.
 */
export function useFirestoreRealtime<T extends { id: string }>(
  collectionName: string,
  fallbackFetch?: () => Promise<T[]>
) {
  const entry = getOrCreateEntry<T>(collectionName);
  const [data, setData] = useState<T[]>(() => entry.data);
  const [loading, setLoading] = useState<boolean>(() => !entry.hasData);
  const [error, setError] = useState<string | null>(() => entry.error);

  useEffect(() => {
    let isMounted = true;
    const currentEntry = getOrCreateEntry<T>(collectionName);

    if (currentEntry.hasData) {
      setData((prev) => (prev === currentEntry.data ? prev : currentEntry.data));
      setLoading((prev) => (prev ? false : prev));
    }
    if (currentEntry.error !== null) {
      setError((prev) => (prev === currentEntry.error ? prev : currentEntry.error));
    }

    const subscriber = (items: T[], err: string | null) => {
      if (!isMounted) return;
      setData((prev) => (prev === items ? prev : items));
      setError((prev) => (prev === err ? prev : err));
      setLoading((prev) => (prev ? false : prev));
    };

    currentEntry.subscribers.add(subscriber);
    if (!currentEntry.hasData) {
      ensureCollectionLoaded(collectionName, currentEntry, fallbackFetch);
    }

    const onCustomRefresh = (ev: Event) => {
      const detail = (ev as CustomEvent<{ collection?: string }>).detail;
      if (!detail?.collection || detail.collection === collectionName) {
        ensureCollectionLoaded(collectionName, currentEntry, fallbackFetch);
      }
    };
    window.addEventListener('sppg-mysql-collection-refresh', onCustomRefresh);

    const loadingSafetyTimer = setTimeout(() => {
      if (isMounted) setLoading((prev) => (prev ? false : prev));
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(loadingSafetyTimer);
      window.removeEventListener('sppg-mysql-collection-refresh', onCustomRefresh);
      currentEntry.subscribers.delete(subscriber);
    };
  }, [collectionName]);

  const setCachedData: Dispatch<SetStateAction<T[]>> = useCallback(
    (updater) => {
      const currentEntry = getOrCreateEntry<T>(collectionName);
      const nextValue =
        typeof updater === 'function' ? (updater as (prev: T[]) => T[])(currentEntry.data) : updater;
      if (nextValue === currentEntry.data) return;
      updateEntryData(currentEntry, nextValue);
    },
    [collectionName]
  );

  return { data, setData: setCachedData, loading, error };
}
