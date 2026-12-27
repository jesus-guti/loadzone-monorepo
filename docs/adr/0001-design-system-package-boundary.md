# ADR 0001: Design-system package boundary

Accepted 2026-08-03.

LoadZone staff and player interfaces share primitives while using different density and interaction patterns. App-specific composites remain near their workflows. Promoting a component based on reuse count can couple those workflows to a shared API before the interaction contract is clear.

`@repo/design-system` contains app-independent primitives and infrastructure. Shared components live in `packages/design-system/components`. Each app supplies its visual identity through semantic tokens. Promote a component when it serves a shared interaction and can remain independent of product rules and app-specific styling.
