import { redirect } from "next/navigation";

// Syllabus upload now lives inside the Curriculum page (it builds the
// curriculum). Keep this path working for old links/bookmarks.
export default function AdminSyllabusRedirect() {
  redirect("/admin/curriculum");
}
