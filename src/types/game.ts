export type GameScreen =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'victory';

export type ModalView =
  | 'none'
  | 'kunci_materi'
  | 'petunjuk'
  | 'progres'
  | 'nilai'
  | 'karakter'
  | 'guru';

export type QuestionDifficulty = 'mudah' | 'sedang' | 'analisis';
export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'essay'
  | 'multiple_select';

export interface QuizQuestion {
  id: string;
  topicTitle: string;
  type?: QuestionType;
  question: string;
  options: string[];
  correctIndex: number;
  correctIndices?: number[];
  acceptedAnswers?: string[];
  explanation: string;
  difficulty: QuestionDifficulty;
}

export interface GateDefinition {
  gateNumber: number;
  level: 1 | 2 | 3;
  code: string;
  title: string;
  shortTitle: string;
  themeColor: string;
  accentColor: string;
  illustrationId:
    | 'pengertian'
    | 'fungsi'
    | 'jenis'
    | 'bank_sentral'
    | 'bank_umum'
    | 'bpr'
    | 'produk'
    | 'kegiatan'
    | 'ojk'
    | 'lps'
    | 'studi_kasus'
    | 'kuis_akhir';
  summaryPoints: string[];
  explanation: string[];
  everydayExample: string;
  questions: Omit<QuizQuestion, 'topicTitle'>[];
}

export interface KunciMateriItem {
  id: number; // 1..10
  gateNumber: number;
  title: string;
  iconName: string;
  color: string;
  summary: string;
  keyFacts: string[];
  example: string;
  illustrationId: GateDefinition['illustrationId'];
}

export interface TeacherStudySection {
  id: number;
  badge: string;
  title: string;
  summary: string;
  points: string[];
  example?: string;
  accentColor: string;
  kind: 'materi' | 'poin' | 'contoh' | 'intisari';
}

export interface CharacterSkin {
  id: string;
  name: string;
  role: string;
  description: string;
  cost: number;
  jacketColor: string;
  vestColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  backpackColor: string;
  accentColor: string;
  skinColor: string;
  hairColor: string;
  headgearColor: string;
  accessory: 'cap' | 'beanie' | 'headphones' | 'visor_cap';
}

export interface LevelConfig {
  level: 1 | 2 | 3;
  name: string;
  subtitle: string;
  baseSpeed: number;
  maxSpeed: number;
  obstacleDensity: number;
  badgeColor: string;
}

export interface ActivePowerUps {
  magnetTime: number;
  doubleScoreTime: number;
}

export interface HudSnapshot {
  score: number;
  runCoins: number;
  level: 1 | 2 | 3;
  distanceMeters: number;
  nextGateNumber: number; // 1..totalGates, or totalGates + 1 when all passed
  totalGates: number;
  secondsToNextGate: number;
  powerUps: ActivePowerUps;
  comboCoins: number;
  boosting: boolean;
  lives: number;
  maxLives: number;
}

export interface GameSettings {
  questionCount: number; // 1..30
  gateIntervalMinSeconds: number; // 5..180
  gateIntervalMaxSeconds: number; // 5..180
  questionTimeLimitSeconds: number; // 5..300
  gameDurationSeconds: number; // 0 = tanpa batas, 30..3600 detik
}

export interface TeacherMaterialConfig {
  enabled: boolean;
  topicTitle: string;
  materialText: string;
  summary: string;
  keyFacts: string[];
  example: string;
  questions: QuizQuestion[];
  gameSettings?: GameSettings;
  updatedAt: string;
}

export interface LaunchedGameSession {
  code: string;
  teacherId?: string;
  teacherEmail?: string;
  title: string;
  materialText: string;
  summary: string;
  keyFacts: string[];
  example: string;
  questions: QuizQuestion[];
  gameSettings?: GameSettings;
  active: boolean;
  createdAt: string;
  joinedStudentIds: string[];
  shareToken?: string;
  shareUrl?: string;
}

export interface RunSessionRecord {
  id: string;
  date: string;
  level: 1 | 2 | 3;
  score: number;
  coinsEarned: number;
  questionsAnswered: number;
  totalQuestions?: number;
  correctAnswers: number;
  wrongAnswers: number;
  crashedToStart: boolean;
  durationSeconds: number;
  topicTitle?: string;
  roomCode?: string;
  teacherId?: string;
}

export interface StudentProfile {
  id: string;
  name: string;
  kelas: string;
  profileConfirmed?: boolean;
  selectedCharacterId: string;
  unlockedCharacterIds: string[];
  totalCoins: number;
  bestScore: number;
  totalScore: number;
  completedRuns: number;
  learnedMaterialIds: number[]; // 1..10
  totalCorrect: number;
  totalWrong: number;
  totalPlayTimeSeconds: number;
  lastLevel: 1 | 2 | 3;
  sessions: RunSessionRecord[];
  roomCodes?: string[];
  teacherIds?: string[];
  updatedAt: string;
}

export interface TeacherAccountInfo {
  teacherId: string;
  email: string;
  name: string;
  token: string;
}

export interface ReportPermissionItem {
  id: string;
  teacherId: string;
  teacherEmail: string;
  requesterName: string;
  requesterEmail: string;
  note: string;
  status: 'pending' | 'approved' | 'revoked';
  createdAt: string;
  updatedAt: string;
}
