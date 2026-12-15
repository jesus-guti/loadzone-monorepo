"use client";

import { ImageIcon, UploadSimpleIcon } from "@phosphor-icons/react/ssr";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/design-system/components/avatar";
import { toast } from "@repo/design-system/components/sonner";
import { cn } from "@repo/design-system/lib/utils";
import {
  formatFileSize,
  type PreparedImage,
  prepareImageForUpload,
  UPLOAD_FAILED_MESSAGE,
} from "@repo/storage/image-prepare";
import { IMAGE_ACCEPT } from "@repo/storage/image-validation";
import { useEffect, useRef, useState, useTransition } from "react";
import { updatePlayerPhoto } from "../actions/player-actions";

const WHITESPACE_PATTERN = /\s+/;

type PlayerPhotoCellProperties = {
  readonly imageUrl: string | null;
  readonly playerId: string;
  readonly playerName: string;
};

function getInitials(name: string): string {
  return name
    .trim()
    .split(WHITESPACE_PATTERN)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function PlayerPhotoCell({
  imageUrl,
  playerId,
  playerName,
}: PlayerPhotoCellProperties) {
  const inputReference = useRef<HTMLInputElement | null>(null);
  const [isPending, startTransition] = useTransition();
  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(
    imageUrl
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    setCurrentImageUrl(imageUrl);
  }, [imageUrl]);

  useEffect(
    () => () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    },
    [previewUrl]
  );

  const replacePreview = (nextPreviewUrl: string | null): void => {
    setPreviewUrl((currentPreviewUrl) => {
      if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
      }

      return nextPreviewUrl;
    });
  };

  const handleFileUpload = (file: File | null | undefined): void => {
    if (!file) {
      return;
    }

    startTransition(async () => {
      let prepared: PreparedImage;
      try {
        prepared = await prepareImageForUpload(file);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No pudimos preparar esta imagen."
        );
        return;
      }

      if (prepared.optimized) {
        toast.info(
          `Optimizamos la foto de ${formatFileSize(prepared.originalBytes)} a ${formatFileSize(prepared.file.size)} para subirla.`
        );
      }

      replacePreview(URL.createObjectURL(prepared.file));

      const formData = new FormData();
      formData.set("playerId", playerId);
      formData.set("file", prepared.file);

      let result: Awaited<ReturnType<typeof updatePlayerPhoto>>;
      try {
        result = await updatePlayerPhoto(formData);
      } catch {
        toast.error(UPLOAD_FAILED_MESSAGE);
        replacePreview(null);
        return;
      }

      if (!result.success) {
        toast.error(result.error ?? "No se pudo subir la imagen.");
        replacePreview(null);
        return;
      }

      setCurrentImageUrl(result.imageUrl ?? null);
      replacePreview(null);
      toast.success(`Foto actualizada para ${playerName}.`);
    });
  };

  return (
    <div className="flex items-center">
      <button
        className={cn(
          "group relative transition-opacity",
          isPending ? "pointer-events-none opacity-70" : null
        )}
        onClick={() => inputReference.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          handleFileUpload(event.dataTransfer.files?.[0] ?? null);
        }}
        type="button"
      >
        <Avatar className="size-10 border border-border-secondary">
          {previewUrl || currentImageUrl ? (
            <AvatarImage
              alt={playerName}
              className="object-cover"
              src={previewUrl ?? currentImageUrl ?? undefined}
            />
          ) : null}
          <AvatarFallback className="bg-bg-secondary font-semibold text-text-primary text-xs">
            {getInitials(playerName)}
          </AvatarFallback>
        </Avatar>
        <span className="-right-1 -bottom-1 absolute rounded-full border border-border-secondary bg-bg-primary p-1 text-text-secondary shadow-sm transition-colors group-hover:text-text-primary">
          {currentImageUrl || previewUrl ? (
            <UploadSimpleIcon className="size-3" />
          ) : (
            <ImageIcon className="size-3" />
          )}
        </span>
      </button>
      <input
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          handleFileUpload(event.target.files?.[0] ?? null);
          event.currentTarget.value = "";
        }}
        ref={inputReference}
        type="file"
      />
    </div>
  );
}
