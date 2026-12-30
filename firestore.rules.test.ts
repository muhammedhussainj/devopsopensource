// Verification checklist mapping Dirty Dozen payloads to Firestore rules enforcement.
export const SECURITY_TEST_CASES = [
  { id: 1, name: 'Unauthenticated section create', collection: 'sections', op: 'create', expect: 'DENY' },
  { id: 2, name: 'Non-admin lesson create', collection: 'lessons', op: 'create', expect: 'DENY' },
  { id: 3, name: 'Non-admin lesson delete', collection: 'lessons', op: 'delete', expect: 'DENY' },
  { id: 4, name: 'Spoofed unverified admin email', collection: 'sections', op: 'create', expect: 'DENY' },
  { id: 5, name: 'Self-promotion to /admins', collection: 'admins', op: 'create', expect: 'DENY' },
  { id: 6, name: 'Shadow isAdmin field in /users', collection: 'users', op: 'create', expect: 'DENY' },
  { id: 7, name: 'Cross-user PII profile read', collection: 'users', op: 'get', expect: 'DENY' },
  { id: 8, name: 'Orphan subsection missing sectionId', collection: 'subsections', op: 'create', expect: 'DENY' },
  { id: 9, name: 'Lesson with >10 attachments', collection: 'lessons', op: 'create', expect: 'DENY' },
  { id: 10, name: 'Forged client createdAt timestamp', collection: 'lessons', op: 'create', expect: 'DENY' },
  { id: 11, name: 'Poisoned >128 char doc ID', collection: 'sections', op: 'create', expect: 'DENY' },
  { id: 12, name: 'Ghost field on lesson update', collection: 'lessons', op: 'update', expect: 'DENY' },
] as const;
