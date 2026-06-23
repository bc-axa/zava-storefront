# Handoff Packet — `zava-pr-review` skill

> Genesis step 6. Persisted before any drafting begins.
> Coder thread: reload this before each module spawn.

---

## Step 1 — Intent + scope

**User-facing capability.** A skill that reviews any Zava pull request across three fixed dimensions — security, architecture, and documentation — and emits a single structured verdict: `MERGE` or `REQUEST CHANGES`, followed by rationale, followed by findings ordered by criticality within each dimension.

**Trigger conditions.** User asks to review a PR, check if code is ready to merge, audit a diff, or validate a branch. Also triggers when someone pastes a diff and says "LGTM?", "anything blocking?", "is this okay?", or raises a concern about security, architecture, or docs quality in the context of a pending change.

**Boundary (what it does NOT do).** Does not choose which guidelines to apply (always uses the three Zava guidelines files). Does not write code, create comments on GitHub, open PRs, merge branches, or run automated tools like linters. Does not review against arbitrary specs or user-supplied standards (that is the job of the existing `review` skill).

**Dispatch description (frontmatter candidate):**

> Use this skill to review a Zava pull request or diff against the team's three fixed guidelines: security, architecture, and documentation. Triggers on: "review this PR", "is this ready to merge?", "LGTM check", "anything blocking?", "audit this diff", "check security/architecture/docs on this branch". Always produces a structured verdict — MERGE or REQUEST CHANGES — followed by rationale and findings ordered by criticality per dimension. Does not apply spec or feature-level review (use the `review` skill for that). Does not write code or post GitHub comments.

Character count: 581 — within the 1024-character hard cap.

**Invocation mode:** DISCOVERY (users will not name this skill by name; the dispatcher must match intent).

---

## Step 2 — Component diagram

```mermaid
flowchart TD
    O[zava-pr-review\nSKILL / ORCHESTRATOR]:::new

    PS[(security-reviewer\nASET persona)]:::new
    PA[(architecture-reviewer\nASSET persona)]:::new
    PD[(docs-reviewer\nASSET persona)]:::new
    VT[(verdict-template\nASSET)]:::new

    GS[(guidelines/security.md\nASSET)]
    GA[(guidelines/architecture.md\nASSET)]
    GD[(guidelines/documentation.md\nASSET)]

    RS[security thread\nSKILL spawn]:::new
    RA[architecture thread\nSKILL spawn]:::new
    RD[docs thread\nSKILL spawn]:::new

    SY[synthesizer\nINLINE step]:::new

    O --> PS
    O --> PA
    O --> PD
    O --> VT

    RS --> PS
    RS --> GS

    RA --> PA
    RA --> GA

    RD --> PD
    RD --> GD

    O -->|B1 fan-out| RS
    O -->|B1 fan-out| RA
    O -->|B1 fan-out| RD

    RS -->|findings| SY
    RA -->|findings| SY
    RD -->|findings| SY

    SY --> VT
    SY -->|S4 gate| O

    classDef new stroke-dasharray: 5 5;
```

**Module types:**
- `zava-pr-review`: MODULE ENTRYPOINT (new)
- `security-reviewer`, `architecture-reviewer`, `docs-reviewer`: ASSET personas (new, inline in `assets/`)
- `verdict-template`: ASSET (new, inline in `assets/`)
- `guidelines/*.md`: ASSET (existing, repo-level)
- Security / Architecture / Docs threads: CHILD-THREAD SPAWN (runtime, not file primitives)
- Synthesizer: INLINE step within `zava-pr-review` body

---

## Step 3 — Thread / sequence diagram

**Pattern selection (tier order):**

1. **Refactor patterns (R1–R4):** No existing module being refactored. DISPATCH COLLISION with sibling `review` skill is HIGH severity — mitigated via description sharpening (see step 4). No split/fuse/extract/inline needed.
2. **Tier 3 — Architectural pattern:** 3 independent reviewer lenses, no shared state → **A1 PANEL (multi-lens deliberation)**. Each lens runs in isolation; contamination between lenses is eliminated by spawning separate threads.
3. **Tier 2 patterns used:**
   - **B1 FAN-OUT + SYNTHESIZER** — 3 reviewer threads spawned in parallel; parent waits for all three then synthesizes.
   - **C2 PERSONA PRELOAD** — each thread loads its reviewer asset before reading the diff.
   - **C3 THREAD SPAWN** — each reviewer runs in a fresh context window (no cross-contamination).
   - **B4 PLAN MEMENTO** — diff + PR context captured in the orchestrator's plan before fan-out; synthesizer reads from plan artifact, not from degraded recall.
   - **B8 ATTENTION ANCHOR** — verdict template loaded at synthesis to counter context drift on long diffs.
   - **S7 DETERMINISTIC TOOL BRIDGE** — `git diff` is a consequential fact (current diff state). Must be fetched via tool, never asserted from LLM recall.
   - **S4 VALIDATION DECORATOR** — synthesizer validates completeness (all 3 reviewer outputs present, each covers its dimension) before emitting verdict.
   - **C6 EXTERNAL CORPUS GROUNDING** (sub-pattern) — each reviewer loads its guideline file lazily at the start of its thread, citing the file path as authoritative source.

**Large PR handling:** If the diff exceeds ~400 lines, the orchestrator asks each reviewer to focus on domain-relevant files (security: auth, validation, crypto, logging; architecture: imports, layer violations, service boundaries; docs: public symbols, CHANGELOG, README). No structural change to the thread topology.

```mermaid
sequenceDiagram
    participant User
    participant ORC as zava-pr-review (orchestrator)
    participant SEC as security thread
    participant ARC as architecture thread
    participant DOC as docs thread
    participant SYN as synthesizer (inline)

    User->>ORC: review PR / paste diff
    ORC->>ORC: S7 fetch diff via git tool
    ORC->>ORC: B4 persist plan (diff + PR context)
    ORC->>ORC: B8 load verdict template

    Note over ORC: B1 fan-out — 3 parallel spawns

    ORC->>SEC: spawn (diff + assets/security-reviewer.md + guidelines/security.md)
    ORC->>ARC: spawn (diff + assets/architecture-reviewer.md + guidelines/architecture.md)
    ORC->>DOC: spawn (diff + assets/docs-reviewer.md + guidelines/documentation.md)

    SEC-->>ORC: security findings (structured)
    ARC-->>ORC: architecture findings (structured)
    DOC-->>ORC: docs findings (structured)

    Note over SYN: S4 gate — all 3 present and well-formed?

    ORC->>SYN: merge findings + apply verdict template
    SYN-->>User: MERGE | REQUEST CHANGES + rationale + findings by criticality
```

---

## Step 3.5 — Composition decision

| Box | Mode | Rationale |
|---|---|---|
| `zava-pr-review` orchestrator | **LOCAL MODULE** (this is the module being built) | Main distribution unit |
| `security-reviewer` persona asset | **INLINE** in `assets/security-reviewer.md` | Single caller; rule of three does not fire |
| `architecture-reviewer` persona asset | **INLINE** in `assets/architecture-reviewer.md` | Single caller |
| `docs-reviewer` persona asset | **INLINE** in `assets/docs-reviewer.md` | Single caller |
| `verdict-template` | **INLINE** in `assets/verdict-template.md` | Single caller; structural anchor, not reusable knowledge |
| `guidelines/security.md` | **LOCAL SIBLING** (repo-level path reference) | Exists in the repo; loaded by path, not distributed with the skill |
| `guidelines/architecture.md` | **LOCAL SIBLING** (repo-level path reference) | Same as above |
| `guidelines/documentation.md` | **LOCAL SIBLING** (repo-level path reference) | Same as above |

**Dependency graph:**

```mermaid
flowchart LR
    M[zava-pr-review]:::new

    A1[(assets/security-reviewer.md)]:::new
    A2[(assets/architecture-reviewer.md)]:::new
    A3[(assets/docs-reviewer.md)]:::new
    A4[(assets/verdict-template.md)]:::new

    G1[(guidelines/security.md)]
    G2[(guidelines/architecture.md)]
    G3[(guidelines/documentation.md)]

    M -->|INLINE| A1
    M -->|INLINE| A2
    M -->|INLINE| A3
    M -->|INLINE| A4

    M -->|LOCAL SIBLING ref| G1
    M -->|LOCAL SIBLING ref| G2
    M -->|LOCAL SIBLING ref| G3

    classDef new stroke-dasharray: 5 5;
```

**External modules required:** None. All assets are inline or local siblings.

**Declaration mechanism:** N/A (no external modules).

---

## Step 4 — SoC pass

| Check | Finding | Severity | Disposition |
|---|---|---|---|
| Does an existing module already do this? | `review` skill exists (2-axis: Standards + Spec). Different axes, different output format. | — | Keep. No overlap in function. |
| DISPATCH COLLISION with `review` skill | Both trigger on "review a PR". `review` is Standards+Spec; `zava-pr-review` is Security+Architecture+Documentation+fixed-verdict-format. | **HIGH** | Mitigated: description explicitly states "three fixed Zava guidelines" + "MERGE/REQUEST CHANGES verdict" + "not spec review". The existing `review` description references "standards" and "spec"; the new description does not mention spec at all. Dispatcher can discriminate. |
| R1 SPLIT trigger: description conjunction? | No "and" connecting two distinct capabilities. Single responsibility: orchestrate 3-lens Zava PR review. | PASS | — |
| R1 SPLIT trigger: multi-lens body? | The body orchestrates 3 lenses but does not perform them inline. Each lens is isolated in a spawned thread. The body is an ORCHESTRATOR, not a GOD MODULE. | PASS | — |
| R3 EXTRACT: wrong-lens inline? | Persona instructions are assets, not inlined in SKILL.md body. Guidelines are external files. Body stays clean. | PASS | — |
| S7 requirement: git diff is a fact-that-must-be-true | Yes — must be fetched via tool call. BLOCKER if asserted as LLM prose. | BLOCKER → fixed | S7 DETERMINISTIC TOOL BRIDGE enforced in the process section. |
| GROUNDED EXPERT BRIEFING | Each spawned thread must cite the guideline file it read. | HIGH | Enforced via reviewer asset structure (each asset opens with "Read `guidelines/X.md` before reviewing"). |

---

## Step 5 — Compliance check

| Rule | Status | Notes |
|---|---|---|
| `name` field 1-64 chars, `[a-z0-9-]`, matches parent directory name | ✅ `zava-pr-review` — 14 chars, valid pattern | |
| SKILL.md body <= 500 lines / 5000 tokens | ✅ Target: ~120 lines. Persona details go to `assets/`, not body | |
| `description` <= 1024 chars, imperative, intent-first, indirect triggers | ✅ 581 chars, imperative phrasing confirmed | |
| ASCII only | ✅ | |
| Coherent unit (single responsibility) | ✅ Orchestrate 3-lens Zava PR review + emit verdict | |
| S7 for all consequential facts | ✅ `git diff` routed through tool bridge | |
| B4 PLAN MEMENTO | ✅ Diff + context persisted before fan-out | |
| B8 ATTENTION ANCHOR | ✅ Verdict template loaded at synthesis | |
| DISPATCH COLLISION (HIGH) | ✅ Mitigated via description sharpening | |
| Declared targets | `common-only` — no harness-specific affordances needed | |
| PANEL anti-patterns | PANEL-IN-ONE-CONTEXT: ✅ prevented by spawn. PANEL-WITHOUT-SYNTHESIS: ✅ synthesizer enforced. IMBALANCED PANEL: ✅ S4 gate checks all 3 dimensions present before emit. | |

**Open findings:** None blocking.

---

## Step 6 — Module interface sketches

### `zava-pr-review` (MODULE ENTRYPOINT)

- **Name:** `zava-pr-review`
- **Trigger description:** review a Zava PR against security / architecture / docs guidelines; emit MERGE or REQUEST CHANGES verdict
- **Inputs:** PR number or branch name or pasted diff; optionally PR title + description
- **Outputs:** structured verdict block (see `assets/verdict-template.md`)
- **Dependencies:**
  - `assets/security-reviewer.md` (INLINE)
  - `assets/architecture-reviewer.md` (INLINE)
  - `assets/docs-reviewer.md` (INLINE)
  - `assets/verdict-template.md` (INLINE)
  - `guidelines/security.md` (LOCAL SIBLING, loaded by security thread)
  - `guidelines/architecture.md` (LOCAL SIBLING, loaded by architecture thread)
  - `guidelines/documentation.md` (LOCAL SIBLING, loaded by docs thread)

---

## Module composition table

| Module | Composition | Rationale |
|---|---|---|
| `zava-pr-review` | LOCAL MODULE | Main distribution unit being built |
| `assets/security-reviewer.md` | INLINE | Single caller; no reuse pressure |
| `assets/architecture-reviewer.md` | INLINE | Single caller |
| `assets/docs-reviewer.md` | INLINE | Single caller |
| `assets/verdict-template.md` | INLINE | Single caller; anchors output structure |
| `guidelines/security.md` | LOCAL SIBLING (repo path) | Pre-existing; loaded by path reference |
| `guidelines/architecture.md` | LOCAL SIBLING (repo path) | Pre-existing |
| `guidelines/documentation.md` | LOCAL SIBLING (repo path) | Pre-existing |

---

## External modules required

None.

---

## Declared targets

`common-only` — no per-harness syntax required.

---

## Invocation mode

DISCOVERY — users invoke by intent, not by name.

---

## Compliance findings still open

None blocking. HIGH finding (DISPATCH COLLISION with `review` skill) mitigated by description sharpening.

---

## Todo list

| # | Module | Status | Depends on |
|---|---|---|---|
| 1 | Draft `assets/verdict-template.md` | not-started | — |
| 2 | Draft `assets/security-reviewer.md` | not-started | `guidelines/security.md` read |
| 3 | Draft `assets/architecture-reviewer.md` | not-started | `guidelines/architecture.md` read |
| 4 | Draft `assets/docs-reviewer.md` | not-started | `guidelines/documentation.md` read |
| 5 | Draft `SKILL.md` body | not-started | todos 1-4 |
| 6 | Validate against interface sketches + compliance | not-started | todo 5 |
| 7 | Author `evals/evals.json` | not-started | todo 5 |

---

## Evals plan

### Content evals (with_skill vs without_skill delta)

1. **Security BLOCKER catch.** Prompt: diff containing a raw string-concatenated SQL query. *with_skill*: verdict = REQUEST CHANGES; security findings contain BLOCKER for SQL injection; *without_skill*: likely generic code review missing the parameterization rule.

2. **Architecture layer violation.** Prompt: diff where `app/api/route.ts` imports directly from `lib/db.ts` bypassing the service layer. *with_skill*: verdict = REQUEST CHANGES; architecture findings flag cross-layer import with HIGH or BLOCKER; *without_skill*: likely no layer-violation finding.

3. **Documentation gap on a new public symbol.** Prompt: diff adding an exported TypeScript function with no TSDoc comment and no CHANGELOG entry. *with_skill*: verdict = REQUEST CHANGES; docs findings include MEDIUM/HIGH for missing docstring and missing CHANGELOG update; *without_skill*: likely no documentation finding.

### Trigger evals (~20 queries, 60/40 train/val split)

**Should trigger (12 queries — 7 train, 5 val):**

Train:
- "Can you review this PR before I merge?"
- "Is this diff ready to merge?"
- "LGTM check on branch feat/cart-discount"
- "Is there anything blocking in these changes?"
- "Review the security implications of this PR"
- "Does this PR follow our architecture guidelines?"
- "Check if the docs are up to date in this PR"

Val:
- "Audit my diff for issues"
- "Is this code safe to ship?"
- "Review my changes against Zava standards"
- "What findings do you have on this PR?"
- "Give me a verdict on this diff"

**Should NOT trigger (8 queries — 5 train, 3 val):**

Train:
- "How do I write a parameterized query?"
- "What is the layered architecture pattern?"
- "Review this function and suggest improvements" *(general code review, not PR)*
- "Write a docstring for this function"
- "What's in the guidelines?"

Val:
- "Review this PR against the spec in issue #42" *(should trigger `review` skill instead)*
- "Create a PR for this feature"
- "Explain what the architecture guidelines say"
