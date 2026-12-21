import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { tidyDraft } from "@/lib/tidy";
import { SAMPLE_DRAFT } from "@/lib/sampleDraft";
test("probe", () => {
  writeFileSync(
    "/private/tmp/claude-502/-Users-aisandbox-Documents-heinzel-worktrees-heinzel--HZ-0003-make-the-english-version-from-demo-notice/1e7cad49-6b0e-45f2-be95-6f18db3736af/scratchpad/out.json",
    JSON.stringify(tidyDraft(SAMPLE_DRAFT.body, SAMPLE_DRAFT.title), null, 1),
  );
});
