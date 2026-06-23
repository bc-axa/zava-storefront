---
name: sdlc-driver
description: >
  Use this skill when you want to drive a complete build-and-review cycle on a Zava PR
  to a clean state. Triggers on: "run the SDLC loop", "drive the PR to green", "iterate
  until the review is clean", "build and review until done", "CI review loop on this PR",
  "keep building until the review passes", "loop until green". Runs npm run lint and
  npm test --coverage first; invokes zava-pr-review when checks pass; hands any BLOCKING
  findings back to zava-builder; repeats up to 5 passes until no BLOCKING findings remain.
  Displays a loop-reason summary before each pass and a final report at the end. Leaves
  scope-crossing items for a human. Does NOT push to remote or make deployment decisions.
---

# sdlc-driver

Orchestrate a bounded build-and-review loop on a Zava PR until it reaches a clean state:
all deterministic checks green **and** `zava-pr-review` returns `MERGE` with zero BLOCKING
findings. Delegates entirely to `zava-builder` (BUILD phase) and `zava-pr-review` (REVIEW
phase) — does not reimplement their logic.

Architecture: **A8 ALIGNMENT LOOP** wrapping **A2 PIPELINE** (checks → review).
Cap: **MAX_PASSES = 5**.

## Dependencies (probe before running)

This skill requires two sibling skills. Run the probe now. If either is absent, stop and
tell the user which is missing.

```bash
test -f .agents/skills/zava-builder/SKILL.md  && echo "zava-builder  OK" || echo "MISSING: zava-builder"
test -f .agents/skills/zava-pr-review/SKILL.md && echo "zava-pr-review OK" || echo "MISSING: zava-pr-review"
git --version && npm --version && gh auth status
```

See `../zava-builder/SKILL.md` and `../zava-pr-review/SKILL.md`.

## Stage 0 — Initialise (B4 PLAN MEMENTO)

Write `sdlc-driver-plan.md` in the working directory **before** the first loop iteration.
Template:

```
# sdlc-driver run — <PR ref or branch>

## Goal
Drive the PR to: checks green + verdict = MERGE + zero BLOCKING findings.

## State
pass: 0
max_passes: 5
last_loop_reason: initial run

## Loop log
| pass | checks | verdict | blocking | action |
|------|--------|---------|----------|--------|
```

## Stage 1 — Loop (A8 ALIGNMENT LOOP, MAX_PASSES = 5)

Before **every** iteration, whether it is the first or a retry:

1. Print a one-sentence **loop-reason summary** — why this pass is running
   (e.g. "Pass 1: initial run." / "Pass 3: prior review returned 2 BLOCKING findings.").
2. Reload `sdlc-driver-plan.md` (B8 ATTENTION ANCHOR — do not rely on in-context recall).

### 1.1 Deterministic checks gate (S7 + S4)

Run both commands and capture exit codes:

```bash
npm run lint 2>&1 | tee /tmp/zava-lint.log ; echo "LINT_EXIT:$?"
npm test -- --coverage 2>&1 | tee /tmp/zava-test.log ; echo "TEST_EXIT:$?"
```

Read both outputs. A check **fails** when its exit code is non-zero.

**If checks FAIL →** treat all lint errors and test failures as findings.
Invoke `zava-builder` with:

> "Fix the following lint and test failures. Do NOT change scope beyond what is needed
> to pass the checks.
>
> Lint output: [paste /tmp/zava-lint.log]
> Test output: [paste /tmp/zava-test.log]"

After `zava-builder` returns: append a row to the loop log, increment pass, and
**continue to the next iteration**. Do NOT invoke `zava-pr-review` this pass.

**If checks PASS →** proceed to § 1.2.

### 1.2 Review (invoke zava-pr-review)

Invoke `zava-pr-review` with the current PR diff or branch. Classify each finding:

| Class | Definition |
|-------|------------|
| BLOCKING | Labelled BLOCKING by `zava-pr-review`, or verdict is REQUEST CHANGES |
| SCOPE-CROSSING | Requires ADR, cross-service change, or new external dependency |
| NON-BLOCKING | Suggestion, optional improvement, or informational note |

### 1.3 Goal steward (B9 GOAL STEWARD)

Evaluate the stop condition immediately after § 1.2 returns:

**STOP — CLEAN** if ALL three hold simultaneously:
- Checks passed this iteration
- Verdict = `MERGE`
- Zero BLOCKING findings
→ Append final row to loop log. Proceed to Stage 2.

**STOP — ESCALATE (B10 HUMAN CHECKPOINT)** if ANY scope-crossing finding is present:
→ List the scope-crossing items, halt, hand to human. Do not loop on them.

**LOOP** if BLOCKING findings remain AND `pass < MAX_PASSES`:
→ Invoke `zava-builder` with BLOCKING findings **only**:

> "Fix the following review findings. Do not address NON-BLOCKING items or go beyond
> stated scope.
>
> [BLOCKING findings list]"

→ After `zava-builder` returns: append row, increment pass, continue to next iteration.

**STOP — ESCALATE (B10 HUMAN CHECKPOINT — cap)** if `pass = MAX_PASSES`:
→ Emit cap summary and halt. Do not loop further.

## Stage 2 — Final report

```
## sdlc-driver — Final Report

**Outcome:** [CLEAN | ESCALATED — scope-crossing | ESCALATED — cap reached (5 passes)]
**Passes run:** N of 5
**What changed:** [list of files modified across all passes, from git diff or builder reports]
**Blocking findings resolved:** N
**Deferred to human:** [scope-crossing items or cap-overflow findings, or "none"]
```

Update `sdlc-driver-plan.md` with the final status and the completed loop log.
