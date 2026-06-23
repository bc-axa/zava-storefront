# Verdict Template

Use this template verbatim to structure the final review output.
Do not add sections. Do not reorder sections.
If a dimension has no findings, write "No findings." under it.

---

## Verdict: [MERGE | REQUEST CHANGES]

> One paragraph. State the primary reason for the verdict. If REQUEST CHANGES,
> name the most critical blocker first. If MERGE, state the highest-risk area
> that was inspected and cleared. Keep it to 3-5 sentences.

---

### Security

> Findings ordered: BLOCKER → HIGH → MEDIUM → LOW → PASS.
> Each finding follows this format:
>
> **[BLOCKER|HIGH|MEDIUM|LOW]** `path/to/file.ts` (line N if known)
> — *What the violation is, referencing the specific rule in guidelines/security.md.*
> Recommendation: *one actionable sentence.*
>
> Example:
> **BLOCKER** `lib/db.ts` (line 34)
> — Raw string concatenation into SQL query. Violates guidelines/security.md §4 Data Access.
> Recommendation: Replace with a parameterized query using the `?` placeholder.

---

### Architecture

> Findings ordered: BLOCKER → HIGH → MEDIUM → LOW → PASS.
> Same format as Security, referencing guidelines/architecture.md.

---

### Documentation

> Findings ordered: BLOCKER → HIGH → MEDIUM → LOW → PASS.
> Same format as Security, referencing guidelines/documentation.md.

---

## Severity key

| Level | Meaning |
|-------|---------|
| BLOCKER | Blocks merge. Must be fixed before approval. |
| HIGH | Should be fixed in this PR; waivable only with explicit team sign-off. |
| MEDIUM | Strong recommendation; acceptable to defer with a tracked issue. |
| LOW | Nice-to-have; informational. Does not block. |
| PASS | Checked and clear. |
