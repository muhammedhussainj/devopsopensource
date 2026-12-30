import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { Attachment, IconKey, Lesson, Section, Subsection } from '../types/devops';
import { getAdminToken } from './adminSession';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './validation';

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (
    user.emailVerified &&
    user.email &&
    user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  const adminPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    console.warn(`Admin status check returned no record for ${adminPath}`);
    return false;
  }
}

export async function upsertUserProfile(
  user: User,
  provider: 'google.com' | 'password',
  displayNameOverride?: string
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (displayNameOverride ?? user.displayName ?? user.email?.split('@')[0] ?? 'Learner').slice(0, 100);
  const photoURL = user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL.slice(0, 500) : '';
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: (user.email || '').slice(0, 254),
        displayName,
        photoURL,
        provider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const localToken = getAdminToken();
  if (localToken) {
    return { Authorization: `Bearer ${localToken}` };
  }
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }
  throw new Error('Please sign in through Admin Login to make changes.');
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  requireAuth = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (requireAuth) {
    const authHeaders = await getAdminAuthHeaders();
    for (const [k, v] of Object.entries(authHeaders)) {
      headers.set(k, v);
    }
  }
  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export interface KnowledgeBaseSnapshot {
  sections: Section[];
  subsections: Subsection[];
  lessons: Lesson[];
}

export async function loadKnowledgeBase(_isAdmin?: boolean): Promise<KnowledgeBaseSnapshot> {
  const data = await apiRequest<KnowledgeBaseSnapshot>('/api/content', { method: 'GET' }, false);
  return {
    sections: Array.isArray(data.sections) ? data.sections : [],
    subsections: Array.isArray(data.subsections) ? data.subsections : [],
    lessons: Array.isArray(data.lessons) ? data.lessons : [],
  };
}

export async function createSection(input: {
  title: string;
  description: string;
  iconKey: IconKey;
  order: number;
  isPublic?: boolean;
}): Promise<string> {
  const created = await apiRequest<Section>('/api/content/sections', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return created.id;
}

export async function updateSection(
  id: string,
  input: { title: string; description: string; iconKey: IconKey; order: number; isPublic?: boolean }
): Promise<void> {
  await apiRequest<Section>(`/api/content/sections/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteSectionCascade(
  sectionId: string,
  _subsectionIds: string[],
  _lessonIds: string[]
): Promise<void> {
  await apiRequest<{ deleted: boolean }>(`/api/content/sections/${encodeURIComponent(sectionId)}`, {
    method: 'DELETE',
  });
}

export async function createSubsection(input: {
  sectionId: string;
  title: string;
  description: string;
  order: number;
  isPublic?: boolean;
}): Promise<string> {
  const created = await apiRequest<Subsection>('/api/content/subsections', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return created.id;
}

export async function updateSubsection(
  id: string,
  input: { sectionId: string; title: string; description: string; order: number; isPublic?: boolean }
): Promise<void> {
  await apiRequest<Subsection>(`/api/content/subsections/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteSubsectionCascade(
  subsectionId: string,
  _lessonIds: string[]
): Promise<void> {
  await apiRequest<{ deleted: boolean }>(
    `/api/content/subsections/${encodeURIComponent(subsectionId)}`,
    { method: 'DELETE' }
  );
}

export async function createLesson(input: {
  sectionId: string;
  subsectionId: string;
  title: string;
  description: string;
  attachments: Attachment[];
  isPublic?: boolean;
}): Promise<string> {
  const created = await apiRequest<Lesson>('/api/content/lessons', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return created.id;
}

export async function updateLesson(
  id: string,
  input: {
    sectionId: string;
    subsectionId: string;
    title: string;
    description: string;
    attachments: Attachment[];
    isPublic?: boolean;
  }
): Promise<void> {
  await apiRequest<Lesson>(`/api/content/lessons/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteLesson(id: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(`/api/content/lessons/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function uploadAttachmentFile(file: File): Promise<Attachment> {
  const formData = new FormData();
  formData.append('file', file);
  const data = await apiRequest<Partial<Attachment>>('/api/uploads', {
    method: 'POST',
    body: formData,
  });
  if (!data.id || !data.url || !data.name || !data.mimeType || !data.kind) {
    throw new Error('Server returned an incomplete upload response.');
  }
  return {
    id: data.id,
    name: data.name,
    url: data.url,
    mimeType: data.mimeType,
    size: Number(data.size || file.size),
    kind: data.kind,
  };
}

export async function deleteUploadedFile(url: string): Promise<void> {
  if (!url.startsWith('/api/uploads/')) return;
  const filename = url.replace('/api/uploads/', '');
  try {
    await apiRequest<{ deleted: boolean }>(`/api/uploads/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function seedStarterCurriculum(): Promise<void> {
  await apiRequest('/api/content/seed', { method: 'POST' });
}
