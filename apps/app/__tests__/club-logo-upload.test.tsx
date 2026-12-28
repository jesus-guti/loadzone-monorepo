import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ClubSettingsForm } from "@/features/settings/components/club-settings-form";

const { updateClubBranding, toast } = vi.hoisted(() => ({
  updateClubBranding: vi.fn(),
  toast: { error: vi.fn() },
}));

vi.mock("@repo/design-system/components/sonner", () => ({ toast }));
vi.mock("@repo/storage/image-prepare", () => ({
  prepareImageForUpload: (file: File) => Promise.resolve({ file }),
  UPLOAD_FAILED_MESSAGE: "No se pudo subir la imagen.",
}));
vi.mock("@/features/settings/actions/team-settings", () => ({
  updateClubBranding,
}));
vi.mock("@repo/design-system/components/avatar", () => ({
  Avatar: "span",
  AvatarFallback: "span",
  AvatarImage: "img",
}));

const IPHONE_NOTICE =
  /en iPhone hay que borrar LoadZone de la pantalla de inicio/;
const props = {
  userId: "user",
  clubId: "club",
  clubName: "Club",
  canEdit: true,
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("tells only editors that iPhone shortcuts must be added again", () => {
  const view = render(<ClubSettingsForm {...props} clubLogoUrl={null} />);
  expect(screen.queryAllByText(IPHONE_NOTICE)).toHaveLength(1);
  view.rerender(
    <ClubSettingsForm {...props} canEdit={false} clubLogoUrl={null} />
  );
  expect(screen.queryAllByText(IPHONE_NOTICE)).toHaveLength(0);
});

it("rolls a rejected preview back and respects later server logo changes", async () => {
  const revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = () => "blob:preview";
      static revokeObjectURL = revoke;
    }
  );
  updateClubBranding
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ success: true, logoUrl: "/new.png" });
  const view = render(<ClubSettingsForm {...props} clubLogoUrl={null} />);
  const input = view.container.querySelector("input[type=file]");
  if (!input) {
    throw new Error("Missing file input");
  }
  const upload = async () => {
    await act(async () => {
      fireEvent.change(input, {
        target: { files: [new File(["logo"], "logo.png")] },
      });
    });
  };
  await upload();
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    "No se pudo subir la imagen."
  );
  expect(revoke).toHaveBeenCalledWith("blob:preview");
  expect(screen.queryByRole("img")).toBeNull();
  await upload();
  expect(screen.getByRole("img").getAttribute("src")).toBe("/new.png");
  view.rerender(<ClubSettingsForm {...props} clubLogoUrl="/new.png" />);
  view.rerender(<ClubSettingsForm {...props} clubLogoUrl={null} />);
  expect(screen.queryByRole("img")).toBeNull();
});
