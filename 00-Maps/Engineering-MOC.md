---
id: ""
title: "Engineering MOC: how Ninjasu is built and kept safe"
summary: "Map of content for everything about how the product is built, tested, shipped and audited: live controls, build order, decisions, designs, research and tracking. Start here to judge how mature the project is."
type: reference
status: active
apps: [backend, customer, admin, rider, web]
module: meta
anchors: []
verified_against: ""
updated: 2026-12-09
---

# Engineering MOC: how Ninjasu is built and kept safe

Docs stay in the folder for their kind (Architecture, Ops, Roadmap, Decisions) because the vault's
rules depend on it: ADRs are immutable and live together, living docs are mutable, and the program
folder ends after launch while the controls outlive it. This page is the single place that ties
them together.

| Question | Page |
|---|---|
| How mature are we today, control by control? | [Engineering controls and maturity ledger](../01-Architecture/engineering-controls.md) (the page to re-audit against) |
| What do we build next, and in what order? | [Hardening build order](../07-Roadmap/prelaunch-hardening/build-order.md) |
| Why did we choose X? | [ADRs](../01-Architecture/decisions/README.md), notably [ADR-0021](../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md) (delivery gates) and [ADR-0016](../01-Architecture/decisions/ADR-0016-multi-client-backend-boundary.md) (audience boundary) |
| How does a change reach production? | [Deploy pipeline: today and target (KT)](../08-Ops/deploy-pipeline-target.md) |
| How do I SSH into the production host, or add a developer's key? | [SSH access](../08-Ops/ssh-access.md) |
| How do we know an API change will not break something? | [API contract and dependency map](../07-Roadmap/prelaunch-hardening/api-contract-dependency-map.md) |
| What did the research say, and who disagreed? | [Phase 0 research verdicts](../07-Roadmap/prelaunch-hardening/phase0-research-verdicts.md) |
| AI access to our data (MCP)? | [MCP plan (vision)](../07-Roadmap/mcp-ai-readable-api/README.md) |
| Every finding, task and status | [Tracker](../07-Roadmap/prelaunch-hardening/tracker.md), [program README](../07-Roadmap/prelaunch-hardening/README.md) |
| Long-horizon rules | [Principles](../01-Architecture/principles.md), [shared helpers registry](../01-Architecture/shared-helpers.md) |
| How do docs stay true? | [Maintenance guide](../90-Meta/maintenance-guide.md) (`anchors:`, `/sweep`) |
