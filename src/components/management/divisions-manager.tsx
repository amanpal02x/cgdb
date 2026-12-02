"use client";

import * as React from "react";
import { AlertCircle, Network, Pencil, Plus, Trash2 } from "lucide-react";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { divisionsService } from "@/services/api.service";
import type { DivisionRecord } from "@/types/coachguide";

export function DivisionsManager() {
  const [divisions, setDivisions] = React.useState<DivisionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [pageError, setPageError] = React.useState<string | null>(null);

  const [showModal, setShowModal] = React.useState(false);
  const [editingDivision, setEditingDivision] = React.useState<DivisionRecord | null>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [zoneCode, setZoneCode] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const { divisions: list } = await divisionsService.list();
      setDivisions(list);
      setPageError(null);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to load divisions");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openModal = () => {
    setEditingDivision(null);
    setCode("");
    setName("");
    setZoneCode("");
    setModalError(null);
    setShowModal(true);
  };

  const openEditModal = (div: DivisionRecord) => {
    setEditingDivision(div);
    setCode(div.code);
    setName(div.name);
    setZoneCode(div.zoneCode);
    setModalError(null);
    setShowModal(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      if (editingDivision) {
        await divisionsService.update(editingDivision.id, { code, name, zoneCode });
      } else {
        await divisionsService.create({ code, name, zoneCode });
      }
      setShowModal(false);
      setEditingDivision(null);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : editingDivision
            ? "Could not update division"
            : "Could not create division"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (div: DivisionRecord) => {
    if (!window.confirm(`Delete division ${div.name} (${div.code})?`)) return;
    try {
      await divisionsService.remove(div.id);
      await load();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-5">
      {pageError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      <SectionCard
        title={`Divisions (${divisions.length})`}
        icon={Network}
        headerAction={
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs cursor-pointer transition"
          >
            <Plus className="size-3.5" />
            <span>Add Division</span>
          </button>
        }
      >
        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Loading divisions...</p>
        ) : divisions.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No divisions created yet"
            description="Click 'Add Division' above to create a railway division (for example BSP, NGP, or R)."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Code</th>
                  <th className="px-4 py-2.5 font-semibold">Name</th>
                  <th className="px-4 py-2.5 font-semibold">Zone</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Stations</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {divisions.map((div) => (
                  <tr key={div.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#0A192F]">
                        {div.code}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{div.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{div.zoneCode}</td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex min-w-[2.25rem] items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                        {div.stationCount ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(div)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                        >
                          <Pencil className="size-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(div)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <FormModal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingDivision(null);
        }}
        title={editingDivision ? "Edit Division" : "Add New Division"}
        subtitle={
          editingDivision
            ? `Update division details for ${editingDivision.name} (${editingDivision.code}).`
            : "Create a railway division to group stations and Divisional Admins."
        }
      >
        <form onSubmit={handleCreate} autoComplete="off" className="p-5 space-y-4">
          {modalError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{modalError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Division Code
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Division code"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Zone Code
              </label>
              <input
                type="text"
                required
                value={zoneCode}
                onChange={(e) => setZoneCode(e.target.value.toUpperCase())}
                placeholder="Zone code"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Division Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Division name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                setShowModal(false);
                setEditingDivision(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {saving
                ? editingDivision
                  ? "Saving..."
                  : "Creating..."
                : editingDivision
                  ? "Save Changes"
                  : "Create Division"}
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
