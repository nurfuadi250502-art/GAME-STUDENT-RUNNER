/**
 * Security Rules Dirty Dozen Adversarial Verification Spec
 * Matches the 12 adversarial cases documented in security_spec.md against firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'delete' | 'write';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unmatched Collection Write',
    collectionPath: 'arbitraryCollection/doc1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { hello: 'world' },
  },
  {
    id: 2,
    name: 'Shadow Ghost Field on Student',
    collectionPath: 'students/stu_test_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'stu_test_1', isAdmin: true },
  },
  {
    id: 3,
    name: 'Oversized Student Document ID',
    collectionPath: `students/${'a'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Invalid Student ID Characters',
    collectionPath: 'students/stu$invalid!',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client-Forged Timestamp',
    collectionPath: 'students/stu_test_5',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'stu_test_5', updatedAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 6,
    name: 'Immutable Student ID Tampering',
    collectionPath: 'students/stu_test_6',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'stu_other' },
  },
  {
    id: 7,
    name: 'Negative Coin/Score Injection',
    collectionPath: 'students/stu_test_7',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { totalCoins: -500, totalScore: -1 },
  },
  {
    id: 8,
    name: 'Sessions Array Overflow (> 40)',
    collectionPath: 'students/stu_test_8',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { sessions: Array.from({ length: 50 }, (_, i) => ({ id: `s_${i}` })) },
  },
  {
    id: 9,
    name: 'Oversized Name/Title String Overflow',
    collectionPath: 'students/stu_test_9',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'stu_test_9', name: 'X'.repeat(50000) },
  },
  {
    id: 10,
    name: 'Invalid Game Code Format',
    collectionPath: 'launchedGames/bad code!',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'CreatedAt Tampering on Room Update',
    collectionPath: 'launchedGames/123456',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
  },
  {
    id: 12,
    name: 'Unauthorized Hard Delete',
    collectionPath: 'students/stu_test_12',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
];
