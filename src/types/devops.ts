import type { Timestamp } from 'firebase/firestore';

export type IconKey =
  | 'terminal'
  | 'git'
  | 'box'
  | 'ship'
  | 'workflow'
  | 'cloud'
  | 'repeat'
  | 'layers'
  | 'settings'
  | 'book'
  | 'server'
  | 'shield';

export type DateValue = Timestamp | Date | string | null | undefined;

export interface Attachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf';
}

export interface Section {
  id: string;
  title: string;
  slug: string;
  description: string;
  iconKey: IconKey;
  order: number;
  isPublic: boolean;
  createdBy: string;
  createdAt: DateValue;
  updatedAt: DateValue;
}

export interface Subsection {
  id: string;
  sectionId: string;
  title: string;
  description: string;
  order: number;
  isPublic: boolean;
  createdBy: string;
  createdAt: DateValue;
  updatedAt: DateValue;
}

export interface Lesson {
  id: string;
  sectionId: string;
  subsectionId: string;
  title: string;
  description: string;
  attachments: Attachment[];
  authorName: string;
  isPublic: boolean;
  createdBy: string;
  createdAt: DateValue;
  updatedAt: DateValue;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  provider: 'google.com' | 'password';
  createdAt: DateValue;
  updatedAt: DateValue;
}
