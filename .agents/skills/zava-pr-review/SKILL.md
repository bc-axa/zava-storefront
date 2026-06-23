---
name: zava-pr-review
description: Use this skill to review a Zava pull request or diff against the team's three fixed guidelines: security, architecture, and documentation. Triggers on: "review this PR", "is this ready to merge?", "LGTM check", "anything blocking?", "audit this diff", "check security/architecture/docs on this branch". Always produces a structured verdict — MERGE or REQUEST CHANGES — followed by rationale and findings ordered by criticality per dimension. Does not apply spec or feature-level review (use the `review` skill for that). Does not write code or post GitHub comments.
---

# zava-pr-review

Three-lens Zava PR review: security, architecture, and documentation.
Always emits a structured `MERGE` or `REQUEST CHANGES` verdict.

The three reviewer lenses run as **parallel sub-agents** (A1 PANEL) so
they cannot contaminate each other's context. This skill synthesises
their findings into a single verdict block.

## Assets (load lazily at the step indicated)

- `assets/security-reviewer.md` — loaded into the security thread at step 3
- `assets/architecture-reviewer.md` — loaded into the architecture thread at step 3
- `assets/docs-reviewer.md` — loaded into the docs thread at step 3
- `assets/verdict-template.md` — loaded by this thread at step 4

## Process

### Step 1 — Obtain the diff (S7 DETERMINISTIC TOOL BRIDGE)

The diff is a fact-that-must-be-true. Do NOT guess or recall it.

If the user provided a branch or PR number, run:
```
git diff <base>...HEAD
```
or fetch the PR diff via the GitHub CLI:
```
gh pr diff <number>
```

If the user pasted a raw diff directly, use it as-is.

Capture also: PR title, PR description, and the list of changed files.
If the diff is empty, tell the user and stop.

### Step 2 — Persist the plan (B4 PLAN MEMENTO)

Record the following before spawning any sub-agent:
- The full diff text (or a summary of changed files if the diff is very large)
- PR title and description (if available)
- The three guideline file paths: `guidelines/security.md`, `guidelines/architecture.md`, `guidelines/documentation.md`

This plan is what each sub-agent receives. Do not rely on in-context
recall after the fan-out.

### Step 3 — Fan-out to three parallel reviewer threads (B1 FAN-OUT)

Spawn the three reviewer sub-agents simultaneously. Each receives:
- The full diff (from step 1)
- Its reviewer asset (below)
- Its corresponding guideline file

**Security sub-agent prompt:**
```
Load and read `guidelines/security.md` in full.
Then load `assets/security-reviewer.md` and follow its instructions precisely.
Here is the diff to review:

<diff>
```

**Architecture sub-agent prompt:**
```
Load and read `guidelines/architecture.md` in full.
Then load `assets/architecture-reviewer.md` and follow its instructions precisely.
Here is the diff to review:

<diff>
```

**Documentation sub-agent prompt:**
```
Load and read `guidelines/documentation.md` in full.
Then load `assets/docs-reviewer.md` and follow its instructions precisely.
Here is the diff to review:

<diff>
```

Wait for all three to return before proceeding.

Large diffs (>400 lines): instruct each reviewer to focus on its
domain-relevant files only. Security: auth, validation, crypto, logging.
Architecture: imports, layer boundaries, service interfaces.
Documentation: exported symbols, CHANGELOG, README, docs pages.

### Step 4 — Synthesise verdict (S4 VALIDATION GATE + B8 ATTENTION ANCHOR)

Load `assets/verdict-template.md` now.

Before emitting anything, gate:
- Are all three findings lists present? If a sub-agent returned nothing or
  an error, re-run it once. If it fails again, note it in the verdict and
  continue with the two available dimensions.
- Does each findings list start with `SECURITY_FINDINGS:`,
  `ARCHITECTURE_FINDINGS:`, or `DOCS_FINDINGS:`? If not, it is malformed —
  treat all items as MEDIUM and note the parse issue.

Determine the verdict:
- `REQUEST CHANGES` if **any** finding is BLOCKER or HIGH across all
  three dimensions.
- `MERGE` if all findings are MEDIUM, LOW, or PASS.

Emit the output using `assets/verdict-template.md` as the template:
1. `## Verdict: MERGE | REQUEST CHANGES`
2. One-paragraph rationale (cite the most critical finding, or the
   clearest reason for approval).
3. `### Security` — all security findings, ordered BLOCKER → HIGH → MEDIUM → LOW → PASS.
4. `### Architecture` — same order.
5. `### Documentation` — same order.

Do not add sections. Do not omit a dimension even if it has no findings
(write "No findings." in that case).
