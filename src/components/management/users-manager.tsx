"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, Eye, EyeOff, Pencil, Plus, Trash2, Users } from "lucide-react";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { useAuth } from "@/hooks/use-auth";
import {
  divisionsService,
  stationsService,
  usersService,
} from "@/services/api.service";
import type {
  DivisionRecord,
  ManagedUserRecord,
  UserRole,
} from "@/types/coachguide";
import type { StationConfig } from "@/types/legacy-board";

type CreatableRole = Exclude<UserRole, "SUPER_ADMIN">;

export function UsersManager() {
  const { user: actor } = useAuth();
  const isSuper = actor?.role === "SUPER_ADMIN";

  const [users, setUsers] = React.useState<ManagedUserRecord[]>([]);
  const [divisions, setDivisions] = React.useState<DivisionRecord[]>([]);
  const [stations, setStations] = React.useState<StationConfig[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [pageError, setPageError] = React.useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<ManagedUserRecord | null>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [role, setRole] = React.useState<CreatableRole>(
    isSuper ? "DIVISIONAL_ADMIN" : "STATION_ADMIN"
  );
  const [divisionId, setDivisionId] = React.useState("");
  const [stationCode, setStationCode] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!isSuper) {
      setRole("STATION_ADMIN");
    }
  }, [isSuper]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, dRes, sRes] = await Promise.all([
        usersService.list(),
        divisionsService.list().catch(() => ({ divisions: [] as DivisionRecord[] })),
        stationsService.list().catch(() => ({ stations: [] as StationConfig[] })),
      ]);
      setUsers(uRes.users);
      setDivisions(dRes.divisions);
      setStations(sRes.stations);
      if (dRes.divisions.length > 0) {
        setDivisionId((prev) => prev || dRes.divisions[0].id);
      }
      if (sRes.stations.length > 0) {
        setStationCode((prev) => prev || sRes.stations[0].stationCode);
      }
      setPageError(null);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openModal = () => {
    setEditingUser(null);
    setModalError(null);
    setName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setRole(isSuper ? "DIVISIONAL_ADMIN" : "STATION_ADMIN");
    if (divisions.length > 0) setDivisionId(divisions[0].id);
    if (stations.length > 0) setStationCode(stations[0].stationCode);
    setShowCreateModal(true);
  };

  const openEditModal = (target: ManagedUserRecord) => {
    setEditingUser(target);
    setModalError(null);
    setName(target.name);
    setEmail(target.email);
    setPassword("");
    setShowPassword(false);
    const nextRole: CreatableRole =
      target.role === "DIVISIONAL_ADMIN" ? "DIVISIONAL_ADMIN" : "STATION_ADMIN";
    setRole(isSuper ? nextRole : "STATION_ADMIN");
    setDivisionId(target.divisionId || divisions[0]?.id || "");
    setStationCode(target.stationCode || stations[0]?.stationCode || "");
    setShowCreateModal(true);
  };

  const effectiveRole: CreatableRole = isSuper ? role : "STATION_ADMIN";

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      if (editingUser) {
        await usersService.update(editingUser.id, {
          name,
          email,
          ...(password.trim() ? { password } : {}),
          role: effectiveRole,
          divisionId:
            effectiveRole === "DIVISIONAL_ADMIN"
              ? divisionId
              : actor?.divisionId ?? editingUser.divisionId ?? null,
          stationCode: effectiveRole === "STATION_ADMIN" ? stationCode : null,
        });
      } else {
        await usersService.create({
          name,
          email,
          password,
          role: effectiveRole,
          divisionId:
            effectiveRole === "DIVISIONAL_ADMIN"
              ? divisionId
              : actor?.divisionId ?? null,
          stationCode: effectiveRole === "STATION_ADMIN" ? stationCode : null,
        });
      }
      setShowCreateModal(false);
      setEditingUser(null);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : editingUser
            ? "Could not update user"
            : "Could not create user"
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (target: ManagedUserRecord) => {
    try {
      await usersService.update(target.id, { isActive: !target.isActive });
      await load();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleDelete = async (target: ManagedUserRecord) => {
    if (!window.confirm(`Delete user ${target.name} (${target.email})?`)) return;
    try {
      await usersService.remove(target.id);
      await load();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const canSubmit =
    effectiveRole === "DIVISIONAL_ADMIN"
      ? divisions.length > 0 && Boolean(divisionId)
      : stations.length > 0 && Boolean(stationCode);

  return (
    <div className="space-y-5">
      {pageError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      <SectionCard
        title={`Admin Accounts (${users.length})`}
        icon={Users}
        headerAction={
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs cursor-pointer transition"
          >
            <Plus className="size-3.5" />
            <span>{isSuper ? "Create Admin User" : "Create Station Admin"}</span>
          </button>
        }
      >
        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Loading accounts...</p>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No admin accounts created yet"
            description="Click 'Create Admin User' above to create a Divisional Admin or Station Admin."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Name</th>
                  <th className="px-4 py-2.5 font-semibold">Email</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                  <th className="px-4 py-2.5 font-semibold">Assigned Scope</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.name}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {u.role === "DIVISIONAL_ADMIN" ? "Divisional Admin" : "Station Admin"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {u.role === "DIVISIONAL_ADMIN"
                        ? `${u.divisionName || "Division"} (${u.divisionCode || "—"})`
                        : `${u.stationName || u.stationCode || "—"} (${u.stationCode || "—"})`}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void toggleActive(u)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                          u.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {u.isActive ? "Active" : "Disabled"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                        >
                          <Pencil className="size-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(u)}
                          aria-label={`Delete ${u.name}`}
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

      {/* Proper Modal Form for Creating / Editing Divisional or Station Admin */}
      <FormModal
        open={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingUser(null);
        }}
        title={
          editingUser
            ? "Edit Admin User"
            : isSuper
              ? "Create Admin User"
              : "Create Station Admin"
        }
        subtitle={
          editingUser
            ? `Update account details or scope for ${editingUser.name}.`
            : isSuper
              ? "Assign role and division/station scope."
              : `Scoped to ${actor?.divisionName || actor?.divisionCode || "your division"}.`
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
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                name="admin_full_name_new"
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Sharma"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                name="admin_email_new"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. bsp.admin@coachguide.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {editingUser ? "New Password (Optional)" : "Password"}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required={!editingUser}
                  minLength={editingUser ? undefined : 8}
                  name="admin_password_new"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    editingUser ? "Leave blank to keep current password" : "Minimum 8 characters"
                  }
                  className="w-full rounded-lg border border-slate-300 pl-3 pr-10 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Role
              </label>
              {isSuper ? (
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as CreatableRole)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                >
                  <option value="DIVISIONAL_ADMIN">Divisional Admin</option>
                  <option value="STATION_ADMIN">Station Admin</option>
                </select>
              ) : (
                <input
                  type="text"
                  disabled
                  value="Station Admin"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
                />
              )}
            </div>

            <div>
              {effectiveRole === "DIVISIONAL_ADMIN" ? (
                <>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Division
                  </label>
                  {divisions.length === 0 ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      No divisions yet.{" "}
                      <Link
                        href="/divisions"
                        className="font-semibold underline"
                        onClick={() => setShowCreateModal(false)}
                      >
                        Add a division
                      </Link>
                    </div>
                  ) : (
                    <select
                      required
                      value={divisionId}
                      onChange={(e) => setDivisionId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                    >
                      {divisions.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code}) · {d.zoneCode}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              ) : (
                <>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Station
                  </label>
                  {stations.length === 0 ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      No stations yet.{" "}
                      <Link
                        href={isSuper ? "/stations" : "/divisional/stations"}
                        className="font-semibold underline"
                        onClick={() => setShowCreateModal(false)}
                      >
                        Add a station
                      </Link>
                    </div>
                  ) : (
                    <select
                      required
                      value={stationCode}
                      onChange={(e) => setStationCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                    >
                      {stations.map((s) => (
                        <option key={s.stationCode} value={s.stationCode}>
                          {s.stationName} ({s.stationCode}) · {s.division}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                setShowCreateModal(false);
                setEditingUser(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !canSubmit}
              className="rounded-lg bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {saving
                ? editingUser
                  ? "Saving..."
                  : "Creating..."
                : editingUser
                  ? "Save Changes"
                  : "Create Account"}
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
