import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  Check,
  Lock,
  Save,
  CheckSquare,
  Square,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Layers,
  KeyRound,
} from 'lucide-react';
import { RolePermission, UserRole } from '../../types';
import { Badge } from '../../components/common/Badge';
import { useAuth } from '../../context/AuthContext';
import { getAuthHeaders } from '../../lib/authHeaders';
import { safeParseJson } from '../../lib/safeJson';
import {
  MODULE_PERMISSION_LIST,
  ACTION_PERMISSION_LIST,
  ModuleAccessKey,
  normalizeRolePermission,
  getDefaultModulesForRole,
} from '../../utils/rolePermissions';

const MODULE_GROUPS: Array<
  'Operasional Inti' | 'Logistik & Distribusi' | 'Keuangan & Pengadaan' | 'Administrasi & Sistem'
> = [
  'Operasional Inti',
  'Logistik & Distribusi',
  'Keuangan & Pengadaan',
  'Administrasi & Sistem',
];

export const RolePermissionView: React.FC = () => {
  const { user, roles: contextRoles, refreshRoles } = useAuth();
  const [roles, setRoles] = useState<RolePermission[]>([]);
  const [selectedRoleName, setSelectedRoleName] = useState<UserRole>('Staff Kantor');
  const [draftRole, setDraftRole] = useState<RolePermission | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canManageRoles =
    user?.role === 'Admin Penuh' || user?.role === 'Super Admin' || user?.role === 'Admin';

  const loadRoles = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/roles');
      const d = await safeParseJson<{ success?: boolean; data?: RolePermission[] }>(res);
      if (d?.success && Array.isArray(d.data)) {
        const normalized = d.data.map((r) => normalizeRolePermission(r));
        setRoles(normalized);
      }
    } catch (err) {
      console.error('Failed to load roles', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadRoles();
  }, []);

  useEffect(() => {
    if (roles.length === 0 && contextRoles.length > 0) {
      setRoles(contextRoles.map((r) => normalizeRolePermission(r)));
      setIsLoading(false);
    }
  }, [contextRoles, roles.length]);

  useEffect(() => {
    if (roles.length === 0) return;
    const found = roles.find((r) => r.role === selectedRoleName) || roles[0];
    if (found) {
      if (found.role !== selectedRoleName) {
        setSelectedRoleName(found.role);
      }
      setDraftRole(normalizeRolePermission(found));
    }
  }, [roles, selectedRoleName]);

  const savedCurrentRole = useMemo(
    () => roles.find((r) => r.role === selectedRoleName) || null,
    [roles, selectedRoleName]
  );

  const hasUnsavedChanges = useMemo(() => {
    if (!draftRole || !savedCurrentRole) return false;
    return JSON.stringify(draftRole) !== JSON.stringify(savedCurrentRole);
  }, [draftRole, savedCurrentRole]);

  const handleToggleModule = (key: ModuleAccessKey) => {
    if (!draftRole || !canManageRoles) return;
    if (draftRole.role === 'Admin Penuh' && (key === 'userManagement' || key === 'dashboard')) {
      return;
    }
    setFeedback(null);
    setDraftRole((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        modulesAccess: {
          ...prev.modulesAccess,
          [key]: !prev.modulesAccess[key],
        },
      };
    });
  };

  const handleToggleAction = (key: keyof RolePermission['actions']) => {
    if (!draftRole || !canManageRoles) return;
    if (draftRole.role === 'Admin Penuh') return;
    setFeedback(null);
    setDraftRole((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        actions: {
          ...prev.actions,
          [key]: !prev.actions[key],
        },
      };
    });
  };

  const handleSelectAllModules = (enabled: boolean) => {
    if (!draftRole || !canManageRoles) return;
    setFeedback(null);
    setDraftRole((prev) => {
      if (!prev) return prev;
      const nextModules = { ...prev.modulesAccess };
      MODULE_PERMISSION_LIST.forEach((m) => {
        if (prev.role === 'Admin Penuh' && (m.key === 'userManagement' || m.key === 'dashboard')) {
          nextModules[m.key] = true;
        } else if (m.key === 'dashboard' && !enabled) {
          nextModules[m.key] = true;
        } else {
          nextModules[m.key] = enabled;
        }
      });
      return {
        ...prev,
        modulesAccess: nextModules,
      };
    });
  };

  const handleResetDefault = () => {
    if (!draftRole || !canManageRoles) return;
    setFeedback(null);
    setDraftRole((prev) => {
      if (!prev) return prev;
      return normalizeRolePermission({
        role: prev.role,
        description: prev.description,
        modulesAccess: getDefaultModulesForRole(prev.role),
      });
    });
  };

  const handleSaveRole = async () => {
    if (!draftRole || !canManageRoles) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/roles/${encodeURIComponent(draftRole.role)}`, {
        method: 'PUT',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          description: draftRole.description,
          modulesAccess: draftRole.modulesAccess,
          actions: draftRole.actions,
        }),
      });
      const json = await safeParseJson<{ success?: boolean; message?: string; data?: RolePermission }>(res);
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || 'Gagal menyimpan hak akses role.');
      }

      const updated = json.data ? normalizeRolePermission(json.data) : draftRole;
      setRoles((prev) => prev.map((r) => (r.role === updated.role ? updated : r)));
      setDraftRole(updated);
      await refreshRoles();
      setFeedback({
        type: 'success',
        text: `Hak akses role "${updated.role}" berhasil disimpan dan langsung diterapkan.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Terjadi kesalahan saat menyimpan hak akses.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const countEnabledModules = (roleItem: RolePermission): number => {
    return MODULE_PERMISSION_LIST.filter((m) => Boolean(roleItem.modulesAccess?.[m.key])).length;
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-600" /> Pengaturan Hak Akses Role (RBAC Manual)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pilih Role di bawah, centang menu/modul yang boleh diakses, lalu klik Simpan Hak Akses agar langsung aktif pada navigasi pengguna.
          </p>
        </div>
        {!canManageRoles && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>Hanya Admin Penuh yang dapat mengubah hak akses.</span>
          </div>
        )}
      </div>

      {/* Main Split Layout: Role Selector + Checkbox Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Role List */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span>Pilih Role ({roles.length})</span>
            <span className="text-[11px] font-medium normal-case text-slate-400">Klik untuk atur</span>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Memuat daftar role...</div>
          ) : (
            <div className="space-y-1.5">
              {roles.map((r) => {
                const isSelected = r.role === selectedRoleName;
                const enabledCount = countEnabledModules(r);
                return (
                  <button
                    key={r.role}
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setSelectedRoleName(r.role);
                    }}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-950 dark:text-indigo-100 shadow-2xs'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-1.5 truncate">
                        <Shield
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{r.role}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {enabledCount} dari {MODULE_PERMISSION_LIST.length} modul aktif
                      </div>
                    </div>
                    <Badge variant={isSelected ? 'primary' : 'default'}>
                      {enabledCount}/{MODULE_PERMISSION_LIST.length}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Interactive Checkbox Matrix */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 space-y-5">
          {!draftRole ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Pilih salah satu role di sebelah kiri untuk mengatur hak aksesnya.
            </div>
          ) : (
            <>
              {/* Role Header + Quick Actions */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Role: {draftRole.role}
                    </h3>
                    {hasUnsavedChanges && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        Belum Disimpan
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={draftRole.description}
                    disabled={!canManageRoles}
                    onChange={(e) =>
                      setDraftRole((prev) =>
                        prev ? { ...prev, description: e.target.value } : prev
                      )
                    }
                    placeholder="Deskripsi hak akses role..."
                    className="w-full mt-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                  />
                </div>

                {canManageRoles && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSelectAllModules(true)}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                      Centang Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAllModules(false)}
                      disabled={draftRole.role === 'Admin Penuh'}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Square className="w-3.5 h-3.5 text-slate-400" />
                      Hapus Semua
                    </button>
                    <button
                      type="button"
                      onClick={handleResetDefault}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                      Default
                    </button>
                  </div>
                )}
              </div>

              {/* Feedback Banner */}
              {feedback && (
                <div
                  className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* Grouped Module Checkboxes */}
              <div className="space-y-5">
                {MODULE_GROUPS.map((groupName) => {
                  const groupModules = MODULE_PERMISSION_LIST.filter((m) => m.group === groupName);
                  return (
                    <div key={groupName} className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{groupName}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {groupModules.map((mod) => {
                          const checked = Boolean(draftRole.modulesAccess[mod.key]);
                          const locked =
                            !canManageRoles ||
                            (draftRole.role === 'Admin Penuh' &&
                              (mod.key === 'userManagement' || mod.key === 'dashboard'));
                          return (
                            <label
                              key={mod.key}
                              className={`p-3 rounded-xl border flex items-start gap-3 transition-all select-none ${
                                locked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                              } ${
                                checked
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={locked}
                                onChange={() => handleToggleModule(mod.key)}
                                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                  <span>{mod.label}</span>
                                  {draftRole.role === 'Admin Penuh' &&
                                    (mod.key === 'userManagement' || mod.key === 'dashboard') && (
                                      <Lock className="w-3 h-3 text-slate-400" />
                                    )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                  {mod.description}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action Permissions Checkboxes */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Izin Aksi Operasional</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {ACTION_PERMISSION_LIST.map((act) => {
                    const checked = Boolean(draftRole.actions[act.key]);
                    const locked = !canManageRoles || draftRole.role === 'Admin Penuh';
                    return (
                      <label
                        key={act.key}
                        className={`px-3 py-2.5 rounded-xl border flex items-center gap-2 text-xs font-semibold transition-all select-none ${
                          locked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                        } ${
                          checked
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={() => handleToggleAction(act.key)}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span className="leading-tight">{act.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Save Footer */}
              {canManageRoles && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      Total {countEnabledModules(draftRole)} dari {MODULE_PERMISSION_LIST.length} modul dicentang untuk role <strong>{draftRole.role}</strong>.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveRole}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? 'Menyimpan...' : 'Simpan Hak Akses'}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
