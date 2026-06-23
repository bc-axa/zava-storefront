# sdlc-driver — Genesis Handoff Packet

> DESIGN ENDS HERE. This packet is the source of truth for any future refactor.
> Step 7b (natural-language module body) was drafted from this artifact.

---

## Step 1 — Intent + scope

`sdlc-driver` orchestrates a bounded build-and-review loop on a Zava PR, driving it
from an unknown state to a clean state: all deterministic checks green AND
`zava-pr-review` returns MERGE with zero BLOCKING findings.

Each pass: run `npm run lint` + `npm test --coverage`; if checks fail hand failures to
`zava-builder`; if checks pass invoke `zava-pr-review`; evaluate the stop condition.
Cap at MAX_PASSES = 5. Scope-crossing items escalate to a human immediately.

**Out of scope:** reimplement build or review logic, push to remote, deployment
decisions, ADRs, cross-service schema changes.

**Dispatch description (FORCED invocation, ~660 chars):**
> Use this skill when you want to drive a complete build-and-review cycle on a Zava PR
> to a clean state. Triggers on: "run the SDLC loop", "drive the PR to green", "iterate
> until the review is clean", "build and review until done", "CI review loop on this
> PR", "keep building until the review passes", "loop until green". Runs npm run lint
> and npm test --coverage first; invokes zava-pr-review when checks pass; hands any
> BLOCKING findings back to zava-builder; repeats up to 5 passes. Displays a
> loop-reason summary before each pass and a final report. Leaves scope-crossing items
> for a human. Does NOT push to remote or make deployment decisions.

---

## Step 2 — Component diagram

```mermaid
flowchart LR
  DRV([sdlc-driver\nORCHESTRATOR SKILL\nnew])
  CHK[(npm run lint\nnpm test --coverage\nS7 TOOL BRIDGE\ninline)]
  BLD([zava-builder\nSKILL\nexisting])
  REV([zava-pr-review\nSKILL\nexisting])
  MEM[(sdlc-driver-plan.md\nB4 PLAN MEMENTO\nruntime artifact)]

  DRV --> CHK
  CHK -->|FAIL| BLD
  CHK -->|PASS| REV
  DRV --> MEM
  DRV -.depends on.-> BLD
  DRV -.depends on.-> REV
```

---

## Step 3 — Thread / sequence diagram

**Pattern selection:**
1. Refactor triggers: none (new module, no existing graph to restructure)
2. Tier 3: **A8 ALIGNMENT LOOP** wrapping **A2 PIPELINE** (checks → review)
3. Tier 2: B4 PLAN MEMENTO · B8 ATTENTION ANCHOR · B2 CONDITIONAL DISPATCH
           · S4 VALIDATION DECORATOR · S7 DETERMINISTIC TOOL BRIDGE
           · B9 GOAL STEWARD · B10 HUMAN CHECKPOINT

```mermaid
sequenceDiagram
  participant U as User
  participant D as sdlc-driver
  participant T as terminal (S7)
  participant B as zava-builder
  participant R as zava-pr-review

  U->>D: invoke (PR ref + context)
  D->>D: init sdlc-driver-plan.md (B4), pass=0
  loop A8 ALIGNMENT LOOP [pass < 5]
    D->>D: print loop-reason summary (B8)
    D->>D: reload sdlc-driver-plan.md
    D->>T: npm run lint && npm test --coverage (S7)
    alt checks FAIL
      T-->>D: failures
      D->>B: spawn zava-builder (findings = check failures)
      B-->>D: build complete
      D->>D: pass++, update log
    else checks PASS
      T-->>D: ok
      D->>R: spawn zava-pr-review (PR diff)
      R-->>D: verdict + findings
      D->>D: B9 GOAL STEWARD evaluate stop
      alt CLEAN
        D->>U: final report DONE
      else SCOPE-CROSSING
        D->>U: B10 HUMAN CHECKPOINT escalate
      else BLOCKING remain
        D->>B: spawn zava-builder (BLOCKING findings)
        B-->>D: build complete
        D->>D: pass++, update log
      end
    end
  end
  D->>U: B10 HUMAN CHECKPOINT cap reached
```

---

## Step 3.5 — Composition decision

| Box | Mode | Rationale |
|-----|------|-----------|
| sdlc-driver | LOCAL SIBLING | project-specific orchestrator |
| zava-builder | EXTERNAL MODULE (local path) | independent module, separate distribution surface |
| zava-pr-review | EXTERNAL MODULE (local path) | independent module, separate distribution surface |
| npm checks | INLINE S7 | one-shot terminal commands, no separate module |
| sdlc-driver-plan.md | INLINE runtime artifact | written at execution time, not bundled |

**Declaration mechanism:** `both` — `apm.yml` path dep AND companion-module
recommendation in SKILL.md body + tool-call probe at use-site.

```mermaid
flowchart LR
  SD[sdlc-driver]
  ZB[zava-builder\nexternal · local path]
  ZR[zava-pr-review\nexternal · local path]
  SD -->|apm path dep| ZB
  SD -->|apm path dep| ZR
```

---

## Step 4 — SoC pass

- No existing `sdlc-driver` → no duplication
- `zava-builder` triggers: "implement/build/fix/apply" → no dispatch collision
- `zava-pr-review` triggers: "review PR/LGTM/audit diff" → no dispatch collision
- R1 SPLIT: single-trigger description → no split needed
- R2 FUSE: no candidate sibling
- Deterministic checks → S7 ✓ | Loop state → B4 ✓ | Cap → B10 ✓

---

## Step 5 — Compliance findings

| Check | Status |
|-------|--------|
| Single responsibility | PASS |
| `name` = `sdlc-driver`, matches directory | PASS |
| `description` ≤ 1024 chars | PASS (~660 chars) |
| Body ≤ 500 lines | PASS (target ~115 lines) |
| S7 for deterministic checks | PASS |
| B4 + B8 | PASS |
| B10 at cap and scope-crossing | PASS |
| External modules declared at distribution surface | PASS |

No BLOCKERs.

---

## Step 6 — Interface sketch

### sdlc-driver (new)
- **Trigger:** FORCED — user explicitly invokes the SDLC loop
- **Inputs:** PR reference (branch name or PR number) + optional context
- **Outputs:** sdlc-driver-plan.md (runtime artifact), final report (stdout)
- **Dependencies:** `../zava-builder`, `../zava-pr-review`, terminal (S7)

### zava-builder (existing, external)
- **Used as:** subagent receiving a work-item (check failures or review findings)
- **Declaration:** apm.yml path dep + companion probe in SKILL.md

### zava-pr-review (existing, external)
- **Used as:** subagent receiving a PR diff, returning verdict + classified findings
- **Declaration:** apm.yml path dep + companion probe in SKILL.md

---

## Declared targets

`common-only` (all affordances in common substrate: terminal, subagent spawn, file write)

---

## External modules required

1. `zava-builder` — path `../zava-builder` — declaration: apm.yml path dep +
   companion-module recommendation + tool-call probe at use-site
2. `zava-pr-review` — path `../zava-pr-review` — declaration: apm.yml path dep +
   companion-module recommendation + tool-call probe at use-site

---

## Todo list

- [x] Design artifacts (steps 1–6) — persisted here
- [x] Draft `sdlc-driver/SKILL.md` (step 7b)
- [x] Draft `sdlc-driver/apm.yml` (step 7b, manifest)
- [x] Validate against diagrams (step 8)

---

## Evals plan

### Content evals (with_skill vs without_skill)

1. **"drive the PR to green and loop until the review passes"**
   - with_skill: structured plan.md created, loop cap enforced, zava-builder +
     zava-pr-review invoked in correct sequence, final report emitted
   - without_skill: ad-hoc improvised sequence, no plan artifact, no loop cap

2. **"run the SDLC loop on PR #42"**
   - with_skill: pass counter tracked, loop-reason summary printed, escalation on cap
   - without_skill: unstructured narrative, no artifact, no cap

3. **"keep building until the review is clean"**
   - with_skill: goal-steward-driven stop condition, scope-crossing items escalated
   - without_skill: open-ended iteration, no stop condition, scope bleeds

### Trigger evals (~20 queries, 60/40 train/val)

**Should trigger — train (7):**
- "run the SDLC loop"
- "drive this PR to green"
- "iterate until review is clean"
- "build and review until done"
- "CI review loop on this branch"
- "keep building until review passes"
- "loop until green"

**Should trigger — val (3):**
- "make the PR clean"
- "full build-review cycle on this PR"
- "iterate builds until the panel approves"

**Should NOT trigger — train (7):**
- "review this PR"
- "implement this feature"
- "fix these findings"
- "LGTM check"
- "open a PR for this"
- "run npm test"
- "is this ready to merge?"

**Should NOT trigger — val (3):**
- "build this feature"
- "audit this diff"
- "apply these review comments"
