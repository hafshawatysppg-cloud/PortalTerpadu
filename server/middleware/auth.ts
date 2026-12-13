import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../services/store';

export interface AuthenticatedUser {
  id: string;
  uid?: string;
  email?: string;
  nama?: string;
  username?: string;
  role?: string;
  [key: string]: any;
}

export interface DistribusiOfficerPayload {
  type: 'distribusi_petugas';
  id: string;
  idPetugas: string;
  nama: string;
  jabatan?: string;
  divisi?: string;
  [key: string]: any;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export interface DistribusiAuthRequest extends AuthRequest {
  distribusiOfficer?: DistribusiOfficerPayload;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty token' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
    if ((decoded as any)?.type === 'distribusi_petugas') {
      return res.status(401).json({ error: 'Unauthorized: Token distribusi tidak berlaku untuk rute admin' });
    }
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const requireDistribusiAccess = async (
  req: DistribusiAuthRequest,
  res: Response,
  next: NextFunction
) => {
  // Prioritaskan x-distribusi-token agar pat_sso_token kadaluwarsa di localStorage tidak memicu false 401
  const rawDistribusiHeader = req.headers['x-distribusi-token'];
  const distribusiToken =
    typeof rawDistribusiHeader === 'string' ? rawDistribusiHeader.trim() : '';

  if (distribusiToken) {
    try {
      const decoded = jwt.verify(distribusiToken, JWT_SECRET) as DistribusiOfficerPayload;
      if (decoded?.type === 'distribusi_petugas' && decoded.idPetugas) {
        req.distribusiOfficer = decoded;
        return next();
      }
    } catch {
      // Lanjut memeriksa Authorization header bila x-distribusi-token tidak valid
    }
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.split('Bearer ')[1]?.trim();
    if (bearerToken) {
      try {
        const decoded = jwt.verify(bearerToken, JWT_SECRET) as any;
        if (decoded?.type === 'distribusi_petugas' && decoded.idPetugas) {
          req.distribusiOfficer = decoded as DistribusiOfficerPayload;
          return next();
        }
        const normalizedRole = String(decoded?.role || '').trim();
        const isFullAdmin =
          normalizedRole === 'Admin Penuh' || normalizedRole === 'Super Admin';
        if (decoded && (decoded.id || decoded.uid || decoded.role) && isFullAdmin) {
          req.user = decoded as AuthenticatedUser;
          return next();
        }
      } catch {
        // Token tidak valid
      }
    }
  }

  return res.status(401).json({
    success: false,
    error: 'Unauthorized: Akses modul Laporan Distribusi memerlukan verifikasi ID Petugas atau sesi Admin Penuh',
    message: 'Silakan masuk menggunakan ID Petugas aktif atau sesi Admin Penuh terlebih dahulu.',
  });
};
