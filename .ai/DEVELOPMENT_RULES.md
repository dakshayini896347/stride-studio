# DEVELOPMENT_RULES.md — STRIDE STUDIO

**Last Updated:** 2026-12-03

## 1. Governance & Phased Workflow
- Work **one phase at a time** (Phase 1 -> 2 -> 3 -> [4 only if explicitly unblocked] -> 5 -> 6).
- Before editing code: read `CURRENT_STATE.md`, `TASKS.md`, `ARCHITECTURE.md`, and `DEVELOPMENT_RULES.md`; inspect target files and explain intended changes/risks.
- Stop at every phase boundary, run relevant checks, update `.ai/`, list changed files, and obtain explicit owner approval before starting the next phase.
- Never invent suppliers, brands, prices, margins, GSTIN, HSN, tax slabs, shipping rates, return windows, legal claims, or credentials.

## 2. Coding & Architecture Standards
- Preserve existing working code; avoid destructive refactors or silent dependency changes without approval.
- Keep functions small, cohesive, and free of duplicated business logic.
- Separate storefront, admin, domain logic, persistence, and third-party integration adapters.
- Never include fake metrics, decorative non-working controls, or mock payment confirmations presented as real.

## 3. Security & Privacy Standards
- Enforce authentication and authorization **server-side** on every protected route, API, and server action.
- Validate and sanitize all user inputs and file uploads server-side.
- Verify Razorpay payments server-side and handle webhooks idempotently; keep payment status independent of fulfillment status.
- Never store raw card details.
- Never commit secrets, API keys, DB passwords, or private customer data to frontend code, Git, logs, or `.ai/`.

## 4. UI/UX & Accessibility Standards
- Follow `ref/DESIGN.md` layout structure adapted to STRIDE STUDIO's black, white, and subtle orange palette.
- Target WCAG 2.2 AA: visible focus indicators, keyboard-operable menus/drawers/modals, Escape-key closing, accessible labels on icon-only controls, adequate contrast (do not rely on color alone).
- Support `prefers-reduced-motion`, prevent layout shifts (explicit image dimensions/aspect ratios), and ensure zero horizontal overflow across mobile/tablet/desktop.

## 5. `.ai/` Maintenance Rules
- Read relevant `.ai/` files at the start of every session.
- Update `.ai/` in the same session as every meaningful change.
- Always update `CURRENT_STATE.md` at pause/end with exact stop state and next action.
- Append to `DEVELOPMENT_LOG.md`; never silently erase history.
- Record only actually executed commands and observed outcomes.
