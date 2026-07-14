---
name: OpenRouter free-model reliability
description: Notes on choosing a default model when a user wants their own OpenRouter key for free-tier usage.
---

When a user asks to use their own `OPENROUTER_API_KEY` (bypassing the Replit-managed AI Integrations proxy) with a free model, be aware:

- Pinning a specific `:free` model slug (e.g. `meta-llama/llama-3.3-70b-instruct:free`) can hit hard upstream 429 rate limits that persist across many consecutive requests — these are shared, heavily-used pools.
- Some `:free` slugs get deprecated/redirected server-side (OpenRouter returns a 404 telling you to use the non-`:free` slug instead, which is not actually free).
- The `openrouter/free` auto-router tends to be more resilient (routes across multiple free backends), but occasionally returns non-JSON content (e.g. a bare safety-classifier string like "User Safety: safe") instead of following a structured-output instruction.

**Why:** free-tier inference capacity is inconsistent and provider-dependent; no single free slug is reliably available at all times.

**How to apply:** default `OPENROUTER_MODEL` to `openrouter/free` for user-owned-key setups, and add one retry around the completion call for transient failures (network error, non-OK response, or unparseable content) before falling back to a friendly error message. Don't chase a "perfect" pinned free model — the retry + graceful fallback pattern matters more than the specific slug.
