"use client";

import { useState, useRef, useEffect, type DragEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Image as ImageIcon, Trash2, Edit2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  AppImage,
  Button,
  Modal,
  ConfirmDialog,
  RowActionButton,
} from "@/shared/ui";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  AdminTable,
  adminPrimaryClass,
  adminRow,
  adminTd,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import {
  adminPromotionBannerService,
  uploadAssetToCloudinary,
} from "@/lib/services";
import type {
  PromotionBannerAdmin,
  CreateBannerInput,
} from "@/lib/services/promotion.service";
import { getErrorMessage } from "@/shared/lib/errors";
import { useTranslation } from "@/hooks";

interface BannerForm {
  title: string;
  imageUrl: string;
  imagePublicId: string;
  linkUrl: string;
}

const EMPTY_FORM: BannerForm = {
  title: "",
  imageUrl: "",
  imagePublicId: "",
  linkUrl: "",
};

const MAX_BANNER_FILE_MB = 5;
const MAX_BANNER_FILE_BYTES = MAX_BANNER_FILE_MB * 1024 * 1024;
const ALLOWED_BANNER_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function AdminBannersInner() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionBannerAdmin | null>(null);
  const [form, setForm] = useState<BannerForm>(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!previewOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewOpen]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-banners"],
    queryFn: () => adminPromotionBannerService.listAll(),
  });
  const banners = data ?? [];

  function refresh() {
    qc.invalidateQueries({ queryKey: ["admin-banners"] });
  }

  const createMu = useMutation({
    mutationFn: (body: CreateBannerInput) =>
      adminPromotionBannerService.create(body),
    onSuccess: () => {
      toast.success(t("adminBanners.createSuccess"));
      closeModal();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reorderMu = useMutation({
    mutationFn: async (ordered: PromotionBannerAdmin[]) => {
      await Promise.all(
        ordered.map((banner, index) =>
          adminPromotionBannerService.update(banner.bannerId, {
            displayOrder: index + 1,
          }),
        ),
      );
    },
    onSuccess: () => {
      toast.success(t("adminBanners.reorderSuccess"));
      refresh();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
      refresh();
    },
  });

  const updateMu = useMutation({
    mutationFn: (vars: { bannerId: string; body: BannerForm }) =>
      adminPromotionBannerService.update(vars.bannerId, vars.body),
    onSuccess: () => {
      toast.success(t("adminBanners.updateSuccess"));
      closeModal();
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMu = useMutation({
    mutationFn: (bannerId: string) =>
      adminPromotionBannerService.delete(bannerId),
    onSuccess: () => {
      toast.success(t("adminBanners.deleteSuccess"));
      setDeleteId(null);
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(b: PromotionBannerAdmin) {
    setEditing(b);
    setForm({
      title: b.title,
      imageUrl: b.imageUrl,
      imagePublicId: b.imagePublicId,
      linkUrl: b.linkUrl ?? "",
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  async function handleUpload(file: File) {
    if (!ALLOWED_BANNER_TYPES.includes(file.type.toLowerCase())) {
      toast.error(t("account.fileTypeUnsupported"));
      return;
    }
    if (file.size > MAX_BANNER_FILE_BYTES) {
      toast.error(t("account.fileSizeLimit", { max: MAX_BANNER_FILE_MB }));
      return;
    }
    setUploading(true);
    try {
      const sig = await adminPromotionBannerService.generateUploadSignature();
      const asset = await uploadAssetToCloudinary(file, sig);
      setForm((f) => ({
        ...f,
        imageUrl: asset.url,
        imagePublicId: asset.publicId,
      }));
      toast.success(t("adminBanners.uploadSuccess"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  function submitForm() {
    if (!form.title.trim()) {
      toast.error(t("adminBanners.titleRequired"));
      return;
    }
    if (!form.imageUrl || !form.imagePublicId) {
      toast.error(t("adminBanners.imageRequired"));
      return;
    }
    const linkUrl = form.linkUrl.trim();
    const isInternalPath =
      linkUrl.startsWith("/") &&
      !linkUrl.startsWith("//") &&
      !linkUrl.includes("\\");
    if (linkUrl && !isInternalPath && !/^https?:\/\//i.test(linkUrl)) {
      toast.error(t("adminBanners.linkInvalid"));
      return;
    }
    const body = { ...form, linkUrl };
    if (editing) {
      updateMu.mutate({ bannerId: editing.bannerId, body });
    } else {
      createMu.mutate(body);
    }
  }

  function handleDragStart(
    event: DragEvent<HTMLTableRowElement>,
    index: number,
  ) {
    if (reorderMu.isPending) {
      event.preventDefault();
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, select, textarea")) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
    setDragIndex(index);
  }

  function handleDragOver(
    event: DragEvent<HTMLTableRowElement>,
    index: number,
  ) {
    if (dragIndex === null || reorderMu.isPending) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setOverIndex(index);
  }

  function handleDragEnd() {
    setDragIndex(null);
    setOverIndex(null);
  }

  function handleDrop(event: DragEvent<HTMLTableRowElement>, index: number) {
    event.preventDefault();
    if (dragIndex === null || dragIndex === index || reorderMu.isPending) {
      handleDragEnd();
      return;
    }
    const next = [...banners];
    const [moved] = next.splice(dragIndex, 1);
    if (!moved) {
      handleDragEnd();
      return;
    }
    next.splice(index, 0, moved);
    const ordered = next.map((banner, position) => ({
      ...banner,
      displayOrder: position + 1,
    }));
    qc.setQueryData(["admin-banners"], ordered);
    setDragIndex(null);
    setOverIndex(null);
    reorderMu.mutate(ordered);
  }

  const isMutating = createMu.isPending || updateMu.isPending;

  return (
    <div className="min-h-screen">
      <AdminHeader
        icon={ImageIcon}
        title={t("adminBanners.title")}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className={adminPrimaryClass}
          >
            {t("adminBanners.create")}
          </button>
        }
      />

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : banners.length === 0 ? (
        <AdminEmpty
          icon={ImageIcon}
          title={t("adminBanners.emptyTitle")}
          description={t("adminBanners.emptyDescription")}
          action={
            <button
              type="button"
              onClick={openCreate}
              className={adminPrimaryClass}
            >
              {t("adminBanners.create")}
            </button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-300">
            {t("adminBanners.dragHint")}
          </p>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("adminBanners.order")}</th>
                <th className={centerTh}>{t("adminBanners.banner")}</th>
                <th className={centerTh}>{t("adminBanners.linkColumn")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {banners.map((banner, index) => (
                <tr
                  key={banner.bannerId}
                  draggable={!reorderMu.isPending}
                  onDragStart={(event) => handleDragStart(event, index)}
                  onDragEnd={handleDragEnd}
                  className={`${adminRow} cursor-grab active:cursor-grabbing ${
                    dragIndex === index ? "opacity-40" : ""
                  } ${
                    overIndex === index && dragIndex !== index
                      ? "bg-purple-500/10"
                      : ""
                  }`}
                  onDragOver={(event) => handleDragOver(event, index)}
                  onDrop={(event) => handleDrop(event, index)}
                >
                  <td className={`${adminTd} text-center`}>
                    <span className="text-sm text-slate-400">#{index + 1}</span>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <div className="flex justify-center">
                      <div className="h-16 w-48 overflow-hidden rounded-lg border border-slate-600/60 bg-white/5">
                        <AppImage
                          src={banner.imageUrl}
                          alt={banner.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <p
                      className="mx-auto max-w-[220px] truncate text-sm text-slate-300"
                      title={banner.linkUrl ?? undefined}
                    >
                      {banner.linkUrl || "—"}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill tone={banner.active ? "success" : "neutral"}>
                      {banner.active
                        ? t("adminBanners.activeStatus")
                        : t("adminBanners.inactiveStatus")}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <div className="flex items-center justify-center gap-1">
                      <RowActionButton
                        icon={Edit2}
                        label={t("common.edit")}
                        onClick={() => openEdit(banner)}
                      />
                      <RowActionButton
                        icon={Trash2}
                        label={t("common.delete")}
                        tone="danger"
                        onClick={() => setDeleteId(banner.bannerId)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        </>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={
          editing ? t("adminBanners.editTitle") : t("adminBanners.createTitle")
        }
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t("adminBanners.fieldTitle")}
              <span className="ml-0.5 text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-gray-400 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 flex flex-wrap items-baseline gap-2 text-sm font-medium text-gray-700">
              <span>
                {t("adminBanners.image")}
                <span className="ml-0.5 text-red-500">*</span>
              </span>
              <span className="text-xs font-normal text-gray-500">
                {t("account.fileFormatNote")}
              </span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/jpg"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
                e.target.value = "";
              }}
            />
            {form.imageUrl ? (
              <>
                <div className="relative aspect-[1216/400] overflow-hidden rounded-lg border border-gray-400 bg-gray-100">
                  <AppImage
                    src={form.imageUrl}
                    alt="preview"
                    fill
                    sizes="(max-width: 768px) 100vw, 768px"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="admin"
                    onClick={() => fileInputRef.current?.click()}
                    loading={uploading}
                  >
                    {t("common.changeImage")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="admin"
                    onClick={() => setPreviewOpen(true)}
                  >
                    {t("adminBanners.previewButton")}
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-2 rounded-lg border border-dashed border-gray-400 p-3">
                <p className="text-xs text-gray-500">
                  {t("adminBanners.imageHelp")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="admin"
                  onClick={() => fileInputRef.current?.click()}
                  loading={uploading}
                >
                  {t("adminBanners.upload")}
                </Button>
              </div>
            )}
            <div className="mt-2 text-xs text-gray-400">
              <p>{t("account.fileSizeLimit", { max: MAX_BANNER_FILE_MB })}</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t("adminBanners.link")}
            </label>
            <input
              type="text"
              value={form.linkUrl}
              onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
              placeholder={t("adminBanners.linkPlaceholder")}
              className="w-full rounded-lg border border-gray-400 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              size="admin"
              variant="outline"
              onClick={closeModal}
              disabled={isMutating}
            >
              {t("common.cancel")}
            </Button>
            <Button
              size="admin"
              onClick={submitForm}
              loading={isMutating}
              className={adminPrimaryClass}
            >
              {editing ? t("common.save") : t("adminBanners.create")}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={previewOpen && !!form.imageUrl}
        onClose={() => setPreviewOpen(false)}
        title={t("adminBanners.previewTitle")}
        size="2xl"
      >
        {form.imageUrl && (
          <div className="relative aspect-[1216/400] w-full overflow-hidden rounded-lg bg-black">
            <AppImage
              src={form.imageUrl}
              alt={form.title}
              fill
              sizes="(max-width: 768px) 100vw, 1280px"
              className="h-full w-full object-cover"
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && deleteMu.mutate(deleteId)}
        title={t("adminBanners.deleteTitle")}
        buttonSize="admin"
        message={t("adminBanners.deleteMessage")}
        confirmLabel={t("common.delete")}
        variant="danger"
        loading={deleteMu.isPending}
      />
    </div>
  );
}

export default function AdminBannersPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminBannersInner />
    </AuthGuard>
  );
}
