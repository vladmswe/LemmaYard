// Prerequisite links on lesson pages and roadmap cards point only at
// published lessons (QA-29): a draft prerequisite is left out.
import { describe, expect, it } from "vitest";

import { LESSONS, getLesson, linkedPrerequisites, publishedLessons } from "@/content/learn";
import type { LessonMeta } from "@/lib/guide/content/types";

describe("linkedPrerequisites", () => {
  it("keeps published prerequisites in meta order and drops drafts and unknown slugs", () => {
    const lessons: Record<string, Partial<LessonMeta>> = {
      a: { slug: "a", status: "published" },
      b: { slug: "b", status: "draft" },
      c: { slug: "c", status: "published" },
    };
    const meta = { prerequisites: ["c", "b", "missing", "a"] } as unknown as LessonMeta;
    const got = linkedPrerequisites(meta, (s) => lessons[s] as LessonMeta | undefined);
    expect(got.map((l) => l.slug)).toEqual(["c", "a"]);
  });

  it("no lesson in the registry links to a draft lesson", () => {
    const published = new Set(publishedLessons().map((l) => l.slug));
    for (const lesson of LESSONS) {
      for (const p of linkedPrerequisites(lesson)) expect(published.has(p.slug), `${lesson.slug} -> ${p.slug}`).toBe(true);
    }
  });

  it("every published lesson's prerequisites are themselves published", () => {
    for (const lesson of publishedLessons()) {
      const drafts = lesson.prerequisites.filter((s) => getLesson(s)?.status !== "published");
      expect(drafts, lesson.slug).toEqual([]);
    }
  });

  it("stacks links to linked lists now that it is published", () => {
    expect(linkedPrerequisites(getLesson("stacks")!).map((l) => l.slug)).toEqual(["dynamic-arrays", "linked-lists"]);
  });
});
