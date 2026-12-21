import { it } from "vitest";
import { tidyDraft } from "../lib/tidy";
import { SAMPLE_DRAFT } from "../lib/sampleDraft";
it("x", () => {
  const r = tidyDraft(SAMPLE_DRAFT.body, SAMPLE_DRAFT.title);
  console.log(JSON.stringify({ facts: r.facts, english: r.english }, null, 1));
});
