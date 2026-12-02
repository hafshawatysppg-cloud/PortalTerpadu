import { Router, Request, Response } from 'express';
import { dbStore } from '../services/store';
import { syncSaveDoc } from '../services/syncService';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { normalizeRolePermission } from '../../src/utils/rolePermissions';
import { RolePermission, UserRole } from '../../src/types';

const router = Router();

// Get all roles & permissions matrix (normalized with all SPPG module flags)
router.get('/', (_req: Request, res: Response): void => {
  const normalized = (dbStore.roles || []).map((r) => normalizeRolePermission(r));
  res.json({ success: true, data: normalized });
});

// Update role permissions (Admin Penuh / Super Admin / Admin only)
router.put('/:roleName', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const callerRole = req.user?.role || '';
  if (!['Admin Penuh', 'Super Admin', 'Admin'].includes(callerRole)) {
    res.status(403).json({
      success: false,
      message: 'Hanya Admin Penuh yang dapat mengubah matriks hak akses role.',
    });
    return;
  }

  const rawRoleParam = decodeURIComponent(req.params.roleName || '').trim();
  const index = dbStore.roles.findIndex((r) => r.role === rawRoleParam);

  if (index === -1) {
    res.status(404).json({ success: false, message: 'Role tidak ditemukan.' });
    return;
  }

  const existing = normalizeRolePermission(dbStore.roles[index]);
  const body = (req.body || {}) as Partial<RolePermission>;

  const mergedCandidate: Partial<RolePermission> & { role: UserRole } = {
    role: existing.role,
    description: typeof body.description === 'string' && body.description.trim()
      ? body.description.trim().slice(0, 300)
      : existing.description,
    modulesAccess: {
      ...existing.modulesAccess,
      ...(body.modulesAccess && typeof body.modulesAccess === 'object'
        ? Object.fromEntries(
            Object.entries(body.modulesAccess).map(([k, v]) => [k, Boolean(v)])
          )
        : {}),
    },
    actions: {
      ...existing.actions,
      ...(body.actions && typeof body.actions === 'object'
        ? Object.fromEntries(
            Object.entries(body.actions).map(([k, v]) => [k, Boolean(v)])
          )
        : {}),
    },
  };

  const sanitized = normalizeRolePermission(mergedCandidate);
  dbStore.roles[index] = sanitized;

  await syncSaveDoc('roles', sanitized.role, sanitized, { name: req.user?.nama || callerRole });

  dbStore.addLog(
    'ADMIN',
    req.user?.nama || callerRole,
    'Manajemen Hak Akses',
    'Update Role Matrix',
    `Mengubah hak akses untuk role ${sanitized.role}`,
    req.ip
  );

  res.json({
    success: true,
    message: `Hak akses role ${sanitized.role} berhasil diperbarui.`,
    data: sanitized,
  });
});

export default router;
