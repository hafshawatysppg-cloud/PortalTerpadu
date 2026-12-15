import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Save,
  Download,
  Upload,
  ShieldAlert,
  Database,
  GitBranch,
  ExternalLink,
  CheckCircle,
  HelpCircle,
  Image as ImageIcon,
  RotateCcw,
  Link2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { PortalSettings } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { FirebaseSetupGuide } from '../../components/common/FirebaseSetupGuide';
import { getLocalDateInputValue } from '../../utils/realtimeDate';
import {
  compressImageByMaxWidthToJpeg,
  isSafeImageSrc,
} from '../../utils/imageCompression';
import {
  DEFAULT_DASHBOARD_BACKDROP,
  resolveDashboardBackdropSrc,
} from '../../utils/dashboardBackdrop';

export const PortalSettingsView: React.FC = () => {
  const { refreshSettings, token } = useAuth();
  const [activeTab, setActiveTab] = useState<'firebase' | 'general' | 'backup' | 'github'>('general');
  const [form, setForm] = useState<PortalSettings>({
    namaPortal: 'Portal Administrasi Terpadu',
    deskripsi: 'Single Entry Point Enterprise & Module Integration Gateway (e-Surat & Stock Opname)',
    logoUrl: '/badan-gizi-nasional-seeklogo.png',
    dashboardBackgroundUrl: '',
    theme: 'light',
    primaryColor: '#2563EB',
    smtpHost: 'smtp.instansi.go.id',
    smtpPort: 587,
    smtpUser: 'notifications@instansi.go.id',
    maintenanceMode: false,
    sessionTimeoutMinutes: 120,
    rateLimitPerMin: 100,
  });

  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isCompressingBg, setIsCompressingBg] = useState(false);
  const [compressedBgInfo, setCompressedBgInfo] = useState<string>('');
  const [previewLoadError, setPreviewLoadError] = useState(false);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  const showSuccess = (text: string) => {
    setErrorMessage('');
    setMessage(text);
    setTimeout(() => setMessage(''), 4000);
  };

  const showError = (text: string) => {
    setMessage('');
    setErrorMessage(text);
    setTimeout(() => setErrorMessage(''), 5000);
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/v1/settings');
      const data = await res.json();
      if (data.success && data.data) {
        setForm((prev) => ({
          ...prev,
          ...data.data,
          dashboardBackgroundUrl: data.data.dashboardBackgroundUrl || '',
        }));
        setPreviewLoadError(false);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const persistPortalSettings = async (payload: PortalSettings, successMsg: string) => {
    setIsSaving(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/v1/settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showError(data?.message || 'Gagal menyimpan pengaturan portal ke database.');
        return false;
      }

      if (data.data) {
        setForm((prev) => ({
          ...prev,
          ...data.data,
          dashboardBackgroundUrl: data.data.dashboardBackgroundUrl || '',
        }));
      }
      await refreshSettings();
      showSuccess(successMsg);
      return true;
    } catch (err) {
      console.error(err);
      showError('Terjadi kesalahan jaringan saat menyimpan pengaturan portal.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const bgUrlTrimmed = String(form.dashboardBackgroundUrl || '').trim();
    if (bgUrlTrimmed && !isSafeImageSrc(bgUrlTrimmed)) {
      showError('URL gambar latar belakang harus diawali https://, http://, /, atau unggahan gambar yang valid.');
      return;
    }
    await persistPortalSettings(
      { ...form, dashboardBackgroundUrl: bgUrlTrimmed },
      'Pengaturan Portal & Gambar Latar Belakang Dashboard berhasil disimpan!'
    );
  };

  const handleUploadDashboardBackground = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp');

    if (!allowedMime.includes(file.type) && !hasAllowedExt) {
      showError('Format gambar harus .jpg, .jpeg, .png, atau .webp.');
      if (bgFileInputRef.current) bgFileInputRef.current.value = '';
      return;
    }

    setIsCompressingBg(true);
    setErrorMessage('');
    try {
      const compressed = await compressImageByMaxWidthToJpeg(file, 1600, 0.8);
      setPreviewLoadError(false);
      setCompressedBgInfo(`Hasil kompresi otomatis (maks. 1600px, q 0.8): ~${compressed.sizeKb} KB`);
      const nextPayload: PortalSettings = {
        ...form,
        dashboardBackgroundUrl: compressed.dataUrl,
      };
      setForm(nextPayload);
      await persistPortalSettings(
        nextPayload,
        `Gambar latar belakang berhasil dikompresi (~${compressed.sizeKb} KB) & disimpan ke database MySQL!`
      );
    } catch (err: any) {
      showError(err?.message || 'Gagal memproses file gambar latar belakang.');
    } finally {
      setIsCompressingBg(false);
      if (bgFileInputRef.current) bgFileInputRef.current.value = '';
    }
  };

  const handleResetDashboardBackground = async () => {
    setCompressedBgInfo('');
    setPreviewLoadError(false);
    if (bgFileInputRef.current) bgFileInputRef.current.value = '';
    const nextPayload: PortalSettings = {
      ...form,
      dashboardBackgroundUrl: '',
    };
    setForm(nextPayload);
    await persistPortalSettings(
      nextPayload,
      'Gambar latar belakang Dashboard dikembalikan ke tampilan default sistem.'
    );
  };

  const handleBackupExport = async () => {
    try {
      const res = await fetch('/api/v1/settings/backup/export');
      const data = await res.json();
      if (data.success) {
        const jsonStr = JSON.stringify(data.data, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `backup-portal-terpadu-${getLocalDateInputValue()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error(err);
      showError('Gagal mengekspor cadangan sistem.');
    }
  };

  const handleRestoreImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result as string);
        const res = await fetch('/api/v1/settings/backup/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: parsed }),
        });
        const data = await res.json();
        if (data.success) {
          showSuccess('System Restore berhasil! Memuat ulang data terbaru...');
          setTimeout(() => window.location.reload(), 900);
        } else {
          showError(data?.message || 'Gagal memulihkan data sistem.');
        }
      } catch {
        showError('File backup JSON tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  const resolvedPreview = resolveDashboardBackdropSrc(form.dashboardBackgroundUrl);
  const previewImgSrc = previewLoadError ? DEFAULT_DASHBOARD_BACKDROP : resolvedPreview.src;

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-600" /> Konfigurasi Sistem & Database Portal Terpadu
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola koneksi database MySQL Hostinger, branding, latar belakang Dashboard, konfigurasi SMTP, dan backup snapshot.
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('firebase')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'firebase'
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-emerald-500" />
            <span>Database MySQL</span>
            <span className="px-1.5 py-0.2 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] rounded-full font-bold">Aktif</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'general'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Pengaturan Portal</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3 bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold rounded-lg flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold rounded-lg flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* TAB 1: DATABASE MYSQL SETUP */}
      {activeTab === 'firebase' && (
        <FirebaseSetupGuide isModal={false} />
      )}

      {/* TAB 2: GENERAL SETTINGS & PANELS */}
      {activeTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSave} className="lg:col-span-2 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs space-y-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2">
              Informasi Branding & Sistem
            </h3>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Nama Portal Terpadu</label>
              <input
                type="text"
                required
                value={form.namaPortal}
                onChange={(e) => setForm({ ...form, namaPortal: e.target.value })}
                className="w-full mt-1 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Deskripsi Sub-sistem</label>
              <input
                type="text"
                value={form.deskripsi}
                onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                className="w-full mt-1 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
              />
            </div>

            {/* Gambar Latar Belakang Dashboard */}
            <div className="p-4 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Gambar Latar Belakang Dashboard</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Unggah foto (`.jpg`, `.jpeg`, `.png`, `.webp`) atau masukkan URL gambar. File unggahan otomatis dikompresi maksimal lebar 1600px (kualitas 0.8).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetDashboardBackground}
                  disabled={isSaving || isCompressingBg}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset ke Default</span>
                </button>
              </div>

              {/* Pratinjau Langsung */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-semibold">Pratinjau Langsung Dashboard</span>
                  <span>
                    {previewLoadError
                      ? 'URL gagal dimuat · menampilkan fallback default'
                      : resolvedPreview.isCustom
                      ? compressedBgInfo || 'Menggunakan gambar latar kustom'
                      : 'Menggunakan gambar latar default sistem'}
                  </span>
                </div>

                <div className="relative aspect-video w-full max-h-56 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950">
                  <img
                    src={previewImgSrc}
                    alt="Pratinjau latar belakang Dashboard"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewLoadError(true)}
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-slate-900/45 via-slate-900/30 to-slate-950/55 dark:from-slate-950/80 dark:via-slate-950/70 dark:to-slate-950/88" />
                  <div className="absolute inset-0 p-4 flex flex-col justify-between">
                    <div className="bg-white/92 dark:bg-slate-900/90 backdrop-blur-md border border-white/70 dark:border-slate-700/80 rounded-xl p-3 shadow-md max-w-md">
                      <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        SPPG Hafshawaty · Portal Layanan Terpadu
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        Selamat Datang di Portal Terpadu SPPG
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                        Tampilan overlay menjaga teks & kartu tetap kontras dan jelas dibaca.
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Upload & URL Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                    Unggah File Gambar
                  </label>
                  <label className="w-full py-2.5 px-3 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 border border-dashed border-emerald-400 dark:border-emerald-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition">
                    {isCompressingBg ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                        <span>Mengompresi &amp; Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-emerald-600" />
                        <span>Pilih File (.jpg, .png, .webp)</span>
                      </>
                    )}
                    <input
                      ref={bgFileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleUploadDashboardBackground}
                      disabled={isCompressingBg || isSaving}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Atau Masukkan URL Gambar</span>
                  </label>
                  <input
                    type="text"
                    placeholder="https://contoh.com/background-sppg.jpg"
                    value={
                      String(form.dashboardBackgroundUrl || '').startsWith('data:image/')
                        ? ''
                        : form.dashboardBackgroundUrl || ''
                    }
                    onChange={(e) => {
                      setCompressedBgInfo('');
                      setPreviewLoadError(false);
                      setForm({ ...form, dashboardBackgroundUrl: e.target.value });
                    }}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                  {String(form.dashboardBackgroundUrl || '').startsWith('data:image/') && (
                    <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                      Saat ini memakai file gambar unggahan (ketik URL di atas jika ingin mengganti dengan URL).
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">SMTP Host Server</label>
                <input
                  type="text"
                  value={form.smtpHost}
                  onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                  className="w-full mt-1 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">SMTP Port</label>
                <input
                  type="number"
                  value={form.smtpPort}
                  onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) })}
                  className="w-full mt-1 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600" /> Mode Perawatan (Maintenance Mode)
                </div>
                <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                  Jika diaktifkan, hanya Super Admin yang dapat mengakses portal. Modul lain akan dikunci sementara.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.maintenanceMode}
                onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
                className="w-5 h-5 text-amber-600 rounded cursor-pointer"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSaving || isCompressingBg}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Simpan Perubahan Pengaturan</span>
              </button>
            </div>
          </form>

          {/* Backup & Restore Panel */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
              <Database className="w-4 h-4 text-purple-600" /> Backup &amp; Restore System
            </h3>

            <p className="text-xs text-slate-500">
              Cadangkan atau pulihkan seluruh snapshot database (Users, Menus, Master Data, e-Surat, Stock) dalam bentuk file JSON.
            </p>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={handleBackupExport}
                className="w-full py-2.5 px-3 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-lg transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Unduh Backup JSON Snapshot
              </button>

              <label className="w-full py-2.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-2 cursor-pointer border border-slate-200 dark:border-slate-700">
                <Upload className="w-4 h-4" /> Restore Data dari JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={handleRestoreImport}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* GitHub Integration Guidance Panel */}
          <div className="lg:col-span-3 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-slate-900 dark:text-white" /> Konfigurasi Integrasi &amp; Otorisasi GitHub (github.com)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* OAuth Callback URL Configuration */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-500" /> GitHub OAuth Callback Redirect URIs
                </div>
                <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                  Daftarkan callback URL berikut pada OAuth App di GitHub (<strong>https://github.com/settings/developers</strong>):
                </p>

                <div className="space-y-1.5 font-mono text-[10px]">
                  <div className="p-2 bg-slate-100 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                    <div className="text-[9px] font-sans text-slate-400 font-bold">Active Current Host Redirect URI:</div>
                    <div className="select-all break-all text-emerald-600 dark:text-emerald-400 font-bold">
                      {window.location.origin}/api/v1/auth/github/callback
                    </div>
                  </div>

                  <div className="p-2 bg-slate-100 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                    <div className="text-[9px] font-sans text-slate-400 font-bold">Production Hostinger Redirect URI:</div>
                    <div className="select-all break-all text-indigo-600 dark:text-indigo-400 font-bold">
                      https://sppg-hafshawaty1.com/api/v1/auth/github/callback
                    </div>
                  </div>

                  <div className="p-2 bg-slate-100 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                    <div className="text-[9px] font-sans text-slate-400 font-bold">Local Development Redirect URI:</div>
                    <div className="select-all break-all text-blue-600 dark:text-blue-400 font-bold">
                      http://localhost:3000/api/v1/auth/github/callback
                    </div>
                  </div>
                </div>

                <div className="pt-1 text-[11px] text-slate-500">
                  Variabel Lingkungan di <code>.env.example</code>:
                  <div className="font-mono text-[10px] bg-slate-900 text-amber-300 p-2 rounded mt-1">
                    GITHUB_CLIENT_ID=your_github_client_id<br />
                    GITHUB_CLIENT_SECRET=your_github_client_secret
                  </div>
                </div>
              </div>

              {/* GitHub Auto-Deploy Guidance */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-blue-500" /> Auto-Deploy GitHub &amp; Hostinger Node.js
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                  Untuk menyinkronkan repositori GitHub dengan layanan Node.js Web App di Hostinger:
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-400 text-[11px]">
                  <li>Hubungkan repositori GitHub ke panel Hostinger Node.js Web App.</li>
                  <li>Atur Build Command ke <code>npm run build</code> dan Entry File ke <code>server.js</code>.</li>
                  <li>Isi variabel environment di panel Hostinger sesuai <code>.env.example</code>.</li>
                </ol>

                <div className="pt-3">
                  <a
                    href="https://github.com/settings/developers"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-[11px] transition"
                  >
                    <ExternalLink className="w-3 h-3 text-amber-400" /> Buka GitHub Developer Settings
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
