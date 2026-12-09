"use client";

import { useState, useMemo } from "react";
import {
  FolderTree,
  Edit2,
  Trash2,
  ChevronRight,
  ChevronDown,
  Loader2,
  Move,
  Tags,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button, Modal, Input, Select, ConfirmDialog } from "@/shared/ui";
import {
  AdminEmpty,
  AdminHeader,
  AdminPill,
  adminPrimaryClass,
} from "@/features/admin";
import AuthGuard from "@/components/auth/AuthGuard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { categoryService } from "@/lib/services";
import { getErrorMessage } from "@/shared/lib/errors";
import type { CategoryTreeNode } from "@/types";
import { useAuthStore } from "@/stores/auth.store";
import { useTranslation } from "@/hooks";
import { hasRole } from "@/shared/lib/role-utils";
import { CategoryAttributesModal } from "@/features/admin/components/categories/CategoryAttributesModal";

interface CategoryFormData {
  name: string;
  nameEn: string;
  parentId: string | null;
  active: boolean;
}

function toSlug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

interface CategoryOption {
  id: string;
  name: string;
  level: number;
}

function flattenCategoryTree(
  nodes: CategoryTreeNode[],
  level = 0,
  options: CategoryOption[] = [],
): CategoryOption[] {
  for (const node of nodes) {
    options.push({
      id: node.category.categoryId,
      name: node.category.name,
      level,
    });
    flattenCategoryTree(node.children ?? [], level + 1, options);
  }
  return options;
}

function findCategoryNode(
  nodes: CategoryTreeNode[],
  categoryId: string,
): CategoryTreeNode | null {
  for (const node of nodes) {
    if (node.category.categoryId === categoryId) return node;
    const found = findCategoryNode(node.children ?? [], categoryId);
    if (found) return found;
  }
  return null;
}

function collectCategoryIds(node: CategoryTreeNode, ids: string[] = []) {
  ids.push(node.category.categoryId);
  for (const child of node.children ?? []) {
    collectCategoryIds(child, ids);
  }
  return ids;
}

function CategoryTreeItem({
  node,
  level = 0,
  onEdit,
  onDelete,
  onMove,
  onAttributes,
  canDelete,
}: {
  node: CategoryTreeNode;
  level?: number;
  onEdit: (cat: CategoryTreeNode["category"]) => void;
  onDelete: (id: string) => void;
  onMove: (cat: CategoryTreeNode["category"]) => void;
  onAttributes: (cat: CategoryTreeNode["category"]) => void;
  canDelete: boolean;
}) {
  const { t, locale } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const hasChildren = node.children && node.children.length > 0;
  const englishName =
    node.category.translations?.["en-US"] ?? node.category.translations?.en;
  const primaryName =
    locale === "en" && englishName ? englishName : node.category.name;
  const secondaryName = locale === "en" ? node.category.name : englishName;

  return (
    <div>
      <div
        style={{ marginLeft: level * 24 }}
        className="group flex items-center justify-between rounded-xl p-3 transition-colors hover:bg-white/[0.05]"
      >
        <div className="flex flex-1 items-center gap-2">
          {hasChildren ? (
            <button
              onClick={() => setExpanded(!expanded)}
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              {expanded ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </button>
          ) : (
            <div className="w-6" />
          )}
          <FolderTree size={16} className="text-purple-300" />
          <span className="text-sm font-medium text-white">{primaryName}</span>
          {secondaryName && (
            <span className="text-xs text-slate-400">{secondaryName}</span>
          )}
          {!node.category.active && (
            <AdminPill tone="warning" className="text-xs">
              {t("common.inactive")}
            </AdminPill>
          )}
        </div>
        <div className="flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100">
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onAttributes(node.category)}
              title={t("adminCategories.attributes")}
              aria-label={t("adminCategories.attributes")}
            >
              <Tags size={14} className="text-sky-300" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(node.category)}
          >
            <Edit2 size={14} className="text-slate-300" />
          </Button>
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMove(node.category)}
            >
              <Move size={14} className="text-purple-300" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(node.category.categoryId)}
            >
              <Trash2 size={14} className="text-rose-300" />
            </Button>
          )}
        </div>
      </div>
      {expanded && hasChildren && (
        <div>
          {node.children.map((child) => (
            <CategoryTreeItem
              key={child.category.categoryId}
              node={child}
              level={level + 1}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onAttributes={onAttributes}
              canDelete={canDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AdminCategoriesInner() {
  const { t } = useTranslation();
  const userRoles = useAuthStore((s) => s.user?.roles ?? []);
  const canManageCategoryStructure = hasRole(userRoles, "SYSTEM_ADMIN");
  const qc = useQueryClient();
  const { data: tree, isLoading: loading } = useQuery({
    queryKey: qk.categoriesTree,
    queryFn: () => categoryService.treeAdmin(),
  });
  const refetch = () => qc.invalidateQueries({ queryKey: qk.categoriesTree });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [formData, setFormData] = useState<CategoryFormData>({
    name: "",
    nameEn: "",
    parentId: null,
    active: true,
  });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<
    CategoryTreeNode["category"] | null
  >(null);
  const [attributesTarget, setAttributesTarget] = useState<
    CategoryTreeNode["category"] | null
  >(null);
  const [newParentId, setNewParentId] = useState("");

  const moveOptions = useMemo(() => {
    if (!tree || !moveTarget) return [];
    const node = findCategoryNode(tree, moveTarget.categoryId);
    const blocked = new Set(
      node ? collectCategoryIds(node) : [moveTarget.categoryId],
    );
    return flattenCategoryTree(tree).filter(
      (option) => !blocked.has(option.id),
    );
  }, [tree, moveTarget]);
  const moveUnchanged = moveTarget
    ? newParentId === (moveTarget.parentId ?? "")
    : true;

  async function handleMove() {
    if (!moveTarget) return;
    setSaving(true);
    try {
      await categoryService.move(moveTarget.categoryId, {
        newParentId: newParentId.trim(),
      });
      toast.success(t("adminCategories.moveSuccess"));
      setMoveTarget(null);
      setNewParentId("");
      void refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function handleOpenMove(cat: CategoryTreeNode["category"]) {
    setMoveTarget(cat);
    setNewParentId(cat.parentId ?? "");
  }

  function handleCreate() {
    setEditing(null);
    setFormData({ name: "", nameEn: "", parentId: null, active: true });
    setModalOpen(true);
  }

  function handleEdit(cat: CategoryTreeNode["category"]) {
    setEditing(cat.categoryId);
    setFormData({
      name: cat.name,
      nameEn: cat.translations?.["en-US"] ?? cat.translations?.en ?? "",
      parentId: cat.parentId,
      active: cat.active,
    });
    setModalOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (editing) {
        await categoryService.update(editing, {
          name: formData.name,
          active: formData.active,
          translations: { "en-US": formData.nameEn.trim() },
        });
        toast.success(t("adminCategories.updateSuccess"));
      } else {
        await categoryService.create({
          name: formData.name,
          parentId: formData.parentId || undefined,
        });
        toast.success(t("adminCategories.createSuccess"));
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
      await categoryService.delete(id);
      toast.success(t("adminCategories.deleteSuccess"));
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
        icon={FolderTree}
        title={t("adminCategories.title")}
        actions={
          canManageCategoryStructure ? (
            <Button
              size="admin"
              className={adminPrimaryClass}
              onClick={handleCreate}
            >
              {t("adminCategories.create")}
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <div className="flex justify-center rounded-2xl border border-gray-500 bg-white/[0.04] p-12">
          <Loader2 className="animate-spin text-purple-300" size={28} />
        </div>
      ) : tree && tree.length > 0 ? (
        <div className="rounded-2xl border border-gray-500 bg-white/[0.04] p-4">
          {tree.map((node) => (
            <CategoryTreeItem
              key={node.category.categoryId}
              node={node}
              onEdit={handleEdit}
              onDelete={setDeleteId}
              onMove={handleOpenMove}
              onAttributes={setAttributesTarget}
              canDelete={canManageCategoryStructure}
            />
          ))}
        </div>
      ) : (
        <AdminEmpty
          icon={FolderTree}
          title={t("adminCategories.emptyTitle")}
          description={t("adminCategories.emptyDescription")}
          action={
            canManageCategoryStructure ? (
              <Button
                size="admin"
                className={adminPrimaryClass}
                onClick={handleCreate}
              >
                {t("adminCategories.create")}
              </Button>
            ) : undefined
          }
        />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing ? t("adminCategories.editTitle") : t("adminCategories.create")
        }
        size="md"
      >
        <div className="space-y-4">
          <Input
            label={t("adminCategories.nameVi")}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder={t("adminCategories.namePlaceholder")}
          />
          {editing && (
            <Input
              label={t("adminCategories.nameEn")}
              value={formData.nameEn}
              onChange={(e) =>
                setFormData({ ...formData, nameEn: e.target.value })
              }
              placeholder={t("adminCategories.nameEnPlaceholder")}
            />
          )}
          {!editing && (
            <p className="text-xs text-gray-500">
              {t("adminCategories.slugAuto")}:{" "}
              <span className="text-gray-700">
                {toSlug(formData.name) || "—"}
              </span>
            </p>
          )}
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

      <CategoryAttributesModal
        key={attributesTarget?.categoryId ?? "none"}
        category={attributesTarget}
        onClose={() => setAttributesTarget(null)}
      />

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && handleDelete(deleteId)}
        title={t("adminCategories.deleteTitle")}
        buttonSize="admin"
        message={t("adminCategories.deleteMessage")}
        confirmLabel={t("common.delete")}
        variant="danger"
        loading={saving}
      />

      <Modal
        isOpen={moveTarget !== null}
        onClose={() => {
          setMoveTarget(null);
          setNewParentId("");
        }}
        title={t("adminCategories.moveTitle")}
        size="md"
      >
        <div className="space-y-4">
          {moveTarget && (
            <p className="text-sm font-medium text-gray-900">
              {moveTarget.name}
            </p>
          )}
          <Select
            label={t("adminCategories.newParentId")}
            value={newParentId}
            onChange={setNewParentId}
            required
            options={[
              { value: "", label: t("adminCategories.rootOption") },
              ...moveOptions.map((option) => ({
                value: option.id,
                label: `${"\u00A0\u00A0".repeat(option.level)}${option.name}`,
              })),
            ]}
          />
          <p className="text-xs text-slate-400">
            {t("adminCategories.parentHelp")}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              size="admin"
              variant="outline"
              onClick={() => {
                setMoveTarget(null);
                setNewParentId("");
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button
              size="admin"
              onClick={handleMove}
              loading={saving}
              disabled={moveUnchanged}
              className={adminPrimaryClass}
            >
              {t("adminCategories.move")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminCategoriesPage() {
  return (
    <AuthGuard requiredRoles={["SYSTEM_ADMIN", "CS_ADMIN"]}>
      <AdminCategoriesInner />
    </AuthGuard>
  );
}
