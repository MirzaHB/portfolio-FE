// Unpublished writing, kept in this browser. IndexedDB rather than
// localStorage because drafts include photos that haven't been uploaded yet.

export interface PostFields {
  title: string;
  summary: string;
  tags: string;
  author: string;
  body: string;
}

export interface Draft extends PostFields {
  key: string;
  /** Set once the post exists on the server, e.g. "3f2a….md". */
  postId?: string;
  /** What the server had when these changes were started, to notice edits made elsewhere. */
  base?: PostFields;
  images: Record<string, File>;
  updatedAt: number;
}

export const newDraftKey = (id: string) => `new:${id}`;
export const postDraftKey = (postId: string) => `post:${postId}`;

const STORE = 'drafts';

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('blog-drafts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      // Wait for the transaction, not the request: only then is it on disk.
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
};

export const getDraft = (key: string): Promise<Draft | undefined> => run('readonly', s => s.get(key));

export const saveDraft = async (draft: Draft): Promise<void> => {
  await run('readwrite', s => s.put(draft));
};

export const deleteDraft = async (key: string): Promise<void> => {
  await run('readwrite', s => s.delete(key));
};

/** Most recently edited first. */
export const listDrafts = async (): Promise<Draft[]> => {
  const drafts: Draft[] = await run('readonly', s => s.getAll());
  return drafts.sort((a, b) => b.updatedAt - a.updatedAt);
};
