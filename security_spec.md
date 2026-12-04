# Security Specification — Student Runner (Firestore Rules)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths under `/databases/{database}/documents` are denied (`allow read, write: if false`).
2. **Valid Identifiers**: Every document ID (`studentId`, `gameCode`, `configId`) must be a bounded string matching strict regex (`^[a-zA-Z0-9_-]+$` for student IDs, `^[A-Z0-9]{4,12}$` for game codes, `'teacher'` for `appConfig`).
3. **Strict Schema Enforcement**: Every write (`create` and `update`) invokes its dedicated `isValid[Entity](incoming())` helper enforcing `keys().hasAll(...)`, `keys().hasOnly(...)`, exact field types, string `.size()` bounds, integer range checks (`>= 0`), and bounded array sizes (no unbounded arrays).
4. **Immutable Fields**: `student.id`, `game.code`, and `game.createdAt` cannot be modified after creation.
5. **Temporal Integrity**: `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time` (server timestamp).
6. **Action-Based Updates**: Every `allow update` restricts mutations to explicit field-set branches using `incoming().diff(existing()).affectedKeys().hasOnly([...])` (plus `isAdmin()` override for verified admin `nurfuadi250502@gmail.com`).
7. **Soft Delete & Admin Hard Delete**: Hard `delete` on `students` and `launchedGames` is restricted to `isAdmin()`; teacher dashboard removes student visibility via an explicit soft-delete transition (`deleted == true` with `affectedKeys().hasOnly(['deleted', 'updatedAt'])`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unmatched Collection Write**: Attempting write to `/arbitraryCollection/doc1` -> Denied by global catch-all.
2. **Ghost Field / Shadow Update on Student**: Adding `isAdmin: true` or `shadowRole: 'teacher'` to `/students/{id}` -> Denied by `keys().hasOnly(...)`.
3. **Oversized Document ID Poisoning**: Creating `/students/${'a'.repeat(200)}` -> Denied by `isValidId(studentId)` (`size() <= 128`).
4. **Invalid Student ID Characters**: Creating `/students/stu$invalid!` -> Denied by regex `^[a-zA-Z0-9_\\-]+$`.
5. **Client-Forged Timestamp**: Setting `updatedAt` to a client string instead of `request.time` -> Denied by `incoming().updatedAt == request.time`.
6. **Immutable ID Tampering**: Updating `/students/stu_1` with `{ id: 'stu_2' }` -> Denied by `incoming().id == existing().id`.
7. **Negative Score/Coins Injection**: Updating `/students/stu_1` with `{ totalCoins: -500 }` or `{ totalScore: -1 }` -> Denied by `>= 0` integer bounds.
8. **Array Overflow (Denial of Wallet)**: Submitting 500 sessions in `students/{id}.sessions` -> Denied by `sessions.size() <= 40`.
9. **String Overflow (Resource Exhaustion)**: Submitting a 50KB `name` in `/students/{id}` or 50KB `title` in `/launchedGames/{code}` -> Denied by string `.size()` bounds.
10. **Invalid Game Code Format**: Creating `/launchedGames/bad code!` -> Denied by `isValidGameCode(gameCode)`.
11. **CreatedAt Tampering on Room Update**: Updating `/launchedGames/123456` while altering `createdAt` -> Denied by `incoming().createdAt == existing().createdAt`.
12. **Hard Delete by Non-Admin**: Deleting `/students/stu_1` or `/launchedGames/123456` without verified admin auth -> Denied by `isAdmin()`.
