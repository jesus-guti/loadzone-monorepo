import {
  isPhysicalTestKind,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";

export type TestsView =
  | { readonly by: "test"; readonly kind: PhysicalTestKind }
  | { readonly by: "player"; readonly playerId: string };

export function testsHref(view: TestsView): string {
  const query = new URLSearchParams(
    view.by === "test"
      ? [["test", view.kind.toLowerCase()]]
      : [["jugador", view.playerId]]
  );
  return `/tests?${query}`;
}

export function parseTestsView(
  {
    test,
    jugador,
  }: {
    readonly test?: string | string[];
    readonly jugador?: string | string[];
  },
  {
    playerIds,
    fallbackKind,
  }: {
    readonly playerIds: readonly string[];
    readonly fallbackKind: PhysicalTestKind;
  }
): TestsView {
  if (typeof jugador === "string" && playerIds.includes(jugador)) {
    return { by: "player", playerId: jugador };
  }
  const kind = typeof test === "string" ? test.toUpperCase() : null;
  return {
    by: "test",
    kind: isPhysicalTestKind(kind) ? kind : fallbackKind,
  };
}
