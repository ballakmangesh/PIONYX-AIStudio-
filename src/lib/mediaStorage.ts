import type { ListingMediaItem } from '../types/pionyx';

export const MAX_MEDIA_ITEMS_PER_LISTING = 6;
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

const DB_NAME = 'pionyx_listing_media_v1';
const STORE_NAME = 'listing_media';
const DB_VERSION = 1;

interface StoredMediaEntry {
  id: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  sizeBytes: number;
  /** Data URL for compressed images */
  dataUrl?: string;
  /** Raw blob for videos */
  blob?: Blob;
  /** Optional captured first-frame poster for videos */
  posterUrl?: string;
}

interface StoredListingMediaRecord {
  listingId: string;
  items: StoredMediaEntry[];
  updatedAt: number;
}

export interface MediaValidationResult {
  valid: boolean;
  kind?: 'image' | 'video';
  error?: string;
}

export function validateMediaFile(file: {
  type: string;
  size: number;
  name: string;
}): MediaValidationResult {
  const mime = (file.type || '').toLowerCase();
  const isImage = mime.startsWith('image/');
  const isVideo = mime.startsWith('video/');

  if (!isImage && !isVideo) {
    return {
      valid: false,
      error: `Unsupported file "${file.name}". Please choose a photo (JPG, PNG, WebP) or video (MP4, WebM, MOV).`,
    };
  }

  if (isImage && file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Photo "${file.name}" exceeds the 10 MB limit.`,
    };
  }

  if (isVideo && file.size > MAX_VIDEO_SIZE_BYTES) {
    return {
      valid: false,
      error: `Video "${file.name}" exceeds the 50 MB limit.`,
    };
  }

  return {
    valid: true,
    kind: isImage ? 'image' : 'video',
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file: File, maxDimension = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          void readFileAsDataUrl(file).then(resolve).catch(() => resolve(''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch {
        URL.revokeObjectURL(objectUrl);
        void readFileAsDataUrl(file).then(resolve).catch(() => resolve(''));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      void readFileAsDataUrl(file).then(resolve).catch(() => resolve(''));
    };

    img.src = objectUrl;
  });
}

function captureVideoPoster(videoUrl: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(undefined);
      return;
    }
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (poster?: string) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute('src');
      video.load();
      resolve(poster);
    };

    const timeout = window.setTimeout(() => finish(undefined), 2800);

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.4, (video.duration || 1) / 3);
      } catch {
        // Fallback to current frame
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      try {
        const w = Math.min(640, video.videoWidth || 640);
        const h = Math.round(w * ((video.videoHeight || 360) / (video.videoWidth || 640)));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        finish(undefined);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish(undefined);
    };

    video.src = videoUrl;
  });
}

export interface PreparedMediaUpload {
  item: ListingMediaItem;
  rawBlob?: Blob;
}

export async function prepareMediaFile(file: File): Promise<PreparedMediaUpload> {
  const check = validateMediaFile(file);
  if (!check.valid || !check.kind) {
    throw new Error(check.error || 'Unsupported media file.');
  }

  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (check.kind === 'image') {
    const dataUrl = await compressImageToDataUrl(file);
    return {
      item: {
        id,
        kind: 'image',
        url: dataUrl,
        name: file.name,
        mimeType: 'image/jpeg',
        sizeBytes: file.size,
      },
    };
  }

  const objectUrl = URL.createObjectURL(file);
  const posterUrl = await captureVideoPoster(objectUrl);
  return {
    item: {
      id,
      kind: 'video',
      url: objectUrl,
      posterUrl,
      name: file.name,
      mimeType: file.type || 'video/mp4',
      sizeBytes: file.size,
    },
    rawBlob: file,
  };
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'listingId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Persists listing photos & videos locally in IndexedDB so large media never hits
 * Firestore's 1 MB document limit or localStorage quota, while still surviving reloads.
 */
export async function saveListingMedia(
  listingId: string,
  uploads: PreparedMediaUpload[]
): Promise<void> {
  if (!uploads.length) return;
  const db = await openMediaDb();
  if (!db) return;

  const entries: StoredMediaEntry[] = uploads.map((u) => ({
    id: u.item.id,
    kind: u.item.kind,
    name: u.item.name,
    mimeType: u.item.mimeType,
    sizeBytes: u.item.sizeBytes,
    dataUrl: u.item.kind === 'image' ? u.item.url : undefined,
    blob: u.item.kind === 'video' ? u.rawBlob : undefined,
    posterUrl: u.item.posterUrl,
  }));

  const record: StoredListingMediaRecord = {
    listingId,
    items: entries,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadAllListingMedia(): Promise<Record<string, ListingMediaItem[]>> {
  const db = await openMediaDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const result: Record<string, ListingMediaItem[]> = {};
        const records = (req.result || []) as StoredListingMediaRecord[];
        for (const rec of records) {
          const items: ListingMediaItem[] = [];
          for (const entry of rec.items) {
            if (entry.kind === 'image' && entry.dataUrl) {
              items.push({
                id: entry.id,
                kind: 'image',
                url: entry.dataUrl,
                name: entry.name,
                mimeType: entry.mimeType,
                sizeBytes: entry.sizeBytes,
              });
            } else if (entry.kind === 'video' && entry.blob) {
              items.push({
                id: entry.id,
                kind: 'video',
                url: URL.createObjectURL(entry.blob),
                posterUrl: entry.posterUrl,
                name: entry.name,
                mimeType: entry.mimeType,
                sizeBytes: entry.sizeBytes,
              });
            }
          }
          if (items.length > 0) {
            result[rec.listingId] = items;
          }
        }
        db.close();
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        resolve({});
      };
    } catch {
      db.close();
      resolve({});
    }
  });
}
