import type { LanguageCode } from "../lib/languages";

export type { LanguageCode };

export type CEFRLevel = "A0" | "A1" | "A2" | "B1" | "B2" | "C1";

export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "pronoun"
  | "preposition"
  | "conjunction"
  | "article"
  | "phrase"
  | "other";

export type ReviewRating = "again" | "hard" | "good" | "easy";

export interface WordBreakdown {
  word: string;
  translation: string;
  pos?: string | null;
}

export interface StorySentence {
  target: string;
  native: string;
  new_words: string[];
  /**
   * Per-word translations for the in-sentence tooltip. Optional — older
   * stories generated before this field existed don't have it; the UI
   * falls back to making only LLM-flagged target_words tappable.
   */
  breakdown?: WordBreakdown[] | null;
}

export interface ComprehensionQuestion {
  q_target: string;
  q_native: string;
  options_target: string[];
  correct_index: number;
}

export interface StoryWord {
  id: string;
  lemma: string;
  pos: PartOfSpeech;
  gender: string | null;
  plural: string | null;
  translation: string | null;
  example_target: string | null;
  frequency_rank: number | null;
}

export interface StoryContent {
  sentences: StorySentence[];
  comprehension_questions: ComprehensionQuestion[];
}

export interface Story {
  id: string;
  level: CEFRLevel;
  target_language: LanguageCode;
  native_language: LanguageCode;
  title: string;
  content: StoryContent;
  target_words: StoryWord[];
  generated_by_provider: string | null;
  generated_by_model: string | null;
  generation_cost_usd: number | null;
  created_at: string;
  module_id?: string | null;
  perceived_difficulty?: StoryDifficultyValue | null;
}

export interface StoryListItem {
  id: string;
  level: CEFRLevel;
  target_language: LanguageCode;
  title: string;
  created_at: string;
}

export interface CardOut {
  id: string;
  vocab_item_id: string;
  lemma: string;
  pos: PartOfSpeech;
  translation: string | null;
  example_target: string | null;
  gender: string | null;
  state: "new" | "learning" | "reviewing" | "relearning" | "suspended";
  interval_days: number;
  next_review_at: string | null;
  repetitions: number;
  ease: number;
  next_intervals: Record<"again" | "hard" | "good" | "easy", number>;
}

// --- El taller (F0): tarjetas de tema libre, aisladas del alemán ---

export type TallerCardState = "new" | "learning" | "reviewing" | "relearning" | "suspended";

export interface StudyCardOut {
  id: string;
  front: string;
  back: string;
  tags: string[];
  batch_id: string;
  archived_at: string | null;
  state: TallerCardState;
  interval_days: number;
  next_review_at: string;
  last_reviewed_at: string | null;
  repetitions: number;
  next_intervals: Record<"again" | "hard" | "good" | "easy", number>;
  created_at: string;
  updated_at: string;
}

export interface TallerTagCount {
  tag: string;
  count: number;
}

export interface TallerOverview {
  total: number;
  due: number;
  tags: TallerTagCount[];
}

export interface TallerCardList {
  total: number;
  items: StudyCardOut[];
}

export interface TallerBulkOut {
  created: number;
  cards: StudyCardOut[];
}

export type AuthMethod = "password" | "google";

export interface User {
  id: string;
  email: string | null;
  is_superuser: boolean;
  display_name: string;
  level: CEFRLevel;
  native_language: LanguageCode;
  target_language: LanguageCode;
  learning_context: string | null;
  auth_methods: AuthMethod[];
  needs_onboarding: boolean;
  study_languages: string[];
}

export type InvitationState = "active" | "expired" | "used" | "revoked";

export interface Invitation {
  id: string;
  token: string;
  email: string | null;
  note: string | null;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  used_by: string | null;
  revoked_at: string | null;
  state: InvitationState;
  share_url: string;
}

/** What an invitation link says to whoever opens it. */
export type InvitePublic = Pick<Invitation, "email" | "expires_at" | "state">;

export interface InvitationCreate {
  email?: string;
  note?: string;
  ttl_days?: number;
}

export interface WaitlistRow {
  id: string;
  email: string;
  locale: string | null;
  created_at: string;
  invited_at: string | null;
}

export interface PhonemeScore {
  phoneme: string;
  accuracy_score: number;
}

export interface WordScore {
  word: string;
  accuracy_score: number;
  error_type: "None" | "Mispronunciation" | "Omission" | "Insertion" | string;
  phonemes: PhonemeScore[];
}

export interface PronunciationOverallScores {
  accuracy: number;
  fluency: number;
  completeness: number;
  pronunciation: number;
}

export interface PronunciationScoreResponse {
  recognized_text: string;
  reference_text: string;
  language: string;
  scores: PronunciationOverallScores;
  words: WordScore[];
}

export interface PhoneticHintsResponse {
  /** Map of original word → hyphenated stress hint, e.g. "au-to-BÚS". */
  hints: Record<string, string>;
}

export interface DiagnoseRequest {
  language: string;
  word: string;
  phonemes: PhonemeScore[];
}

export interface DiagnoseResponse {
  tip: string;
  weakest_phoneme: string;
}

// ---- Finish quiz + insight + attempts ----------------------------------

export interface MCQuizItem {
  type: "mc";
  cap: string;
  prompt: string;
  options: string[];
  correct: number;
  after?: string | null;
}

export interface ClozeQuizItem {
  type: "cloze";
  cap: string;
  sentence_pre: string;
  sentence_post: string;
  answer: string;
  en?: string | null;
  hint?: string | null;
}

export interface ShadowQuizItem {
  type: "shadow";
  cap: string;
  sentence: string;
  en?: string | null;
  after?: string | null;
}

export interface GenderClozeQuizItem {
  type: "gender_cloze";
  cap: string;
  lemma: string;
  vocab_item_id: string;
  en?: string | null;
}

export interface GenderReviewItem {
  vocab_item_id: string;
  lemma: string;
  en?: string | null;
}

export type QuizItem =
  | MCQuizItem
  | ClozeQuizItem
  | ShadowQuizItem
  | GenderClozeQuizItem;

export interface QuizResponse {
  items: QuizItem[];
}

export interface InsightResponse {
  title: string;
  body: string;
}

export interface KlaraNoteResponse {
  body: string;
}

export interface L1GenderNote {
  lemma: string;
  gender: "der" | "die" | "das";
  note: string;
}

export interface L1GenderNotesResponse {
  notes: L1GenderNote[];
}

export interface PronunciationAttemptIn {
  sentence_index: number;
  reference_text: string;
  recognized_text?: string | null;
  overall_score: number;
  word_bands: Record<string, "good" | "ok" | "bad">;
}

export interface GenderAttemptIn {
  vocab_item_id: string;
  picked_article: "der" | "die" | "das";
}

export interface GenderRule {
  suffix: string;
  suffix_class: "hard" | "tendency";
  rule_gender: "der" | "die" | "das";
  is_exception: boolean;
}

export interface GenderAttemptOut {
  was_correct: boolean;
  correct_gender: string;
  rule?: GenderRule | null;
}

export interface QuizAttemptIn {
  question_index: number;
  // No "gender_cloze": gender is graded server-side via recordGenderAttempt, not
  // through this client-trusted generic attempt. The Quiz dispatcher guards the
  // recordQuizAttempt call with `q.type !== "gender_cloze"`, which narrows q.type
  // to these three at the call site.
  question_type: "mc" | "cloze" | "shadow";
  was_correct: boolean;
  was_revealed: boolean;
  // Instrumentación (consenso 2026-07-13): elapsed desde que el ítem aparece
  // hasta que se responde, y en qué pase ocurrió. Va al slot JSONB
  // quiz_attempts.detail que ya existía sin uso.
  detail?: { elapsed_ms: number; phase: "main" | "retry" } | null;
}

export type ScheduleBucket =
  | "not_in_srs"
  | "due_now"
  | "soon"
  | "this_week"
  | "next_week"
  | "later";

export interface ScheduleEntry {
  vocab_item_id: string;
  has_card: boolean;
  bucket: ScheduleBucket;
  next_review_at: string | null;
}

export interface ScheduleResponse {
  entries: ScheduleEntry[];
}

export interface MCResolveResponse {
  transcript: string;
  picked_index: number | null;
  option_scores: number[];
}

export type StoryDifficultyValue = "too_easy" | "right" | "too_hard";

export interface UserUpdate {
  display_name?: string;
  level?: CEFRLevel;
  native_language?: LanguageCode;
  target_language?: LanguageCode;
  learning_context?: string | null;
  study_languages?: string[] | null;
}

export interface PronunciationReviewIn {
  cardId: string;
  focusText: string;
  sentenceTarget: string;
  wordBands: Record<number, "bad" | "ok" | "good">;
}

export interface RescheduledCard {
  focusText: string;
  intervalDays: number;
  nextReviewAt: string; // ISO 8601
}

export interface PronunciationBatchOut {
  rescheduled: RescheduledCard[];
}

// ---- Speak (voice conversation) — camelCase, serialized via aliases ------

export type SpeakBand = "good" | "ok" | "bad";

export interface SpeakToken {
  t: string;
  s: SpeakBand;
  focus: boolean;
}

export interface SpeakTarget {
  word: string;
  gloss: string | null;
  focusAccuracy: number;
  shouldIpa: string;
  modelSentence: string | null;
}

export interface SpeakReply {
  target: string;
  native: string;
}

/**
 * Discriminated on noSpeech: when true, every other field is default/null —
 * branch on it FIRST. lowConfidence carries the transcript but no
 * target/reply (the recognition is too shaky to correct honestly).
 */
export interface SpeakTurnResponse {
  noSpeech: boolean;
  lowConfidence: boolean;
  recognizedText: string;
  tokens: SpeakToken[];
  scores: { accuracy: number; fluency: number; pronunciation: number } | null;
  target: SpeakTarget | null;
  focusHit: boolean;
  focusClear: boolean;
  reply: SpeakReply | null;
}

export interface SpeakHistoryTurn {
  who: "klara" | "you";
  text: string;
}

export interface SpeakFinishWord {
  word: string;
  gloss: string | null;
  modelSentence: string | null;
}

export interface SpeakFinishRequest {
  language: string;
  focusSound: string;
  clearCount: number;
  totalCount: number;
  durationSeconds: number;
  words: SpeakFinishWord[];
  /** #127: links this summary to its per-turn speak_turns rows. */
  sessionId?: string;
}

export interface SpeakFinishResponse {
  added: number;
  skipped: number;
}

export interface ModulePathItem {
  id: string;
  sequence_order: number;
  title: string;
  cefr_level: string;
  can_dos: string[];
  grammatical_focus: string[];
  encountered: number;
  mastered: number;
  total: number;
  gender_encountered: number;
  gender_mastered: number;
  gender_total: number;
  stories_finished: number;
  stories_to_complete: number;
  completed: boolean;
  is_current: boolean;
  unlocked: boolean;
  library_available: number;
}

/** Perfil de Aprendizaje (F1.5). `stale` = hay respuestas más nuevas que la
 *  síntesis mostrada; `status` se ata a las 8 preguntas de consumo, no a 23/23. */
export interface LearnerProfileOut {
  answers: Record<string, unknown>;
  timings: Record<string, number>;
  facts: Record<string, unknown> | null;
  synthesis: string | null;
  version: number;
  derived_for_version: number | null;
  updated_at: string;
  status: "completo" | "a_medias";
  stale: boolean;
}

export interface LearnerProfileIn {
  answers: Record<string, unknown>;
  timings: Record<string, number>;
}

/** GET /today (spec 2026-10-09 §5.1): una línea por idioma de estudio. */
export interface TodayOut {
  lineas: Linea[];
}

// --- Klara en tres idiomas (spec 2026-10-09) ---

/** `tantear` pregunta lo que todavía no se enseñó: se registra y no mueve FSRS. */
export type Modo = "tantear" | "presentar" | "practicar" | "comprobar";
export type Faceta = "reconocer" | "oir" | "escribir" | "genero" | "aplicar" | "armar" | "pronunciar";

/** Lo que devuelve una dinámica por cada respuesta (spec §3.1). */
export interface Evidencia {
  item: string;
  faceta: Faceta;
  acierto: boolean;
  pistas: number;
  ms: number;
  detalle?: Record<string, unknown>;
}

/** Lo que viaja a POST /evidencias: la evidencia, su id, su corrida y de dónde salió. */
export interface EvidenciaIn extends Evidencia {
  id: string;
  run_id: string;
  dinamica: string;
  modo: Modo;
}

export interface ActividadOut {
  id: string;
  dinamica: string;
  modo: Modo;
  items: string[];
  faceta: Faceta;
  /** Viene de la cola de repasos (se rotula «Repaso», no «Prueba»). */
  repaso: boolean;
  contenido: unknown;
}

export interface LeccionRef {
  id: string;
  titulo: string;
  bajada: string;
}

export interface SesionOut {
  idioma: string;
  leccion: LeccionRef | null;
  actividades: ActividadOut[];
  /** ítem → cómo se nombra en pantalla. */
  etiquetas: Record<string, string>;
}

export interface RunIn {
  idioma: string;
  leccion_id: string | null;
  origen: "hoy" | "mapa";
  repasos: number;
}

export interface MapaResumen {
  idioma: string;
  estudias: boolean;
  nivel: string;
  progreso: number;
  vencen: number;
}

/** Una lección en el mapa. `hecha` se repite en práctica; `actual` es la de Hoy; las otras dos no se abren. */
export interface LeccionEnMapa {
  /** `idioma/unidad/leccion`. */
  id: string;
  unidad: string;
  leccion: string;
  titulo: string;
  bajada: string;
  estado: "hecha" | "actual" | "siguiente" | "bloqueada";
}

/** 0: la faceta no tiene fila; 1: se está aprendiendo (intervalo de menos de 21 días); 2: sabida. */
export interface FacetaSabida {
  faceta: Faceta;
  nivel: 0 | 1 | 2;
}

export interface ItemSabido {
  item: string;
  /** Cómo se nombra en pantalla: «der Tisch», «あ». */
  etiqueta: string;
  genero: "m" | "f" | "n" | null;
  facetas: FacetaSabida[];
}

export interface UnidadEnMapa {
  id: string;
  titulo: string;
  nivel: string;
  puedo: string[];
  vista: "tabla" | "lista";
  /** Solo en `tabla`: las claves de los ítems por fila, con `null` en los huecos. */
  filas: (string | null)[][] | null;
  lecciones: LeccionEnMapa[];
  sabes: ItemSabido[];
}

/** GET /mapas/{idioma} (spec 2026-10-09 §5.3). */
export interface MapaDetalle {
  idioma: string;
  escala: string[];
  nivel: string;
  /** El «estás aquí» en la escala, de 0 a 1. */
  posicion: number;
  unidades: UnidadEnMapa[];
}

/** Una línea de Hoy (spec §5.1). */
export interface Linea {
  idioma: string;
  estado: "hecha" | "ahora" | "pendiente";
  minutos: number;
  repasos: number;
  leccion: LeccionRef | null;
  hecho: { repasos: number; leccion: string | null } | null;
}
