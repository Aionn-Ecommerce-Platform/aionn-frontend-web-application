"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, Loader2, Mail, Phone } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Input, Modal } from "@/shared/ui";
import { useTranslation } from "@/hooks";
import { DEFAULT_AVATAR_URL } from "@/shared/ui/Avatar";
import type { UserProfile } from "@/types";

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onSave: (data: { displayName?: string; avatarFile?: File }) => Promise<void>;
  onOpenEmailModal: () => void;
  onOpenPhoneModal: () => void;
  loading: boolean;
}

const MAX_FILE_SIZE_MB = 1;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

export function EditProfileModal({
  open,
  onClose,
  user,
  onSave,
  onOpenEmailModal,
  onOpenPhoneModal,
  loading,
}: EditProfileModalProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [prevUser, setPrevUser] = useState(user);
  const [prevOpen, setPrevOpen] = useState(open);
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  if (prevUser !== user || prevOpen !== open) {
    setPrevUser(user);
    setPrevOpen(open);
    setDisplayName(user?.displayName ?? "");
    setSelectedFile(null);
    setPreviewUrl(null);
  }

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleClose() {
    if (loading) return;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setDisplayName(user?.displayName ?? "");
    onClose();
  }

  function handleFileChange(file: File) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      toast.error(t("account.fileTypeUnsupported"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error(t("account.fileSizeLimit", { max: MAX_FILE_SIZE_MB }));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleConfirm() {
    const trimmed = displayName.trim();
    const hasNameChanged = trimmed !== (user?.displayName ?? "").trim();
    const hasAvatarChanged = Boolean(selectedFile);

    if (hasNameChanged && !trimmed) {
      toast.error(t("account.nameRequired"));
      return;
    }

    if (!hasNameChanged && !hasAvatarChanged) {
      handleClose();
      return;
    }

    await onSave({
      displayName: hasNameChanged ? trimmed : undefined,
      avatarFile: selectedFile ?? undefined,
    });
  }

  const currentAvatar = user?.avatarUrl?.trim() || DEFAULT_AVATAR_URL;
  const displayImage = previewUrl || currentAvatar;
  const hasNameChanged =
    displayName.trim() !== (user?.displayName ?? "").trim();
  const hasChanges = hasNameChanged || Boolean(selectedFile);

  return (
    <Modal
      isOpen={open}
      onClose={handleClose}
      title={t("account.editProfileTitle")}
      size="md"
    >
      <div className="space-y-6">
        {/* Avatar Section */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative group">
            <div className="relative w-28 h-28 rounded-full overflow-hidden border-4 border-gray-400 shadow-md bg-gray-50 flex items-center justify-center">
              <Image
                src={displayImage}
                alt="Avatar"
                fill
                sizes="112px"
                className="object-cover"
                unoptimized={Boolean(previewUrl)}
              />
              {loading && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <Loader2 size={28} className="text-white animate-spin" />
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-0 right-0 p-2 bg-brand hover:bg-brand-strong text-white rounded-full shadow-md transition-transform hover:scale-105 cursor-pointer disabled:opacity-50"
              title={t("account.changePhoto")}
            >
              <Camera size={16} />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/jpg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileChange(f);
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-2 text-xs text-brand hover:text-brand-strong font-medium cursor-pointer"
          >
            {t("account.changeProfilePhoto")}
          </button>

          {/* Helper note on file limits */}
          <div className="mt-2.5 text-center text-xs text-gray-400 space-y-0.5">
            <p>{t("account.fileSizeLimit", { max: MAX_FILE_SIZE_MB })}</p>
            <p>{t("account.fileFormatNote")}</p>
          </div>
        </div>

        {/* Username (read-only) */}
        <div>
          <label
            htmlFor="modalUsername"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            {t("account.username")}
          </label>
          <Input
            id="modalUsername"
            value={user?.username ?? ""}
            disabled
            className="w-full text-sm font-medium text-gray-900 bg-gray-50 border-gray-400"
          />
        </div>

        {/* Display Name Input */}
        <div>
          <label
            htmlFor="modalDisplayName"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            {t("account.displayName")}
          </label>
          <Input
            id="modalDisplayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={loading}
            placeholder={t("account.enterName")}
            className="w-full text-sm font-medium text-gray-900 border-gray-400"
          />
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor="modalEmail"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            {t("account.email")}
          </label>
          <div className="flex items-center gap-2">
            <Input
              id="modalEmail"
              value={user?.email ?? t("account.notSet")}
              disabled
              icon={<Mail size={16} className="text-gray-500" />}
              className="flex-1 text-sm font-medium text-gray-900 bg-gray-50 border-gray-400"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                handleClose();
                onOpenEmailModal();
              }}
              className="h-[42px] px-4 shrink-0 rounded-lg border border-brand/30 bg-brand/5 text-sm font-semibold text-brand-strong transition-colors hover:border-brand/50 hover:bg-brand/15 hover:text-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t(user?.email ? "account.change" : "account.add")}
            </button>
          </div>
        </div>

        {/* Phone */}
        <div>
          <label
            htmlFor="modalPhone"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            {t("account.phone")}
          </label>
          <div className="flex items-center gap-2">
            <Input
              id="modalPhone"
              value={user?.phone ?? t("account.notSet")}
              disabled
              icon={<Phone size={16} className="text-gray-500" />}
              className="flex-1 text-sm font-medium text-gray-900 bg-gray-50 border-gray-400"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                handleClose();
                onOpenPhoneModal();
              }}
              className="h-[42px] px-4 shrink-0 rounded-lg border border-brand/30 bg-brand/5 text-sm font-semibold text-brand-strong transition-colors hover:border-brand/50 hover:bg-brand/15 hover:text-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t(user?.phone ? "account.change" : "account.add")}
            </button>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex justify-end gap-3 pt-3 border-t border-gray-300">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={loading}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            loading={loading}
            disabled={!hasChanges}
            className="bg-brand hover:bg-brand-strong text-white font-medium"
          >
            {t("account.saveChanges")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
