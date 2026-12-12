import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServiceClient, isServiceConfigured } from "@/lib/supabase/admin";
import { toGrade } from "@/lib/utils";
import { hasSummary } from "@/lib/summaries";

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: "student" | "tutor" | "admin";
  level: string | null;
  study_subjects: string[] | null;
  xp: number;
  current_streak: number;
  longest_streak: number;
  daily_goal_xp: number;
  last_active_date: string | null;
};

/** The fixed vocabulary a student picks from at signup. */
export type StudySubjectToken = "combined" | "biology" | "chemistry";
export const STUDY_SUBJECT_OPTIONS: {
  token: StudySubjectToken;
  label: string;
  blurb: string;
}[] = [
  { token: "combined", label: "Combined Science", blurb: "Biology + Chemistry in one subject" },
  { token: "biology", label: "Pure Biology", blurb: "Full Biology syllabus" },
  { token: "chemistry", label: "Pure Chemistry", blurb: "Full Chemistry syllabus" },
];

export type OutcomeMastery = {
  outcomeId: string;
  statement: string;
  code: string | null;
  frequency: number;
  mastery: number;
  confidence: number;
  attempts: number;
  subtopic: string;
  topic: string;
  topicId: string | null;
  subject: string;
};

export type StudyBucket = {
  key: "fix_first" | "high_priority" | "low_hanging";
  title: string;
  blurb: string;
  items: OutcomeMastery[];
};

export type DailyActivity = { day: string; xp: number; minutes: number };

export type StudentDashboard = {
  profile: Profile | null;
  overallMastery: number;
  predictedGrade: string;
  readiness: number;
  outcomes: OutcomeMastery[];
  buckets: StudyBucket[];
  activity: DailyActivity[];
  hasData: boolean;
};

export type Classroom = {
  id: string;
  name: string;
  invite_code: string;
  subject: string | null;
  memberCount: number;
  created_at: string;
};

/** Classrooms owned by the current tutor, with member counts. */
export async function getTutorClassrooms(): Promise<Classroom[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("classrooms")
    .select(
      "id, name, invite_code, academic_year, subject:subjects(name), classroom_members(count)"
    )
    .eq("tutor_id", user.id)
    .order("academic_year", { ascending: false });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((c: any) => ({
    id: c.id,
    name: c.name,
    invite_code: c.invite_code,
    subject: c.subject?.name ?? null,
    memberCount: c.classroom_members?.[0]?.count ?? 0,
    created_at: c.academic_year ?? "",
  }));
}

export type TutorOverview = {
  classCount: number;
  studentCount: number; // distinct students across all classes
  totalAttempts: number;
  avgPct: number | null; // mean across classes' answered questions
  weakTopics: WeakTopic[]; // weakest topics aggregated across classes
};

/**
 * Cross-class summary for the tutor landing dashboard. Aggregates the same
 * per-class insight RPCs so the numbers always agree with each class page.
 */
export async function getTutorOverview(): Promise<TutorOverview> {
  const empty: TutorOverview = {
    classCount: 0,
    studentCount: 0,
    totalAttempts: 0,
    avgPct: null,
    weakTopics: [],
  };
  if (!isSupabaseConfigured) return empty;

  const classes = await getTutorClassrooms();
  if (classes.length === 0) return empty;

  const perClass = await Promise.all(
    classes.map((c) => getClassInsights(c.id))
  );

  const students = new Set<string>();
  let totalAttempts = 0;
  let pctSum = 0;
  let pctWeight = 0;
  // topicId -> weighted aggregate
  const topicAgg = new Map<
    string,
    { topicName: string; subject: string; attempts: number; pctSum: number; students: number }
  >();

  for (const ins of perClass) {
    for (const s of ins.students) {
      students.add(s.studentId);
      totalAttempts += s.attempts;
      if (s.avgPct != null) {
        pctSum += s.avgPct * Math.max(1, s.attempts);
        pctWeight += Math.max(1, s.attempts);
      }
    }
    for (const t of ins.weakTopics) {
      const a =
        topicAgg.get(t.topicId) ??
        { topicName: t.topicName, subject: t.subject, attempts: 0, pctSum: 0, students: 0 };
      a.attempts += t.attempts;
      if (t.avgPct != null) a.pctSum += t.avgPct * Math.max(1, t.attempts);
      a.students += t.students;
      topicAgg.set(t.topicId, a);
    }
  }

  const weakTopics: WeakTopic[] = [...topicAgg.entries()]
    .map(([topicId, a]) => ({
      topicId,
      topicName: a.topicName,
      subject: a.subject,
      attempts: a.attempts,
      avgPct: a.attempts > 0 ? Math.round(a.pctSum / Math.max(1, a.attempts)) : null,
      students: a.students,
    }))
    .sort((x, y) => (x.avgPct ?? 101) - (y.avgPct ?? 101))
    .slice(0, 6);

  return {
    classCount: classes.length,
    studentCount: students.size,
    totalAttempts,
    avgPct: pctWeight > 0 ? Math.round(pctSum / pctWeight) : null,
    weakTopics,
  };
}

// ── Question bank ────────────────────────────────────────────────────────────
// ── Topic notes ──────────────────────────────────────────────────────────────
export type TopicNotesView = {
  topicName: string;
  subject: string;
  keyPoints: string[];
  misconceptions: { claim: string; correction: string }[];
  /** Full markdown document (preferred). When present, render this instead of
   * the key-point bullets. */
  body: string | null;
  hasNotes: boolean;
  studentNotes: string;
  imageUrl: string | null;
};

export async function getTopicNotes(topicId: string): Promise<TopicNotesView | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: topic } = await supabase
    .from("topics")
    .select("name, subject:subjects(name)")
    .eq("id", topicId)
    .single();
  if (!topic) return null;

  // image_url (0022) and body (0027) — degrade gracefully if not yet run.
  let notesQ = await supabase
    .from("topic_notes")
    .select("key_points, misconceptions, image_url, body")
    .eq("topic_id", topicId)
    .maybeSingle();
  if (notesQ.error) {
     
    notesQ = (await supabase
      .from("topic_notes")
      .select("key_points, misconceptions")
      .eq("topic_id", topicId)
      .maybeSingle()) as any;
  }
  const notes = notesQ.data;

  let studentNotes = "";
  if (user) {
    const { data: sn } = await supabase
      .from("student_notes")
      .select("content")
      .eq("student_id", user.id)
      .eq("topic_id", topicId)
      .maybeSingle();
    studentNotes = sn?.content ?? "";
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subjectName = (topic as any)?.subject?.name ?? "";
  return {
    topicName: topic.name,
    subject: subjectName,
    keyPoints: (notes?.key_points as string[]) ?? [],
    misconceptions:
      (notes?.misconceptions as { claim: string; correction: string }[]) ?? [],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: ((notes as any)?.body as string) ?? null,
    hasNotes: !!notes,
    studentNotes,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    imageUrl: (notes as any)?.image_url ?? null,
  };
}

// ── Practice review / history ────────────────────────────────────────────────
export type PracticeLogItem = {
  id: string;
  topic: string | null;
  stem: string;
  marks: number | null;
  answer: string | null;
  awarded: number | null;
  awardedPoints: string[];
  missingPoints: string[];
  modelAnswer: string | null;
  improvedAnswer: string | null;
  feedback: string | null;
  createdAt: string;
};

export async function getPracticeHistory(limit = 50): Promise<PracticeLogItem[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("practice_log")
    .select(
      "id, stem, marks, answer, awarded, awarded_points, missing_points, model_answer, improved_answer, feedback, created_at, topic:topics(name)"
    )
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
    id: r.id,
    topic: r.topic?.name ?? null,
    stem: r.stem,
    marks: r.marks,
    answer: r.answer,
    awarded: r.awarded,
    awardedPoints: r.awarded_points ?? [],
    missingPoints: r.missing_points ?? [],
    modelAnswer: r.model_answer,
    improvedAnswer: r.improved_answer,
    feedback: r.feedback,
    createdAt: r.created_at,
  }));
}

// ── Gamification ─────────────────────────────────────────────────────────────
import type { GamiStats } from "@/lib/gamification";

export async function getGamification(): Promise<GamiStats> {
  const empty: GamiStats = {
    xp: 0,
    currentStreak: 0,
    longestStreak: 0,
    attempts: 0,
    fullMarks: 0,
    maxMastery: 0,
    submissions: 0,
    cardReviews: 0,
    seed: "atlas",
  };
  if (!isSupabaseConfigured) return empty;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty;

  const [profile, attemptRows, mastery, subs, reviews, practice] = await Promise.all([
    supabase.from("profiles").select("xp, current_streak, longest_streak").eq("id", user.id).single(),
    supabase.from("attempts").select("awarded_marks, max_marks").eq("student_id", user.id).limit(2000),
    supabase.from("mastery").select("mastery_score").eq("student_id", user.id).order("mastery_score", { ascending: false }).limit(1),
    supabase.from("assignment_submissions").select("assignment_id", { count: "exact", head: true }).eq("student_id", user.id).eq("status", "submitted"),
    supabase.from("flashcard_reviews").select("flashcard_id", { count: "exact", head: true }).eq("student_id", user.id),
    // Question-bank practice is logged here, not in `attempts`.
    supabase.from("practice_log").select("awarded, marks").eq("student_id", user.id).limit(2000),
  ]);

  const attempts = [
    ...(attemptRows.data ?? []),
    ...(practice.data ?? []).map((p) => ({ awarded_marks: p.awarded, max_marks: p.marks })),
  ];
  const fullMarks = attempts.filter(
    (a) => a.max_marks != null && Number(a.awarded_marks) >= Number(a.max_marks)
  ).length;

  return {
    xp: profile.data?.xp ?? 0,
    currentStreak: profile.data?.current_streak ?? 0,
    longestStreak: profile.data?.longest_streak ?? 0,
    attempts: attempts.length,
    fullMarks,
    maxMastery: Math.round(Number(mastery.data?.[0]?.mastery_score ?? 0)),
    submissions: subs.count ?? 0,
    cardReviews: reviews.count ?? 0,
    seed: user.id,
  };
}

// ── Flashcards ───────────────────────────────────────────────────────────────
export type FlashcardDeck = {
  subtopicId: string;
  subtopicName: string;
  topic: string;
  subject: string;
  total: number;
  due: number;
};

export async function getFlashcardDecks(): Promise<FlashcardDeck[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: cards } = await supabase
    .from("flashcards")
    .select("id, subtopic:subtopics(id, name, topic:topics(name, subject:subjects(name)))");

  const dueByCard = new Map<string, boolean>();
  if (user) {
    const { data: reviews } = await supabase
      .from("flashcard_reviews")
      .select("flashcard_id, due_at")
      .eq("student_id", user.id);
    const now = Date.now();
    for (const r of reviews ?? [])
      dueByCard.set(r.flashcard_id, new Date(r.due_at).getTime() <= now);
  }

  const decks = new Map<string, FlashcardDeck>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const c of (cards ?? []) as any[]) {
    const st = c.subtopic;
    if (!st) continue;
    const d =
      decks.get(st.id) ??
      ({
        subtopicId: st.id,
        subtopicName: st.name,
        topic: st.topic?.name ?? "",
        subject: st.topic?.subject?.name ?? "",
        total: 0,
        due: 0,
      } as FlashcardDeck);
    d.total += 1;
    // New (no review row) counts as due.
    if (!dueByCard.has(c.id) || dueByCard.get(c.id)) d.due += 1;
    decks.set(st.id, d);
  }
  return [...decks.values()].sort((a, b) => b.due - a.due);
}

export type StudyCard = {
  id: string;
  front: string;
  back: string;
  imageUrl: string | null;
  isNew: boolean;
  due: boolean;
};

export async function getStudyCards(
  subtopicId: string
): Promise<{ subtopicName: string; cards: StudyCard[] }> {
  if (!isSupabaseConfigured) return { subtopicName: "", cards: [] };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: st } = await supabase
    .from("subtopics")
    .select("name")
    .eq("id", subtopicId)
    .single();

  const { data: cards } = await supabase
    .from("flashcards")
    .select("id, front, back, image_url")
    .eq("subtopic_id", subtopicId);

  const reviewByCard = new Map<string, number>();
  if (user) {
    const { data: reviews } = await supabase
      .from("flashcard_reviews")
      .select("flashcard_id, due_at")
      .eq("student_id", user.id);
    for (const r of reviews ?? [])
      reviewByCard.set(r.flashcard_id, new Date(r.due_at).getTime());
  }
  const now = Date.now();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapped: StudyCard[] = (cards ?? []).map((c: any) => {
    const has = reviewByCard.has(c.id);
    return {
      id: c.id,
      front: c.front,
      back: c.back,
      imageUrl: c.image_url ?? null,
      isNew: !has,
      due: !has || (reviewByCard.get(c.id) ?? 0) <= now,
    };
  });
  // Due/new first.
  mapped.sort((a, b) => Number(b.due) - Number(a.due));
  return { subtopicName: st?.name ?? "", cards: mapped };
}

export type EditableCard = {
  id: string;
  front: string;
  back: string;
  classroomId: string | null;
  imageUrl: string | null;
};

/**
 * Cards in a subtopic deck the current user can edit: their own always, plus
 * the shared (curated) cards when they're an admin — so admins can attach
 * diagrams to the shared organelle decks.
 */
export async function getEditableCards(subtopicId: string): Promise<EditableCard[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const isAdmin = profile?.role === "admin";

  let query = supabase
    .from("flashcards")
    .select("id, front, back, classroom_id, image_url, created_by")
    .eq("subtopic_id", subtopicId);
  query = isAdmin
    ? query.or(`created_by.eq.${user.id},created_by.is.null`)
    : query.eq("created_by", user.id);
  const { data } = await query.order("created_at", { ascending: true });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((c: any) => ({
    id: c.id,
    front: c.front,
    back: c.back,
    classroomId: c.classroom_id ?? null,
    imageUrl: c.image_url ?? null,
  }));
}

// ── Cloze (fill-in-the-blank) ────────────────────────────────────────────────
export type ClozeDeck = {
  subtopicId: string;
  subtopicName: string;
  topic: string;
  subject: string;
  total: number;
};

export async function getClozeDecks(): Promise<ClozeDeck[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("cloze_items")
    .select("id, subtopic:subtopics(id, name, topic:topics(name, subject:subjects(name)))");
  const decks = new Map<string, ClozeDeck>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const c of (data ?? []) as any[]) {
    const st = c.subtopic;
    if (!st) continue;
    const d =
      decks.get(st.id) ??
      ({
        subtopicId: st.id,
        subtopicName: st.name,
        topic: st.topic?.name ?? "",
        subject: st.topic?.subject?.name ?? "",
        total: 0,
      } as ClozeDeck);
    d.total += 1;
    decks.set(st.id, d);
  }
  return [...decks.values()].sort((a, b) => a.subject.localeCompare(b.subject));
}

export type ClozeItem = { id: string; text: string; answer: string };

export async function getClozeItems(
  subtopicId: string
): Promise<{ subtopicName: string; items: ClozeItem[] }> {
  if (!isSupabaseConfigured) return { subtopicName: "", items: [] };
  const supabase = await createClient();
  const { data: st } = await supabase
    .from("subtopics")
    .select("name")
    .eq("id", subtopicId)
    .single();
  const { data } = await supabase
    .from("cloze_items")
    .select("id, text, answer")
    .eq("subtopic_id", subtopicId)
    .limit(50);
  const items = (data ?? []).map((c) => ({ id: c.id, text: c.text, answer: c.answer }));
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return { subtopicName: st?.name ?? "", items };
}

export type BankTopic = {
  topicId: string;
  topicName: string;
  subject: string;
  bankCount: number;
  extractedCount: number;
};

export async function getQuestionBank(): Promise<BankTopic[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();

  // Topics with discipline, degrading gracefully if 0018 isn't run yet.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let topicsQ: any = await supabase
    .from("topics")
    .select("id, name, sort_order, discipline, subject:subjects(name)")
    .order("sort_order");
  if (topicsQ.error) {
    topicsQ = await supabase
      .from("topics")
      .select("id, name, sort_order, subject:subjects(name)")
      .order("sort_order");
  }
  const [{ data: bankQ }, { data: genQ }, { data: exQ }] = await Promise.all([
    supabase.from("questions").select("id, subtopic:subtopics(topic_id)"),
    supabase.from("generated_questions").select("topic_id").limit(10000),
    supabase.from("extracted_questions").select("topic_id, detected_topic_name").limit(10000),
  ]);
  const topics = topicsQ.data ?? [];

  // Map lowercased topic name -> id, to rescue extracted rows whose topic_id
  // is null (extracted before the syllabus existed) via their detected name.
   
  const idByName = new Map<string, string>(
    (topics ?? []).map((t: any) => [String(t.name).toLowerCase(), t.id as string])
  );

  const bankByTopic = new Map<string, number>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (bankQ ?? []) as any[]) {
    const tid = q.subtopic?.topic_id;
    if (tid) bankByTopic.set(tid, (bankByTopic.get(tid) ?? 0) + 1);
  }
  // The reusable AI bank (generated_questions) counts as "bank" too.
  for (const q of genQ ?? []) {
    if (q.topic_id) bankByTopic.set(q.topic_id, (bankByTopic.get(q.topic_id) ?? 0) + 1);
  }
  const exByTopic = new Map<string, number>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (exQ ?? []) as any[]) {
    const tid =
      q.topic_id ??
      (q.detected_topic_name ? idByName.get(String(q.detected_topic_name).toLowerCase()) : null);
    if (tid) exByTopic.set(tid, (exByTopic.get(tid) ?? 0) + 1);
  }

  // For Combined Science, present tagged topics under "Combined Biology" /
  // "Combined Chemistry" so the two disciplines are browsable separately.
  const displaySubject = (subjectName: string, discipline: string | null) => {
    if (subjectName.toLowerCase().includes("combined") && discipline) {
      const label = discipline.charAt(0).toUpperCase() + discipline.slice(1);
      return `Combined ${label}`;
    }
    return subjectName;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (topics ?? []).map((t: any) => ({
    topicId: t.id,
    topicName: t.name,
    subject: displaySubject(t.subject?.name ?? "", t.discipline ?? null),
    bankCount: bankByTopic.get(t.id) ?? 0,
    extractedCount: exByTopic.get(t.id) ?? 0,
  }));
}

export type FlashcardTopic = {
  topicId: string;
  topicName: string;
  subject: string;
  cardCount: number;
};

/**
 * Per-topic count of curated (shared) flashcards, for the admin flashcards
 * browser. Mirrors getQuestionBank so admins see coverage at a glance and can
 * review every deck WITHOUT dropping into the student /cards experience.
 */
export async function getFlashcardBank(): Promise<FlashcardTopic[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let topicsQ: any = await supabase
    .from("topics")
    .select("id, name, sort_order, discipline, subject:subjects(name)")
    .order("sort_order");
  if (topicsQ.error) {
    topicsQ = await supabase
      .from("topics")
      .select("id, name, sort_order, subject:subjects(name)")
      .order("sort_order");
  }
  const topics = topicsQ.data ?? [];

  const { data: fcQ } = await supabase
    .from("flashcards")
    .select("subtopic:subtopics(topic_id)")
    .is("created_by", null)
    .limit(10000);
  const byTopic = new Map<string, number>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const c of (fcQ ?? []) as any[]) {
    const tid = c.subtopic?.topic_id;
    if (tid) byTopic.set(tid, (byTopic.get(tid) ?? 0) + 1);
  }

  const displaySubject = (subjectName: string, discipline: string | null) => {
    if (subjectName.toLowerCase().includes("combined") && discipline) {
      const label = discipline.charAt(0).toUpperCase() + discipline.slice(1);
      return `Combined ${label}`;
    }
    return subjectName;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (topics ?? []).map((t: any) => ({
    topicId: t.id,
    topicName: t.name,
    subject: displaySubject(t.subject?.name ?? "", t.discipline ?? null),
    cardCount: byTopic.get(t.id) ?? 0,
  }));
}

export type TopicCoverage = {
  topicId: string;
  topicName: string;
  subject: string;
  hasNotes: boolean;
  hasSummary: boolean;
  cardCount: number;
  questionCount: number; // our own bank/generated — excludes paper extracts
};

export type SubjectCoverage = {
  subject: string;
  topics: TopicCoverage[];
  totals: { topics: number; notes: number; summary: number; questions: number; flashcards: number };
};

/**
 * Admin content-coverage overview: for every topic, which of the four assets
 * (notes, summary, questions, flashcards) exist. Built by composing the bank
 * and flashcard aggregators so there's a single source of truth per asset.
 */
export async function getContentCoverage(): Promise<SubjectCoverage[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();

  const [bank, cards] = await Promise.all([getQuestionBank(), getFlashcardBank()]);
  const { data: notesRows } = await supabase.from("topic_notes").select("topic_id");
  const notesSet = new Set((notesRows ?? []).map((r) => r.topic_id as string));
  const cardByTopic = new Map(cards.map((c) => [c.topicId, c.cardCount]));

  // getQuestionBank is ordered by sort_order and has exactly one row per topic,
  // so it's the spine. Summary comes from the committed registry.
  const bySubject = new Map<string, TopicCoverage[]>();
  for (const t of bank) {
    const cov: TopicCoverage = {
      topicId: t.topicId,
      topicName: t.topicName,
      subject: t.subject,
      hasNotes: notesSet.has(t.topicId),
      hasSummary: hasSummary(t.topicId),
      cardCount: cardByTopic.get(t.topicId) ?? 0,
      questionCount: t.bankCount,
    };
    const list = bySubject.get(t.subject) ?? [];
    list.push(cov);
    bySubject.set(t.subject, list);
  }

  return [...bySubject.entries()].map(([subject, topics]) => ({
    subject,
    topics,
    totals: {
      topics: topics.length,
      notes: topics.filter((t) => t.hasNotes).length,
      summary: topics.filter((t) => t.hasSummary).length,
      questions: topics.filter((t) => t.questionCount > 0).length,
      flashcards: topics.filter((t) => t.cardCount > 0).length,
    },
  }));
}

// ── Roster / assign targets ──────────────────────────────────────────────────
export type RosterStudent = { id: string; name: string; email: string | null; classroom: string };

export async function getTutorStudents(): Promise<RosterStudent[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data: classes } = await supabase
    .from("classrooms")
    .select("id, name")
    .eq("tutor_id", user.id);
  const ids = (classes ?? []).map((c) => c.id);
  if (ids.length === 0) return [];
  const nameById = new Map((classes ?? []).map((c) => [c.id, c.name]));
  const { data: members } = await supabase
    .from("classroom_members")
    .select("classroom_id, student:profiles(id, full_name, email)")
    .in("classroom_id", ids);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (members ?? []).map((m: any) => ({
    id: m.student?.id,
    name: m.student?.full_name ?? m.student?.email ?? "Student",
    email: m.student?.email ?? null,
    classroom: nameById.get(m.classroom_id) ?? "",
  }));
}

export type ClassroomDetail = {
  id: string;
  name: string;
  invite_code: string;
  members: { id: string; name: string; email: string | null }[];
};

export async function getClassroom(id: string): Promise<ClassroomDetail | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("classrooms")
    .select("id, name, invite_code")
    .eq("id", id)
    .single();
  if (!c) return null;
  const { data: members } = await supabase
    .from("classroom_members")
    .select("student:profiles(id, full_name, email)")
    .eq("classroom_id", id);
  return {
    id: c.id,
    name: c.name,
    invite_code: c.invite_code,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    members: (members ?? []).map((m: any) => ({
      id: m.student?.id,
      name: m.student?.full_name ?? m.student?.email ?? "Student",
      email: m.student?.email ?? null,
    })),
  };
}

// ── Tutor insights (weak areas) ──────────────────────────────────────────────
export type WeakTopic = {
  topicId: string;
  topicName: string;
  subject: string;
  attempts: number;
  avgPct: number | null;
  students: number;
};
export type ClassStudent = {
  studentId: string;
  name: string;
  attempts: number;
  avgPct: number | null;
};

/** Weakest topics + per-student summary for a classroom the tutor owns. */
export async function getClassInsights(
  classroomId: string
): Promise<{ weakTopics: WeakTopic[]; students: ClassStudent[] }> {
  if (!isSupabaseConfigured) return { weakTopics: [], students: [] };
  const supabase = await createClient();
  const [topics, students] = await Promise.all([
    supabase.rpc("tutor_class_weak_topics", { p_classroom_id: classroomId }),
    supabase.rpc("tutor_class_students", { p_classroom_id: classroomId }),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const weakTopics: WeakTopic[] = (topics.data ?? []).map((r: any) => ({
    topicId: r.topic_id,
    topicName: r.topic_name,
    subject: r.subject ?? "",
    attempts: Number(r.attempts) || 0,
    avgPct: r.avg_pct == null ? null : Number(r.avg_pct),
    students: Number(r.students) || 0,
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const studentRows: ClassStudent[] = (students.data ?? []).map((r: any) => ({
    studentId: r.student_id,
    name: r.name,
    attempts: Number(r.attempts) || 0,
    avgPct: r.avg_pct == null ? null : Number(r.avg_pct),
  }));
  return { weakTopics, students: studentRows };
}

// ── Assignments ──────────────────────────────────────────────────────────────
export type AssignmentSummary = {
  id: string;
  title: string;
  classroom: string | null;
  dueAt: string | null;
  questionCount: number;
  status: string; // assigned | in_progress | submitted
  score: number | null;
  maxScore: number | null;
};

export async function getStudentAssignments(): Promise<AssignmentSummary[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("assignments")
    .select(
      "id, title, due_at, classroom:classrooms(name), assignment_questions(count), assignment_submissions(status, score, max_score)"
    )
    .order("created_at", { ascending: false })
    .limit(50);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((a: any) => {
    const sub = a.assignment_submissions?.[0];
    return {
      id: a.id,
      title: a.title,
      classroom: a.classroom?.name ?? null,
      dueAt: a.due_at,
      questionCount: a.assignment_questions?.[0]?.count ?? 0,
      status: sub?.status ?? "assigned",
      score: sub?.score ?? null,
      maxScore: sub?.max_score ?? null,
    };
  });
}

export type AssignmentDetail = {
  id: string;
  title: string;
  questions: {
    id: string;
    stem: string;
    marks: number | null;
    type: string;
    commandWords: string[];
    topic: string | null;
  }[];
  status: string;
  score: number | null;
};

export async function getAssignment(id: string): Promise<AssignmentDetail | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("assignments")
    .select(
      "id, title, assignment_questions(id, stem, marks, type, command_words, sort_order, topic:topics(name)), assignment_submissions(status, score)"
    )
    .eq("id", id)
    .single();
  if (!a) return null;
  const sub = // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (a as any).assignment_submissions?.[0];
  return {
    id: a.id,
    title: a.title,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    questions: ((a as any).assignment_questions ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .sort((x: any, y: any) => (x.sort_order ?? 0) - (y.sort_order ?? 0))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((q: any) => ({
        id: q.id,
        stem: q.stem,
        marks: q.marks,
        type: q.type,
        commandWords: q.command_words ?? [],
        topic: q.topic?.name ?? null,
      })),
    status: sub?.status ?? "assigned",
    score: sub?.score ?? null,
  };
}

export type CurriculumOutcome = { id: string; code: string | null; statement: string; frequency: number };
export type CurriculumSubtopic = { id: string; name: string; outcomes: CurriculumOutcome[] };
export type CurriculumTopic = { id: string; name: string; subtopics: CurriculumSubtopic[]; outcomeCount: number; discipline: string | null };
export type CurriculumSubject = { id: string; name: string; code: string | null; topics: CurriculumTopic[] };

/**
 * Read topics including the `discipline` column, degrading gracefully if the
 * 0018 migration hasn't been run yet (so a missing column never blanks the
 * whole curriculum). Returns rows with `discipline` defaulted to null.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function selectTopicsWithDiscipline(supabase: any): Promise<any[]> {
  const withDisc = await supabase
    .from("topics")
    .select("id, subject_id, name, sort_order, discipline")
    .order("sort_order");
  if (!withDisc.error) return withDisc.data ?? [];
  const without = await supabase
    .from("topics")
    .select("id, subject_id, name, sort_order")
    .order("sort_order");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (without.data ?? []).map((t: any) => ({ ...t, discipline: null }));
}

/** Full curriculum tree for the admin browser. */
export async function getFullCurriculum(): Promise<CurriculumSubject[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();

  const [{ data: subjects }, topicsRes, { data: subtopics }, { data: outcomes }] =
    await Promise.all([
      supabase.from("subjects").select("id, name, syllabus_code, sort_order").order("sort_order"),
      selectTopicsWithDiscipline(supabase),
      supabase.from("subtopics").select("id, topic_id, name, sort_order").order("sort_order"),
      supabase.from("learning_outcomes").select("id, subtopic_id, code, statement, frequency_score"),
    ]);
  const topics = topicsRes;

   
  const outBySub = new Map<string, CurriculumOutcome[]>();
  for (const o of outcomes ?? []) {
    const list = outBySub.get(o.subtopic_id) ?? [];
    list.push({ id: o.id, code: o.code, statement: o.statement, frequency: o.frequency_score ?? 3 });
    outBySub.set(o.subtopic_id, list);
  }
  const subsByTopic = new Map<string, CurriculumSubtopic[]>();
  for (const st of subtopics ?? []) {
    const list = subsByTopic.get(st.topic_id) ?? [];
    list.push({ id: st.id, name: st.name, outcomes: outBySub.get(st.id) ?? [] });
    subsByTopic.set(st.topic_id, list);
  }
  const topicsBySubject = new Map<string, CurriculumTopic[]>();
  for (const t of topics ?? []) {
    const sts = subsByTopic.get(t.id) ?? [];
    const list = topicsBySubject.get(t.subject_id) ?? [];
    list.push({
      id: t.id,
      name: t.name,
      subtopics: sts,
      outcomeCount: sts.reduce((n, s) => n + s.outcomes.length, 0),
      discipline: t.discipline ?? null,
    });
    topicsBySubject.set(t.subject_id, list);
  }
  return (subjects ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    code: s.syllabus_code,
    topics: topicsBySubject.get(s.id) ?? [],
  }));
}

export type ResourceRow = {
  id: string;
  title: string;
  type: string;
  status: string;
  visibility: string;
  mine: boolean;
  extractedCount: number;
  file_size: number | null;
  created_at: string;
  subject: string | null;
};

export async function getResources(): Promise<ResourceRow[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = await supabase
    .from("resources")
    .select(
      "id, title, type, status, visibility, uploaded_by, extracted_count, file_size, created_at, subject:subjects(name)"
    )
    .order("created_at", { ascending: false })
    .limit(100);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
    id: r.id,
    title: r.title,
    type: r.type,
    status: r.status,
    visibility: r.visibility ?? "private",
    mine: !!user && r.uploaded_by === user.id,
    extractedCount: r.extracted_count ?? 0,
    file_size: r.file_size,
    created_at: r.created_at,
    subject: r.subject?.name ?? null,
  }));
}

export type SyllabusRow = {
  id: string;
  code: string | null;
  title: string;
  subjectName: string | null;
  examBody: string;
  level: string | null;
  track: string | null;
  topicCount: number;
  subtopicCount: number;
  outcomeCount: number;
  updatedAt: string;
};

/** Which syllabus documents have been ingested (admin overview). */
export async function getSyllabuses(): Promise<SyllabusRow[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("syllabuses")
    .select(
      "id, code, title, subject_name, exam_body, level, track, topic_count, subtopic_count, outcome_count, updated_at"
    )
    .order("subject_name", { ascending: true })
    .limit(100);

  // The stored topic/subtopic/outcome counts are a snapshot from ingest time,
  // taken BEFORE any dedup or manual edits on the Curriculum page — so they
  // drift from reality. Compute live counts per subject and prefer those, so
  // this page always agrees with Curriculum. Falls back to the snapshot if the
  // live query is unavailable.
  const liveBySubject = new Map<
    string,
    { topics: number; subtopics: number; outcomes: number }
  >();
  try {
    const [subjectsRes, topicsRes, subsRes, outsRes] = await Promise.all([
      supabase.from("subjects").select("id, name"),
      supabase.from("topics").select("id, subject_id"),
      supabase.from("subtopics").select("id, topic_id"),
      supabase.from("learning_outcomes").select("id, subtopic_id").limit(100000),
    ]);
     
    const subjectName = new Map<string, string>(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (subjectsRes.data ?? []).map((s: any) => [s.id, s.name])
    );
    const topicSubject = new Map<string, string>(); // topicId -> subjectId
    const topicsBySubject = new Map<string, number>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const t of (topicsRes.data ?? []) as any[]) {
      topicSubject.set(t.id, t.subject_id);
      topicsBySubject.set(t.subject_id, (topicsBySubject.get(t.subject_id) ?? 0) + 1);
    }
    const subtopicSubject = new Map<string, string>(); // subtopicId -> subjectId
    const subsBySubject = new Map<string, number>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const s of (subsRes.data ?? []) as any[]) {
      const subj = topicSubject.get(s.topic_id);
      if (!subj) continue;
      subtopicSubject.set(s.id, subj);
      subsBySubject.set(subj, (subsBySubject.get(subj) ?? 0) + 1);
    }
    const outsBySubject = new Map<string, number>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const o of (outsRes.data ?? []) as any[]) {
      const subj = subtopicSubject.get(o.subtopic_id);
      if (!subj) continue;
      outsBySubject.set(subj, (outsBySubject.get(subj) ?? 0) + 1);
    }
    for (const [subjId, name] of subjectName) {
      liveBySubject.set(name, {
        topics: topicsBySubject.get(subjId) ?? 0,
        subtopics: subsBySubject.get(subjId) ?? 0,
        outcomes: outsBySubject.get(subjId) ?? 0,
      });
    }
  } catch {
    // Fall back to stored snapshot counts below.
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => {
    const live = r.subject_name ? liveBySubject.get(r.subject_name) : undefined;
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      subjectName: r.subject_name,
      examBody: r.exam_body ?? "G3",
      level: r.level,
      track: r.track,
      topicCount: live && live.topics > 0 ? live.topics : r.topic_count ?? 0,
      subtopicCount:
        live && live.subtopics > 0 ? live.subtopics : r.subtopic_count ?? 0,
      outcomeCount:
        live && live.outcomes > 0 ? live.outcomes : r.outcome_count ?? 0,
      updatedAt: r.updated_at,
    };
  });
}

export type PaperView = {
  id: string;
  title: string;
  status: string;
  subject: string | null;
  source: string | null; // e.g. "Anglo-Chinese School · Prelim 2024"
  topics: {
    topicId: string | null;
    topicName: string;
    questions: {
      id: string;
      number: string | null;
      stem: string;
      marks: number | null;
      type: string;
      commandWords: string[];
      confidence: number | null;
    }[];
  }[];
  total: number;
};

/** A single uploaded paper with its extracted questions grouped by topic. */
export async function getPaper(resourceId: string): Promise<PaperView | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: resource } = await supabase
    .from("resources")
    .select("id, title, status, school, year, paper_type, subject:subjects(name)")
    .eq("id", resourceId)
    .single();
  if (!resource) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rr = resource as any;
  const source =
    [rr.school, [rr.paper_type, rr.year].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(" · ") || null;

  const { data: qs } = await supabase
    .from("extracted_questions")
    .select(
      "id, question_number, stem, marks, type, command_words, confidence, detected_topic_name, topic:topics(id, name, sort_order)"
    )
    .eq("resource_id", resourceId)
    .limit(500);

  type QRow = PaperView["topics"][number]["questions"][number];
  type Group = { topicId: string | null; topicName: string; sort: number; questions: QRow[] };
  const groups = new Map<string, Group>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (qs ?? []) as any[]) {
    const key = q.topic?.id ?? `unknown:${q.detected_topic_name ?? "Unknown"}`;
    const g: Group =
      groups.get(key) ??
      {
        topicId: q.topic?.id ?? null,
        topicName: q.topic?.name ?? q.detected_topic_name ?? "Unclassified",
        sort: q.topic?.sort_order ?? 999,
        questions: [],
      };
    g.questions.push({
      id: q.id,
      number: q.question_number,
      stem: q.stem,
      marks: q.marks,
      type: q.type,
      commandWords: q.command_words ?? [],
      confidence: q.confidence,
    });
    groups.set(key, g);
  }

  const topics = [...groups.values()]
    .sort((a, b) => a.sort - b.sort)
    .map((g) => ({ topicId: g.topicId, topicName: g.topicName, questions: g.questions }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subjectName = (resource as any).subject?.name ?? null;
  return {
    id: resource.id,
    title: resource.title,
    status: resource.status,
    subject: subjectName,
    source,
    topics,
    total: (qs ?? []).length,
  };
}

// ── Question bank: a topic's questions (curated + extracted, with source) ─────
export type BankQuestion = {
  id: string;
  stem: string;
  marks: number | null;
  type: string;
  commandWords: string[];
  origin: "bank" | "extracted" | "generated";
  source: string | null; // for extracted: "School · Type Year · Q3"
  answer: string | null; // model answer / mark scheme (AI bank only)
  imageUrl: string | null; // generated diagram (extracted questions)
};

/**
 * Fetch extracted questions for a topic (by id + by detected name for unlinked
 * rows), tolerant of the 0010 provenance columns not existing yet — it retries
 * without the resources join so questions always show, just without a source.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchExtractedForTopic(supabase: any, topicId: string, topicName: string): Promise<any[]> {
  const full =
    "id, stem, marks, type, command_words, question_number, model_answer, mark_scheme, image_url, resource:resources(school, year, paper_type, title)";
  const withImg = "id, stem, marks, type, command_words, question_number, image_url";
  const basic = "id, stem, marks, type, command_words, question_number";
   
  const run = async (sel: string) => {
    const [byId, byName] = await Promise.all([
      supabase.from("extracted_questions").select(sel).eq("topic_id", topicId).limit(300),
      topicName
        ? supabase
            .from("extracted_questions")
            .select(sel)
            .is("topic_id", null)
            .ilike("detected_topic_name", topicName)
            .limit(300)
        : Promise.resolve({ data: [], error: null }),
    ]);
    return { rows: [...(byId.data ?? []), ...(byName.data ?? [])], error: byId.error || byName.error };
  };
  let r = await run(full);
  if (r.error) r = await run(withImg); // 0020 present, 0010/0019 not
  if (r.error) r = await run(basic); // nothing extra present
  return r.rows;
}

export async function getTopicQuestions(
  topicId: string
): Promise<{ topicName: string; subject: string; questions: BankQuestion[] }> {
  if (!isSupabaseConfigured) return { topicName: "", subject: "", questions: [] };
  const supabase = await createClient();

  // Independent reads in parallel (topic, its subtopics, and the AI bank).
  const [{ data: topic }, { data: subs }, { data: genRows }] = await Promise.all([
    supabase.from("topics").select("name, subject:subjects(name)").eq("id", topicId).single(),
    supabase.from("subtopics").select("id").eq("topic_id", topicId),
    supabase
      .from("generated_questions")
      .select("id, stem, marks, type, command_words, model_answer, mark_scheme")
      .eq("topic_id", topicId)
      .limit(300),
  ]);

  // Curated bank questions (via subtopics under this topic).
  const subIds = (subs ?? []).map((s) => s.id);
  let bankQ: BankQuestion[] = [];
  if (subIds.length) {
    const { data } = await supabase
      .from("questions")
      .select("id, stem, marks, type, command_words")
      .in("subtopic_id", subIds);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    bankQ = (data ?? []).map((q: any) => ({
      id: q.id,
      stem: q.stem,
      marks: q.marks,
      type: q.type,
      commandWords: q.command_words ?? [],
      origin: "bank" as const,
      source: null,
      answer: null,
      imageUrl: null,
    }));
  }

  // AI question bank for this topic (fetched above, in parallel).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const genQ: BankQuestion[] = (genRows ?? []).map((q: any) => {
    const scheme = Array.isArray(q.mark_scheme) ? q.mark_scheme : [];
    const schemeText = scheme.map((p: { point: string }) => `• ${p.point}`).join("\n");
    const answer = [q.model_answer, schemeText].filter(Boolean).join("\n\n") || null;
    return {
      id: q.id,
      stem: q.stem,
      marks: q.marks,
      type: q.type,
      commandWords: q.command_words ?? [],
      origin: "generated" as const,
      source: null,
      answer,
      imageUrl: null,
    };
  });

  // Extracted questions: matched by topic_id, plus (for older rows extracted
  // before the syllabus existed, so topic_id is null) by the detected topic
  // name. Provenance columns come from 0010; if that migration hasn't run,
  // fall back to a query without them so questions still show.
  const topicName = topic?.name ?? "";
  const exRows = await fetchExtractedForTopic(supabase, topicId, topicName);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const exQ: BankQuestion[] = (exRows ?? []).map((q: any) => {
    const r = q.resource ?? {};
    const src =
      [r.school || r.title, [r.paper_type, r.year].filter(Boolean).join(" "), q.question_number ? `Q${q.question_number}` : ""]
        .filter(Boolean)
        .join(" · ") || null;
    const points = Array.isArray(q.mark_scheme) ? q.mark_scheme : [];
    const schemeText = points.map((p: string) => `• ${p}`).join("\n");
    const answer = [q.model_answer, schemeText].filter(Boolean).join("\n\n") || null;
    return {
      id: q.id,
      stem: q.stem,
      marks: q.marks,
      type: q.type,
      commandWords: q.command_words ?? [],
      origin: "extracted" as const,
      source: src,
      answer,
      imageUrl: q.image_url ?? null,
    };
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subjectName = (topic as any)?.subject?.name ?? "";
  return {
    topicName,
    subject: subjectName,
    questions: [...genQ, ...bankQ, ...exQ],
  };
}

export type TopicStudio = {
  topicName: string;
  subject: string;
  outcomeCount: number;
  flashcardCount: number; // shared cards
  hasNotes: boolean;
  firstSubtopicId: string | null;
  cards: { front: string; back: string }[]; // shared deck, for preview
};

/** Study-content status for a topic (admin studio). */
export async function getTopicStudio(topicId: string): Promise<TopicStudio> {
  const empty = {
    topicName: "",
    subject: "",
    outcomeCount: 0,
    flashcardCount: 0,
    hasNotes: false,
    firstSubtopicId: null,
    cards: [],
  };
  if (!isSupabaseConfigured) return empty;
  const supabase = await createClient();

  const { data: topic } = await supabase
    .from("topics")
    .select("name, subject:subjects(name), subtopics(id, sort_order, learning_outcomes(id))")
    .eq("id", topicId)
    .single();
  if (!topic) return empty;
  // Order by sort_order so firstSubtopicId matches the deck the generator writes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subs = (((topic as any).subtopics ?? []) as any[]).sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  const subIds = subs.map((s) => s.id);
  const outcomeCount = subs.reduce((n, s) => n + (s.learning_outcomes?.length ?? 0), 0);

  let cards: { front: string; back: string }[] = [];
  if (subIds.length) {
    const { data } = await supabase
      .from("flashcards")
      .select("front, back")
      .in("subtopic_id", subIds)
      .is("created_by", null)
      .order("created_at", { ascending: true })
      .limit(200);
    cards = (data ?? []).map((c) => ({ front: c.front, back: c.back }));
  }
  const { data: notes } = await supabase
    .from("topic_notes")
    .select("topic_id")
    .eq("topic_id", topicId)
    .maybeSingle();

  return {
    topicName: topic.name,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    subject: (topic as any).subject?.name ?? "",
    outcomeCount,
    flashcardCount: cards.length,
    hasNotes: !!notes,
    firstSubtopicId: subIds[0] ?? null,
    cards,
  };
}

export type PrintableQuestion = {
  n: number;
  stem: string;
  marks: number | null;
  answer: string | null; // model answer / mark-scheme points (bank only)
  source: string | null;
};

/** A topic's questions formatted for a printable worksheet (with answers). */
export async function getPrintableQuestions(
  topicId: string
): Promise<{ topicName: string; subject: string; questions: PrintableQuestion[] }> {
  if (!isSupabaseConfigured) return { topicName: "", subject: "", questions: [] };
  const supabase = await createClient();

  const { data: topic } = await supabase
    .from("topics")
    .select("name, subject:subjects(name)")
    .eq("id", topicId)
    .single();
  const topicName = topic?.name ?? "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subject = (topic as any)?.subject?.name ?? "";

  const out: PrintableQuestion[] = [];

  // AI bank — has model answers + mark schemes.
  const { data: gen } = await supabase
    .from("generated_questions")
    .select("stem, marks, model_answer, mark_scheme")
    .eq("topic_id", topicId)
    .limit(500);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (gen ?? []) as any[]) {
    const scheme = Array.isArray(q.mark_scheme) ? q.mark_scheme : [];
    const schemeText = scheme.map((p: { point: string }) => `• ${p.point}`).join("\n");
    const answer = [q.model_answer, schemeText].filter(Boolean).join("\n\n") || null;
    out.push({ n: 0, stem: q.stem, marks: q.marks ?? null, answer, source: null });
  }

  // Extracted paper questions (no stored answer) — matched by id or name.
  // Tolerate the 0010 provenance columns not existing yet.
  const pFull =
    "stem, marks, question_number, model_answer, mark_scheme, resource:resources(school, year, paper_type, title)";
  const pBasic = "stem, marks, question_number";
   
  const pRun = async (sel: string) => {
    const [byId, byName] = await Promise.all([
      supabase.from("extracted_questions").select(sel).eq("topic_id", topicId).limit(500),
      topicName
        ? supabase.from("extracted_questions").select(sel).is("topic_id", null).ilike("detected_topic_name", topicName).limit(500)
        : Promise.resolve({ data: [], error: null }),
    ]);
    return { rows: [...(byId.data ?? []), ...(byName.data ?? [])], error: byId.error || byName.error };
  };
  let pr = await pRun(pFull);
  if (pr.error) pr = await pRun(pBasic);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of pr.rows as any[]) {
    const r = q.resource ?? {};
    const src =
      [r.school || r.title, [r.paper_type, r.year].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(" · ") || null;
    const points = Array.isArray(q.mark_scheme) ? q.mark_scheme : [];
    const schemeText = points.map((p: string) => `• ${p}`).join("\n");
    const answer = [q.model_answer, schemeText].filter(Boolean).join("\n\n") || null;
    out.push({ n: 0, stem: q.stem, marks: q.marks ?? null, answer, source: src });
  }

  out.forEach((q, i) => (q.n = i + 1));
  return { topicName, subject, questions: out };
}

export type AdminAnalytics = {
  totalStudents: number;
  activeThisWeek: number;
  attemptsMarked: number;
  avgMastery: number;
  aiSpendUsd: number;
  avgLatencyMs: number;
  masteryByTopic: { topic: string; subject: string; mastery: number; learners: number }[];
  hardestOutcomes: { statement: string; subtopic: string; mastery: number; frequency: number }[];
  spendByOp: { op: string; cost: number; calls: number }[];
  signupsByDay: { day: string; count: number }[];
  configured: boolean;
};

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const empty: AdminAnalytics = {
    totalStudents: 0,
    activeThisWeek: 0,
    attemptsMarked: 0,
    avgMastery: 0,
    aiSpendUsd: 0,
    avgLatencyMs: 0,
    masteryByTopic: [],
    hardestOutcomes: [],
    spendByOp: [],
    signupsByDay: [],
    configured: false,
  };
  if (!isSupabaseConfigured) return empty;
  const supabase = await createClient();

  // All six reads run in parallel — one round-trip instead of six.
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const [
    { count: totalStudents },
    { count: attemptsMarked },
    { data: activeRows },
    { data: masteryRows },
    { data: aiRows },
    { data: signupRows },
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    supabase.from("attempts").select("id", { count: "exact", head: true }),
    supabase.from("daily_activity").select("user_id, day").gte("day", weekAgo.toISOString().slice(0, 10)),
    supabase
      .from("mastery")
      .select(
        `mastery_score, student_id,
       outcome:learning_outcomes ( statement, frequency_score,
         subtopic:subtopics ( name, topic:topics ( name, subject:subjects ( name ) ) ) )`
      )
      .limit(5000),
    supabase.from("ai_events").select("operation, cost_usd, latency_ms").limit(5000),
    supabase.from("profiles").select("created_at").order("created_at", { ascending: false }).limit(2000),
  ]);
  const activeThisWeek = new Set((activeRows ?? []).map((r) => r.user_id)).size;

  const topicAgg = new Map<
    string,
    { subject: string; sum: number; n: number; learners: Set<string> }
  >();
  const outcomeAgg = new Map<
    string,
    { subtopic: string; freq: number; sum: number; n: number }
  >();
  let mSum = 0;
  let mN = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const r of (masteryRows ?? []) as any[]) {
    const score = Number(r.mastery_score) || 0;
    mSum += score;
    mN++;
    const topic = r.outcome?.subtopic?.topic?.name;
    const subject = r.outcome?.subtopic?.topic?.subject?.name ?? "";
    if (topic) {
      const t = topicAgg.get(topic) ?? {
        subject,
        sum: 0,
        n: 0,
        learners: new Set<string>(),
      };
      t.sum += score;
      t.n++;
      t.learners.add(r.student_id);
      topicAgg.set(topic, t);
    }
    const stmt = r.outcome?.statement;
    if (stmt) {
      const o = outcomeAgg.get(stmt) ?? {
        subtopic: r.outcome?.subtopic?.name ?? "",
        freq: r.outcome?.frequency_score ?? 3,
        sum: 0,
        n: 0,
      };
      o.sum += score;
      o.n++;
      outcomeAgg.set(stmt, o);
    }
  }

  const masteryByTopic = [...topicAgg.entries()]
    .map(([topic, v]) => ({
      topic,
      subject: v.subject,
      mastery: Math.round(v.sum / v.n),
      learners: v.learners.size,
    }))
    .sort((a, b) => a.mastery - b.mastery);

  const hardestOutcomes = [...outcomeAgg.entries()]
    .map(([statement, v]) => ({
      statement,
      subtopic: v.subtopic,
      mastery: Math.round(v.sum / v.n),
      frequency: v.freq,
    }))
    .sort((a, b) => a.mastery - b.mastery || b.frequency - a.frequency)
    .slice(0, 6);

  // AI events (fetched above, in parallel).
  const opAgg = new Map<string, { cost: number; calls: number }>();
  let spend = 0;
  let latSum = 0;
  let latN = 0;
  for (const e of aiRows ?? []) {
    spend += Number(e.cost_usd) || 0;
    if (e.latency_ms) {
      latSum += e.latency_ms;
      latN++;
    }
    const o = opAgg.get(e.operation) ?? { cost: 0, calls: 0 };
    o.cost += Number(e.cost_usd) || 0;
    o.calls++;
    opAgg.set(e.operation, o);
  }

  // Signups (fetched above, in parallel) over the last 14 days.
  const dayAgg = new Map<string, number>();
  for (const p of signupRows ?? []) {
    const day = String(p.created_at).slice(0, 10);
    dayAgg.set(day, (dayAgg.get(day) ?? 0) + 1);
  }
  const signupsByDay = [...dayAgg.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-14);

  return {
    totalStudents: totalStudents ?? 0,
    activeThisWeek,
    attemptsMarked: attemptsMarked ?? 0,
    avgMastery: mN ? Math.round(mSum / mN) : 0,
    aiSpendUsd: spend,
    avgLatencyMs: latN ? Math.round(latSum / latN) : 0,
    masteryByTopic,
    hardestOutcomes,
    spendByOp: [...opAgg.entries()]
      .map(([op, v]) => ({ op, cost: v.cost, calls: v.calls }))
      .sort((a, b) => b.cost - a.cost),
    signupsByDay,
    configured: true,
  };
}

export type TopicProgress = {
  id: string;
  name: string;
  outcomeCount: number;
  practised: number;
  mastery: number; // 0..100, averaged over the topic's outcomes (0 if none)
};

export type SubjectProgress = {
  id: string;
  name: string;
  topics: TopicProgress[];
  mastery: number;
};

/** The full syllabus tree with the current student's progress overlaid.
    Works even before any practice — unpractised outcomes count as 0%. */
export async function getCurriculumProgress(): Promise<SubjectProgress[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: outcomeRows } = await supabase
    .from("learning_outcomes")
    .select(
      `id, subtopic:subtopics ( topic:topics ( id, name, sort_order, subject:subjects ( id, name, sort_order ) ) )`
    );

  const masteryById = new Map<string, number>();
  if (user) {
    const { data: mRows } = await supabase
      .from("mastery")
      .select("learning_outcome_id, mastery_score")
      .eq("student_id", user.id);
    for (const m of mRows ?? [])
      masteryById.set(m.learning_outcome_id, Number(m.mastery_score) || 0);
  }

  type Acc = {
    id: string;
    name: string;
    sort: number;
    subjectId: string;
    subjectName: string;
    subjectSort: number;
    count: number;
    sum: number;
    practised: number;
  };
  const topics = new Map<string, Acc>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const r of (outcomeRows ?? []) as any[]) {
    const t = r.subtopic?.topic;
    const s = t?.subject;
    if (!t || !s) continue;
    const acc =
      topics.get(t.id) ??
      ({
        id: t.id,
        name: t.name,
        sort: t.sort_order ?? 0,
        subjectId: s.id,
        subjectName: s.name,
        subjectSort: s.sort_order ?? 0,
        count: 0,
        sum: 0,
        practised: 0,
      } as Acc);
    const score = masteryById.get(r.id) ?? 0;
    acc.count += 1;
    acc.sum += score;
    if (masteryById.has(r.id)) acc.practised += 1;
    topics.set(t.id, acc);
  }

  const bySubject = new Map<string, SubjectProgress & { sort: number }>();
  for (const t of topics.values()) {
    const subj =
      bySubject.get(t.subjectId) ??
      ({
        id: t.subjectId,
        name: t.subjectName,
        sort: t.subjectSort,
        topics: [],
        mastery: 0,
      } as SubjectProgress & { sort: number });
    subj.topics.push({
      id: t.id,
      name: t.name,
      outcomeCount: t.count,
      practised: t.practised,
      mastery: t.count ? Math.round(t.sum / t.count) : 0,
    });
    bySubject.set(t.subjectId, subj);
  }

  const result = [...bySubject.values()].sort((a, b) => a.sort - b.sort);
  for (const s of result) {
    s.topics.sort((a, b) => a.name.localeCompare(b.name));
    s.mastery = s.topics.length
      ? Math.round(s.topics.reduce((x, t) => x + t.mastery, 0) / s.topics.length)
      : 0;
  }
  return result;
}

export type PracticeQuestion = {
  id: string;
  stem: string;
  type: "mcq" | "structured" | "open_ended" | "data_based" | "diagram" | "practical";
  marks: number;
  commandWords: string[];
  subtopic: string;
  options: { label: string; text: string; isCorrect: boolean; rationale: string | null }[];
};

/** A set of practice questions (optionally scoped to a subtopic). */
export async function getPracticeQuestions(
  subtopicId?: string
): Promise<PracticeQuestion[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  let query = supabase
    .from("questions")
    .select(
      `id, stem, type, marks, command_words,
       subtopic:subtopics ( name ),
       question_options ( label, text, is_correct, distractor_rationale )`
    )
    .limit(10);
  if (subtopicId) query = query.eq("subtopic_id", subtopicId);
  const { data } = await query;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((q: any) => ({
    id: q.id,
    stem: q.stem,
    type: q.type,
    marks: q.marks,
    commandWords: q.command_words ?? [],
    subtopic: q.subtopic?.name ?? "",
    options: (q.question_options ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((o: any) => ({
        label: o.label,
        text: o.text,
        isCorrect: o.is_correct,
        rationale: o.distractor_rationale,
      }))
      .sort((a: { label: string }, b: { label: string }) =>
        a.label.localeCompare(b.label)
      ),
  }));
}

/** Randomised question set drawn from the given topics (for a custom paper). */
export async function getQuestionsForTopics(
  topicIds: string[],
  limit = 10
): Promise<PracticeQuestion[]> {
  if (!isSupabaseConfigured || topicIds.length === 0) return [];
  const supabase = await createClient();
  const { data: subs } = await supabase
    .from("subtopics")
    .select("id")
    .in("topic_id", topicIds);
  const subIds = (subs ?? []).map((s) => s.id);
  if (subIds.length === 0) return [];

  const { data } = await supabase
    .from("questions")
    .select(
      `id, stem, type, marks, command_words,
       subtopic:subtopics ( name ),
       question_options ( label, text, is_correct, distractor_rationale )`
    )
    .in("subtopic_id", subIds)
    .limit(100);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapped: PracticeQuestion[] = (data ?? []).map((q: any) => ({
    id: q.id,
    stem: q.stem,
    type: q.type,
    marks: q.marks,
    commandWords: q.command_words ?? [],
    subtopic: q.subtopic?.name ?? "",
    options: (q.question_options ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((o: any) => ({
        label: o.label,
        text: o.text,
        isCorrect: o.is_correct,
        rationale: o.distractor_rationale,
      }))
      .sort((a: { label: string }, b: { label: string }) =>
        a.label.localeCompare(b.label)
      ),
  }));

  // Shuffle then take `limit`.
  for (let i = mapped.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mapped[i], mapped[j]] = [mapped[j], mapped[i]];
  }
  return mapped.slice(0, limit);
}

/**
 * Backup questions for the given topics, drawn from real uploaded papers first
 * (with provenance) and the curated bank second. Used when live AI generation
 * is unavailable (Gemini overloaded / rate-limited) so practice never dead-ends.
 * Returns the same shape the /api/paper/generate route emits.
 */
export async function getBackupExamQuestions(
  topicIds: string[],
  n: number
): Promise<
  {
    id: string;
    stem: string;
    marks: number;
    type: string;
    commandWords: string[];
    topic: string;
    topicId: string | null;
    source: string | null;
  }[]
> {
  if (!isSupabaseConfigured || topicIds.length === 0) return [];
  const supabase = await createClient();

  const { data: topics } = await supabase
    .from("topics")
    .select("id, name")
    .in("id", topicIds);
  const nameById = new Map((topics ?? []).map((t) => [t.id, t.name as string]));

  const { data: subs } = await supabase
    .from("subtopics")
    .select("id, topic_id")
    .in("topic_id", topicIds);
  const topicBySub = new Map((subs ?? []).map((s) => [s.id, s.topic_id as string]));
  const subIds = (subs ?? []).map((s) => s.id);

  type Backup = {
    id: string;
    stem: string;
    marks: number;
    type: string;
    commandWords: string[];
    topic: string;
    topicId: string | null;
    source: string | null;
  };
  const out: Backup[] = [];

  // 1) Real questions from uploaded papers (richest, with attribution).
  const { data: exRows } = await supabase
    .from("extracted_questions")
    .select(
      "id, stem, marks, type, command_words, topic_id, question_number, resource:resources(school, year, paper_type, title)"
    )
    .in("topic_id", topicIds)
    .limit(300);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (exRows ?? []) as any[]) {
    const r = q.resource ?? {};
    const src =
      [
        r.school || r.title,
        [r.paper_type, r.year].filter(Boolean).join(" "),
        q.question_number ? `Q${q.question_number}` : "",
      ]
        .filter(Boolean)
        .join(" · ") || null;
    out.push({
      id: q.id,
      stem: q.stem,
      marks: q.marks ?? 2,
      type: q.type ?? "structured",
      commandWords: q.command_words ?? [],
      topic: nameById.get(q.topic_id) ?? "",
      topicId: q.topic_id ?? null,
      source: src,
    });
  }

  // 2) Curated bank questions, to top up.
  if (subIds.length) {
     
    const { data: bankRows } = await supabase
      .from("questions")
      .select("id, stem, marks, type, command_words, subtopic_id")
      .in("subtopic_id", subIds)
      .limit(300);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const q of (bankRows ?? []) as any[]) {
      const topicId = topicBySub.get(q.subtopic_id) ?? null;
      out.push({
        id: q.id,
        stem: q.stem,
        marks: q.marks ?? 2,
        type: q.type ?? "structured",
        commandWords: q.command_words ?? [],
        topic: topicId ? nameById.get(topicId) ?? "" : "",
        topicId,
        source: null,
      });
    }
  }

  // Shuffle so a repeat visit isn't identical, then take n.
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, n);
}

// ── Shared question bank ─────────────────────────────────────────────────────

export type McqOption = {
  label: string;
  text: string;
  correct: boolean;
  rationale: string | null;
};
export type ServedQuestion = {
  id: string;
  bankId: string | null; // generated_questions id (has a stored scheme) or null
  stem: string;
  marks: number;
  type: string;
  commandWords: string[];
  topic: string;
  topicId: string | null;
  source: string | null;
  imageUrl: string | null;
  options: McqOption[] | null; // MCQ only
  hasHint: boolean; // open-ended: whether a hint exists (fetched on demand)
};

/**
 * Serve practice questions from the shared bank for these topics: stored
 * AI-generated questions first (they carry mark schemes), then adapted
 * questions from uploaded papers. Excludes ones this student has already
 * attempted, and shuffles. Returns up to `n`.
 */
export async function serveBankQuestions(
  topicIds: string[],
  n: number
): Promise<ServedQuestion[]> {
  if (!isSupabaseConfigured || topicIds.length === 0) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Which bank questions has this student already attempted?
  const seen = new Set<string>();
  if (user) {
    const { data: log } = await supabase
      .from("practice_log")
      .select("question_id")
      .eq("student_id", user.id)
      .not("question_id", "is", null)
      .limit(1000);
    for (const r of log ?? []) if (r.question_id) seen.add(r.question_id as string);
  }

  const topicName = new Map<string, string>();
  const { data: topics } = await supabase.from("topics").select("id, name").in("id", topicIds);
  for (const t of topics ?? []) topicName.set(t.id, t.name as string);

  // Share the bank across identically-named topics in sibling subjects — e.g.
  // "Respiration in Humans" exists as its own row under both Biology and
  // Combined Science, and a question written for one is equally valid for the
  // other. Expanding the id set here means a student never triggers fresh AI
  // generation while a vetted question for that exact topic already exists under
  // another subject. Exact-name match only, so no unrelated topics merge.
  const requestedNames = [...new Set((topics ?? []).map((t) => t.name as string))];
  let servingIds = topicIds;
  if (requestedNames.length > 0) {
    const { data: siblings } = await supabase
      .from("topics")
      .select("id, name")
      .in("name", requestedNames);
    const expanded = new Set(topicIds);
    for (const t of siblings ?? []) {
      expanded.add(t.id);
      topicName.set(t.id, t.name as string);
    }
    servingIds = [...expanded];
  }

  const out: ServedQuestion[] = [];

  // Stored MCQs often put the right answer first, so reorder and relabel.
  const shuffleOptions = (options: McqOption[]): McqOption[] => {
    const copy = [...options];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.map((o, i) => ({ ...o, label: "ABCDEF"[i] ?? o.label }));
  };

  // 1) AI-generated bank rows (with schemes), least-served first.
  // Tolerate the 0031 columns (options, hint) not existing yet.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let genResp: any = await supabase
    .from("generated_questions")
    .select("id, topic_id, stem, marks, type, command_words, options, hint")
    .in("topic_id", servingIds)
    .order("times_served", { ascending: true })
    .limit(300);
  if (genResp.error)
    genResp = await supabase
      .from("generated_questions")
      .select("id, topic_id, stem, marks, type, command_words")
      .in("topic_id", servingIds)
      .order("times_served", { ascending: true })
      .limit(300);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (genResp.data ?? []) as any[]) {
    if (seen.has(q.id)) continue;
    out.push({
      id: q.id,
      bankId: q.id,
      stem: q.stem,
      marks: q.marks ?? 2,
      type: q.type ?? "structured",
      commandWords: q.command_words ?? [],
      topic: topicName.get(q.topic_id) ?? "",
      topicId: q.topic_id ?? null,
      source: null,
      imageUrl: null,
      options: Array.isArray(q.options) ? shuffleOptions(q.options) : null,
      hasHint: !!q.hint,
    });
  }

  // 2) Adapted questions from uploaded papers (no stored scheme → AI marks).
  // Tolerate the 0010/0020 columns not existing yet.
  const exFull =
    "id, topic_id, stem, marks, type, command_words, question_number, image_url, resource:resources(school, year, paper_type, title)";
  const exImg = "id, topic_id, stem, marks, type, command_words, question_number, image_url";
  const exBasic = "id, topic_id, stem, marks, type, command_words, question_number";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let exResp: any = await supabase.from("extracted_questions").select(exFull).in("topic_id", servingIds).limit(300);
  if (exResp.error) exResp = await supabase.from("extracted_questions").select(exImg).in("topic_id", servingIds).limit(300);
  if (exResp.error) exResp = await supabase.from("extracted_questions").select(exBasic).in("topic_id", servingIds).limit(300);
  const exRows = exResp.data;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const q of (exRows ?? []) as any[]) {
    const r = q.resource ?? {};
    const src =
      [r.school || r.title, [r.paper_type, r.year].filter(Boolean).join(" "), q.question_number ? `Q${q.question_number}` : ""]
        .filter(Boolean)
        .join(" · ") || null;
    out.push({
      id: q.id,
      bankId: null,
      stem: q.stem,
      marks: q.marks ?? 2,
      type: q.type ?? "structured",
      commandWords: q.command_words ?? [],
      topic: topicName.get(q.topic_id) ?? "",
      topicId: q.topic_id ?? null,
      source: src,
      imageUrl: q.image_url ?? null,
      options: null,
      hasHint: false,
    });
  }

  // Shuffle and take n.
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, n);
}

/** Look up a bank question's stored scheme for marking. */
export async function getBankScheme(
  id: string
): Promise<{ scheme: { point: string; keywords: string[] }[]; modelAnswer: string; marks: number; stem: string } | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("generated_questions")
    .select("stem, marks, mark_scheme, model_answer")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scheme = (Array.isArray(data.mark_scheme) ? data.mark_scheme : []) as any[];
  return {
    stem: data.stem,
    marks: data.marks ?? 2,
    modelAnswer: data.model_answer ?? "",
    scheme: scheme.map((p) => ({
      point: String(p.point ?? ""),
      keywords: Array.isArray(p.keywords) ? p.keywords.map(String) : [],
    })),
  };
}

export type NewBankRow = {
  topicId: string | null;
  subjectId: string | null;
  stem: string;
  marks: number;
  type: string;
  commandWords: string[];
  markScheme: { point: string; keywords: string[] }[];
  modelAnswer: string;
  createdBy: string | null;
};

/**
 * Write new AI-generated questions into the shared bank using the service-role
 * client (bypasses RLS) so a student's top-up request can persist rows without
 * granting students write access. Returns the inserted rows' ids.
 */
export async function insertBankQuestions(
  rows: NewBankRow[]
): Promise<{ id: string; stem: string; marks: number; type: string; commandWords: string[]; topicId: string | null }[]> {
  if (rows.length === 0 || !isServiceConfigured) return [];
  const svc = createServiceClient();
  const payload = rows.map((r) => ({
    topic_id: r.topicId,
    subject_id: r.subjectId,
    stem: r.stem,
    marks: r.marks,
    type: r.type,
    command_words: r.commandWords,
    mark_scheme: r.markScheme,
    model_answer: r.modelAnswer,
    source: "ai",
    created_by: r.createdBy,
  }));
  const { data, error } = await svc
    .from("generated_questions")
    .insert(payload)
    .select("id, stem, marks, type, command_words, topic_id");
  if (error) {
    console.error("[bank] insert failed:", error.message);
    return [];
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
    id: r.id,
    stem: r.stem,
    marks: r.marks,
    type: r.type,
    commandWords: r.command_words ?? [],
    topicId: r.topic_id ?? null,
  }));
}

/** Best-effort: bump how many times bank questions have been served. */
export async function bumpTimesServed(ids: string[]): Promise<void> {
  if (ids.length === 0 || !isServiceConfigured) return;
  const svc = createServiceClient();
  await svc.rpc("increment_times_served", { p_ids: ids }).then(
    () => {},
    () => {} // RPC optional; ignore if not present
  );
}

/** How many bank questions exist per topic (for the admin bank builder). */
export async function getBankCounts(topicIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!isSupabaseConfigured || topicIds.length === 0) return counts;
  const supabase = await createClient();
  const { data } = await supabase
    .from("generated_questions")
    .select("topic_id")
    .in("topic_id", topicIds)
    .limit(5000);
  for (const r of data ?? []) {
    const k = r.topic_id as string;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

/**
 * For each topic, gather the syllabus learning outcomes (scope) and a few real
 * question stems from uploaded papers (style) that ground fresh generation.
 */
export async function getTopicGenerationContext(
  topicIds: string[]
): Promise<{ id: string; name: string; outcomes: string[]; examples: string[] }[]> {
  if (!isSupabaseConfigured || topicIds.length === 0) return [];
  const supabase = await createClient();

  const { data: topics } = await supabase
    .from("topics")
    .select("id, name")
    .in("id", topicIds);

  const out: { id: string; name: string; outcomes: string[]; examples: string[] }[] = [];
  for (const t of topics ?? []) {
    // Outcomes via subtopics under the topic.
    const { data: subs } = await supabase
      .from("subtopics")
      .select("id, learning_outcomes(statement)")
      .eq("topic_id", t.id);
     
    const outcomes: string[] = (subs ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .flatMap((s: any) => (s.learning_outcomes ?? []).map((o: any) => o.statement))
      .filter(Boolean)
      .slice(0, 12);

    // Example stems from uploaded papers for this topic (style inspiration).
    const { data: exRows } = await supabase
      .from("extracted_questions")
      .select("stem")
      .eq("topic_id", t.id)
      .limit(30);
    const allStems = (exRows ?? []).map((r) => r.stem as string).filter(Boolean);
    // Shuffle and take a handful so each generation draws different exemplars.
    for (let i = allStems.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allStems[i], allStems[j]] = [allStems[j], allStems[i]];
    }
    const examples = allStems.slice(0, 4).map((s) => s.slice(0, 400));

    out.push({ id: t.id, name: t.name, outcomes, examples });
  }
  return out;
}

/** Current authenticated user's profile (or null). */
export async function getProfile(): Promise<Profile | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  // `study_subjects` arrives with migration 0023; fall back gracefully if the
  // column isn't there yet so the app keeps working before it's run.
  const full =
    "id, full_name, email, role, level, study_subjects, xp, current_streak, longest_streak, daily_goal_xp, last_active_date";
  const basic =
    "id, full_name, email, role, level, xp, current_streak, longest_streak, daily_goal_xp, last_active_date";
  let res = await supabase.from("profiles").select(full).eq("id", user.id).single();
  if (res.error) res = await supabase.from("profiles").select(basic).eq("id", user.id).single();
  if (!res.data) return null;
  const row = res.data as Profile;
  return { ...row, study_subjects: row.study_subjects ?? null };
}

/**
 * The subjects a student has chosen to study, resolved to subject rows. Returns
 * `needsOnboarding` when a student hasn't picked yet (so the UI can prompt).
 * Tutors/admins always see everything. Resilient to the 0023 column missing.
 */
export async function getStudentSubjectScope(): Promise<{
  needsOnboarding: boolean;
  tokens: string[];
  subjectIds: Set<string>;
  subjectNames: Set<string>;
  allowAll: boolean;
}> {
  const empty = {
    needsOnboarding: false,
    tokens: [] as string[],
    subjectIds: new Set<string>(),
    subjectNames: new Set<string>(),
    allowAll: true,
  };
  if (!isSupabaseConfigured) return empty;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty;

  const profile = await getProfile();
  if (!profile || profile.role !== "student") return empty; // staff see all

  // Probe the column directly so we can tell "not chosen yet" (→ onboard) apart
  // from "migration 0023 not run yet" (→ show everything, don't block anyone).
  const probe = await supabase
    .from("profiles")
    .select("study_subjects")
    .eq("id", user.id)
    .single();
  if (probe.error) return empty; // column missing → behave as before (allow all)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tokens: string[] = ((probe.data as any)?.study_subjects ?? []) as string[];
  if (tokens.length === 0) {
    return { ...empty, needsOnboarding: true, allowAll: false };
  }

  const { data: subjects } = await supabase
    .from("subjects")
    .select("id, name, track");
  const subjectIds = new Set<string>();
  const subjectNames = new Set<string>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const s of (subjects ?? []) as any[]) {
    const name = String(s.name ?? "");
    const track = String(s.track ?? "");
    const isCombined = /combined/i.test(name) || /combined/i.test(track);
    const match =
      (tokens.includes("combined") && isCombined) ||
      (tokens.includes("biology") && /biolog/i.test(name) && !isCombined) ||
      (tokens.includes("chemistry") && /chem/i.test(name) && !isCombined);
    if (match) {
      subjectIds.add(s.id);
      subjectNames.add(name);
    }
  }
  return { needsOnboarding: false, tokens, subjectIds, subjectNames, allowAll: false };
}

/** Curriculum tree scoped to the signed-in student's chosen subjects. */
export async function getStudentCurriculum(): Promise<{
  needsOnboarding: boolean;
  subjects: CurriculumSubject[];
}> {
  const scope = await getStudentSubjectScope();
  const all = await getFullCurriculum();
  if (scope.allowAll) return { needsOnboarding: false, subjects: all };
  if (scope.needsOnboarding) return { needsOnboarding: true, subjects: [] };
  return {
    needsOnboarding: false,
    subjects: all.filter((s) => scope.subjectIds.has(s.id)),
  };
}

function buildBuckets(outcomes: OutcomeMastery[]): StudyBucket[] {
  const fix = outcomes
    .filter((o) => o.mastery < 55 && o.frequency >= 4)
    .sort((a, b) => a.mastery - b.mastery || b.frequency - a.frequency);
  const high = outcomes
    .filter((o) => o.mastery < 55 && o.frequency < 4)
    .sort((a, b) => a.mastery - b.mastery);
  const low = outcomes
    .filter((o) => o.mastery >= 55 && o.mastery < 78)
    .sort((a, b) => b.mastery - a.mastery);
  return [
    {
      key: "fix_first",
      title: "Fix This First",
      blurb: "Low mastery · high exam frequency",
      items: fix.slice(0, 5),
    },
    {
      key: "high_priority",
      title: "High Priority",
      blurb: "Weak areas worth shoring up",
      items: high.slice(0, 5),
    },
    {
      key: "low_hanging",
      title: "Low-Hanging Fruit",
      blurb: "One good session from mastery",
      items: low.slice(0, 5),
    },
  ];
}

export async function getStudentDashboard(): Promise<StudentDashboard> {
  const empty: StudentDashboard = {
    profile: null,
    overallMastery: 0,
    predictedGrade: "—",
    readiness: 0,
    outcomes: [],
    buckets: buildBuckets([]),
    activity: [],
    hasData: false,
  };
  if (!isSupabaseConfigured) return empty;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty;

  const profile = await getProfile();

  const { data: masteryRows } = await supabase
    .from("mastery")
    .select(
      `mastery_score, confidence, attempts_count,
       outcome:learning_outcomes(
         id, statement, code, frequency_score,
         subtopic:subtopics( name, topic:topics( id, name, subject:subjects( name ) ) )
       )`
    )
    .eq("student_id", user.id);

  const outcomes: OutcomeMastery[] = (masteryRows ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((r: any) => {
      const o = r.outcome;
      if (!o) return null;
      return {
        outcomeId: o.id,
        statement: o.statement,
        code: o.code,
        frequency: o.frequency_score ?? 3,
        mastery: Number(r.mastery_score) || 0,
        confidence: Number(r.confidence) || 0,
        attempts: r.attempts_count ?? 0,
        subtopic: o.subtopic?.name ?? "",
        topic: o.subtopic?.topic?.name ?? "",
        topicId: o.subtopic?.topic?.id ?? null,
        subject: o.subtopic?.topic?.subject?.name ?? "",
      } as OutcomeMastery;
    })
    .filter(Boolean) as OutcomeMastery[];

  const { data: activityRows } = await supabase
    .from("daily_activity")
    .select("day, xp, minutes")
    .eq("user_id", user.id)
    .order("day", { ascending: true })
    .limit(30);

  const overallMastery = outcomes.length
    ? Math.round(outcomes.reduce((s, o) => s + o.mastery, 0) / outcomes.length)
    : 0;

  // Readiness weights each outcome by exam frequency.
  const wSum = outcomes.reduce((s, o) => s + o.frequency, 0);
  const readiness = wSum
    ? Math.round(
        outcomes.reduce((s, o) => s + o.mastery * o.frequency, 0) / wSum
      )
    : 0;

  return {
    profile,
    overallMastery,
    predictedGrade: outcomes.length ? toGrade(readiness) : "—",
    readiness,
    outcomes,
    buckets: buildBuckets(outcomes),
    activity: (activityRows as DailyActivity[]) ?? [],
    hasData: outcomes.length > 0,
  };
}
