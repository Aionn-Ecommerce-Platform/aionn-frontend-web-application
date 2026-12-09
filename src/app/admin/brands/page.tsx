"use client";

import { AppImage } from "@/shared/ui";

import { useState, useRef } from "react";
import { Award, Edit2, Trash2, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  Modal,
  Input,
  ConfirmDialog,
  Textarea,
  FilterDropdown,
  Pagination,
} from "@/shared/ui";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  AdminSearch,
  AdminTable,
  adminPrimaryClass,
  adminRow,
  adminTd,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { brandService, mediaService, uploadToCloudinary } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import type { Brand } from "@/types";
import { formatDateTime } from "@/shared/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { useTranslation, useDebounce } from "@/hooks";
import { hasRole } from "@/shared/lib/role-utils";

interface BrandFormData {
  name: string;
  logoUrl: string;
  description: string;
}

const centerTh =
  "whitespace-nowrap px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400";

function AdminBrandsInner() {
  const { t, locale } = useTranslation();
  const userRoles = useAuthStore((s) => s.user?.roles ?? []);
  const canManageBrandStructure = hasRole(userRoles, "SYSTEM_ADMIN");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "DELETED"
  >("ALL");
  const qc = useQueryClient();
  const { data, isLoading: loading } = useQuery({
    queryKey: ["brands", page, debouncedSearch.trim(), statusFilter],
    queryFn: () =>
      brandService.list(page, 20, {
        search: debouncedSearch.trim() || undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
      }),
  });
  const refetch = () => qc.invalidateQueries({ queryKey: ["brands"] });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [formData, setFormData] = useState<BrandFormData>({
    name: "",
    logoUrl: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const brands = data?.content || [];
  const totalPages = data?.totalElements
    ? Math.ceil(data.totalElements / data.size)
    : 1;

  function handleCreate() {
    setEditing(null);
    setFormData({ name: "", logoUrl: "", description: "" });
    setModalOpen(true);
  }

  function handleEdit(brand: Brand) {
    setEditing(brand.brandId);
    setFormData({
      name: brand.name,
      logoUrl: brand.logoUrl || "",
      description: brand.description || "",
    });
    setModalOpen(true);
  }

  async function handleLogoChange(file: File) {
    setUploadingLogo(true);
    try {
      const signature = await mediaService.generateAvatarSignature();
      const url = await uploadToCloudinary(file, signature);
      setFormData((prev) => ({ ...prev, logoUrl: url }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (editing) {
        await brandService.update(editing, formData);
        toast.success(t("adminBrands.updateSuccess"));
      } else {
        await brandService.create(formData);
        toast.success(t("adminBrands.createSuccess"));
      }
      setModalOpen(false);
      void refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setSaving(true);
    try {
      await brandService.delete(id, { reason: "Admin delete" });
      toast.success(t("adminBrands.deleteSuccess"));
      void refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
      setDeleteId(null);
    }
  }

  return (
    <div className="min-h-screen">
      <AdminHeader
        icon={Award}
        title={t("adminBrands.title")}
        actions={
          canManageBrandStructure ? (
            <Button
              size="admin"
              className={adminPrimaryClass}
              onClick={handleCreate}
            >
              {t("adminBrands.create")}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <AdminSearch
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(0);
            }}
            placeholder={t("adminBrands.searchPlaceholder")}
            fullWidth
          />
        </div>
        <FilterDropdown
          label={t("common.status")}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as "ALL" | "ACTIVE" | "DELETED");
            setPage(0);
          }}
          options={[
            { value: "ALL", label: t("common.all") },
            { value: "ACTIVE", label: t("statuses.brand.ACTIVE") },
            { value: "DELETED", label: t("statuses.brand.DELETED") },
          ]}
        />
      </div>

      {loading ? (
        <div className="flex justify-center rounded-2xl border border-slate-600/60 bg-white/[0.04] p-12">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : brands.length > 0 ? (
        <>
          <AdminTable>
            <thead>
              <tr className="border-b border-slate-500/60 bg-white/[0.03]">
                <th className={centerTh}>{t("adminBrands.brand")}</th>
                <th className={centerTh}>{t("common.status")}</th>
                <th className={centerTh}>{t("common.createdAt")}</th>
                <th className={centerTh}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {brands.map((brand) => (
                <tr key={brand.brandId} className={adminRow}>
                  <td className={adminTd}>
                    <div className="flex items-center gap-3">
                      {brand.logoUrl ? (
                        <AppImage
                          src={brand.logoUrl}
                          alt={brand.name}
                          className="h-10 w-10 rounded object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded">
                          <Award size={20} className="text-purple-300" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {brand.name}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">
                          {brand.description || "—"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <AdminPill
                      tone={brand.status === "ACTIVE" ? "success" : "neutral"}
                    >
                      {t(`statuses.brand.${brand.status}`)}
                    </AdminPill>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <p className="text-sm text-slate-300">
                      {formatDateTime(brand.createdAt, locale)}
                    </p>
                  </td>
                  <td className={`${adminTd} text-center`}>
                    <div className="inline-flex items-center justify-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEdit(brand)}
                      >
                        <Edit2 size={14} className="text-slate-300" />
                      </Button>
                      {canManageBrandStructure && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteId(brand.brandId)}
                        >
                          <Trash2 size={14} className="text-rose-300" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>

          <Pagination
            currentPage={page + 1}
            totalPages={totalPages}
            onPageChange={(nextPage) => setPage(nextPage - 1)}
          />
        </>
      ) : (
        <AdminEmpty
          icon={Award}
          title={t("adminBrands.emptyTitle")}
          description={t("adminBrands.emptyDescription")}
          action={
            canManageBrandStructure ? (
              <Button
                size="admin"
                className={adminPrimaryClass}
                onClick={handleCreate}
              >
                {t("adminBrands.create")}
              </Button>
            ) : undefined
          }
        />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("adminBrands.editTitle") : t("adminBrands.create")}
        size="md"
      >
        <div className="space-y-4">
          <Input
            label={t("adminBrands.name")}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder={t("adminBrands.namePlaceholder")}
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              {t("adminBrands.logo")}
            </label>
            <div className="mt-1 flex flex-col items-start gap-2">
              <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-gray-300 bg-gray-50 shadow-sm">
                {formData.logoUrl ? (
                  <AppImage
                    src={formData.logoUrl}
                    alt={formData.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Award size={28} className="text-gray-400" />
                )}
                {uploadingLogo && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Loader2 size={22} className="animate-spin text-white" />
                  </div>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/jpg"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleLogoChange(file);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                className="cursor-pointer text-sm font-medium text-brand underline underline-offset-2 transition-colors hover:text-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("common.changeImage")}
              </button>
            </div>
          </div>
          <Textarea
            label={t("common.description")}
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            placeholder={t("adminBrands.descriptionPlaceholder")}
            rows={3}
          />
          <Button
            size="admin"
            onClick={handleSave}
            className={`${adminPrimaryClass} w-full`}
            loading={saving}
          >
            {editing ? t("common.update") : t("common.create")}
          </Button>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && handleDelete(deleteId)}
        title={t("adminBrands.deleteTitle")}
        buttonSize="admin"
        message={t("adminBrands.deleteMessage")}
        confirmLabel={t("common.delete")}
        variant="danger"
        loading={saving}
      />
    </div>
  );
}

export default function AdminBrandsPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminBrandsInner />
    </AuthGuard>
  );
}
