import { getFullCurriculum, getSyllabuses } from "@/lib/data";
import { CurriculumEditor } from "@/components/curriculum/CurriculumEditor";
import { SyllabusManager } from "@/components/admin/SyllabusManager";

export const metadata = { title: "Curriculum · Atlas Admin" };
export const dynamic = "force-dynamic";

export default async function AdminCurriculumPage() {
  const [subjects, syllabuses] = await Promise.all([
    getFullCurriculum(),
    getSyllabuses(),
  ]);
  return (
    <div className="mx-auto max-w-4xl px-5 sm:px-8 py-8 pb-24 md:pb-8">
      <header className="mb-8">
        <p className="text-sm text-ink-3">Platform</p>
        <h1 className="text-3xl font-semibold text-ink mt-1">Curriculum</h1>
        <p className="text-ink-2 mt-1">
          The G3 syllabus spine powering the app. Upload an official syllabus PDF
          to build it automatically, then rename or delete topics and outcomes
          below.
        </p>
      </header>

      {/* Build the curriculum from a syllabus PDF (was the separate Syllabus page) */}
      <section className="mb-10">
        <h2 className="text-lg font-semibold text-ink mb-3">
          Build from a syllabus
        </h2>
        <SyllabusManager syllabuses={syllabuses} />
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink mb-3">
          Edit the curriculum
        </h2>
        <CurriculumEditor subjects={subjects} />
      </section>
    </div>
  );
}
