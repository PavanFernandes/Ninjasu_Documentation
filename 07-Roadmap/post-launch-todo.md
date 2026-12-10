---
id: ""
type: todo
status: active
apps: [backend, web, customer, rider]
module: "roadmap"
anchors: []
verified_against: ""
updated: 2026-12-11
---

# Post-launch todo (product features)

Samivan, 2026-12-11: product features that are planned but not built wait until after go-live. Pick from here after launch. Status lines come from project memory and the linked plans; check each against the code before starting.

| # | Feature | State when listed | Where the plan is |
|---|---|---|---|
| 1 | Bill model and the dine-in BILLED settle flow | not built; devil's advocate set 9 conditions (BILLED is a new check state that 14+ readers do not know) | memory `followup_bill_model_da` |
| 2 | Raw-material inventory (ingredients, purchases; separate from item stock) | not built; 12 DA conditions; gated on a POS restaurant cohort | [vision-inventory-module](./vision-inventory-module.md), memory `followup_inventory_module_da` |
| 3 | Configurable shop roles and permissions (replacing the fixed shop roles) | spec v2 written; Phase 1 was on branch `feature/rbac-phase1`: check whether it merged | [roles-permissions](../02-Domain/roles-permissions.md) |
| 4 | Audit log, remaining phases | phase 1 parts exist (`@AuditedEndpoint` / `@NotAudited` declarations); check the follow-up list | [audit-log-plan](./audit-log-plan.md), [audit-log-phase1-followup](./audit-log-phase1-followup.md), [audit-log-web-plan](./audit-log-web-plan.md) |
| 5 | Eat Now order response: auto-accept when stock is set; decline by reason with follow-up actions (mark item out of stock, close shop now) | idea; needs DA and /geld | memory `project_eatnow_order_response_idea` |
| 6 | Counter Sale leftovers: reports channel (C7) and docs (C6) | C1-C5 merged to `main` 2026-10-04 | memory `followup_counter_sale_da` |
| 7 | Country picker for phone login (ISO country code such as `IN`, or picked from location) | backend supports any country from launch; the picker UI waits for a second country | [one-way-doors-plan](./prelaunch-hardening/one-way-doors-plan.md) |
| 7b | Countries admin screen: turn phone login on per country (`countries.phone_login_enabled`), set the default time zone | flag exists from wave 5; flipped by SQL until then | [phones-and-time-zones-plan](./prelaunch-hardening/phones-and-time-zones-plan.md) |
| 8 | Ideas list (promo codes, nested modifiers, reorder diff, busy mode, subscriptions, and others) | ideas, not plans | [backlog-ideas](./backlog-ideas.md) |
