import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { safeParseJson } from '../../lib/safeJson';

interface AttendanceVerifyStatus {
  tanggal: string;
  todayMasuk: boolean;
  todayMasukTime?: string | null;
  todayPulang: boolean;
  todayPulangTime?: string | null;
  carryOverMasukDate?: string | null;
  carryOverMasukTime?: string | null;
  isCompletedToday: boolean;
}

interface VerifiedOfficer {
  idPetugas: string;
  nama: string;
  jabatan: string;
  status: string;
  attendanceStatus?: AttendanceVerifyStatus;
}

interface TargetLokasiSppg {
  namaLokasi: string;
  latitude: number;
  longitude: number;
  radiusMeter: number;
}

interface AttendanceReceipt {
  id: string;
  idPetugas: string;
  namaPetugas: string;
  jabatan: string;
  tanggal: string;
  jamAbsen: string;
  jenisAbsen: 'MASUK' | 'PULANG';
  jarakMeter: number;
  statusLokasi: string;
}

function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export const AbsensiPetugasPublicCard: React.FC = () => {
  // 0. Modal Portal State (Dashboard displays a launcher button until clicked)
  const [isPortalOpen, setIsPortalOpen] = useState<boolean>(false);

  // 1. PIN Verification State (Privacy-preserving: no roster ever loaded publicly)
  const [pinCode, setPinCode] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedOfficer, setVerifiedOfficer] = useState<VerifiedOfficer | null>(null);
  const [jenisAbsen, setJenisAbsen] = useState<'MASUK' | 'PULANG'>('MASUK');

  // 2. Target SPPG & Real-time GPS State
  const [targetLokasi, setTargetLokasi] = useState<TargetLokasiSppg>({
    namaLokasi: 'SPPG Probolinggo Krejengan Temenggungan',
    latitude: -7.798934,
    longitude: 113.43521,
    radiusMeter: 15,
  });
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'ready' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // 3. Front Camera State (Circular frame -> 480px JPEG)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  // 4. Submission State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<AttendanceReceipt | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState((prev) => (prev === 'active' || prev === 'starting' ? 'idle' : prev));
  }, []);

  const fetchTargetLokasi = useCallback(async () => {
    try {
      const res = await fetch('/api/lokasi-sppg');
      const json = await safeParseJson<{ success?: boolean; data?: TargetLokasiSppg }>(res);
      if (res.ok && json?.success && json.data) {
        setTargetLokasi({
          namaLokasi: json.data.namaLokasi || 'SPPG Hafshawaty',
          latitude: Number(json.data.latitude),
          longitude: Number(json.data.longitude),
          radiusMeter: Number(json.data.radiusMeter) || 15,
        });
      }
    } catch {
      // Keep fallback target coordinates
    }
  }, []);

  const stopGpsTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startGpsTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Browser/perangkat tidak mendukung layanan lokasi GPS.');
      return;
    }

    setGpsStatus('locating');
    setGpsError(null);
    stopGpsTracking();

    const onPosition = (pos: GeolocationPosition) => {
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy || 0,
      });
      setGpsStatus('ready');
      setGpsError(null);
    };

    const onError = (err: GeolocationPositionError) => {
      setGpsStatus('error');
      if (err.code === err.PERMISSION_DENIED) {
        setGpsError('Izin akses GPS ditolak. Aktifkan izin lokasi di browser agar dapat absen.');
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        setGpsError('Sinyal GPS tidak tersedia. Pastikan GPS perangkat aktif di area terbuka.');
      } else {
        setGpsError('Waktu pencarian lokasi GPS habis. Tekan "Segarkan GPS" untuk mencoba lagi.');
      }
    };

    navigator.geolocation.getCurrentPosition(onPosition, onError, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });

    watchIdRef.current = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    });
  }, [stopGpsTracking]);

  useEffect(() => {
    void fetchTargetLokasi();
  }, [fetchTargetLokasi]);

  useEffect(() => {
    if (!isPortalOpen) {
      stopCamera();
      stopGpsTracking();
      return;
    }

    void fetchTargetLokasi();
    startGpsTracking();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPortalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
      stopGpsTracking();
    };
  }, [isPortalOpen, fetchTargetLokasi, startGpsTracking, stopCamera, stopGpsTracking]);

  const distanceMeters = useMemo(() => {
    if (!coords) return null;
    return calculateHaversineMeters(
      coords.lat,
      coords.lng,
      targetLokasi.latitude,
      targetLokasi.longitude
    );
  }, [coords, targetLokasi.latitude, targetLokasi.longitude]);

  const maxRadius = Math.max(5, Number(targetLokasi.radiusMeter) || 15);
  const isWithinRadius = distanceMeters !== null && distanceMeters <= maxRadius;

  const startFrontCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError('Kamera tidak didukung pada browser ini.');
      return;
    }

    stopCamera();
    setCameraError(null);
    setCameraState('starting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraState('active');

      // Attach stream cleanly once video ref mounts
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch (err: any) {
      setCameraState('error');
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Izinkan akses kamera depan di pengaturan browser.'
          : 'Kamera depan tidak dapat diakses. Pastikan tidak sedang dipakai aplikasi lain.'
      );
    }
  };

  useEffect(() => {
    if (cameraState === 'active' && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraState]);

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setCameraError('Kamera belum siap. Tunggu sebentar hingga gambar muncul.');
      return;
    }

    const srcW = video.videoWidth || 480;
    const srcH = video.videoHeight || 480;
    const cropSize = Math.min(srcW, srcH);
    const sx = Math.max(0, (srcW - cropSize) / 2);
    const sy = Math.max(0, (srcH - cropSize) / 2);
    const targetSize = Math.min(480, cropSize);

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror horizontally to match selfie view
    ctx.translate(targetSize, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, cropSize, cropSize, 0, 0, targetSize, targetSize);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setCapturedPhoto(dataUrl);
    setSubmitError(null);
    stopCamera();
  };

  const handleVerifyPin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = pinCode.trim().toUpperCase();
    if (!/^[A-Z]{2}\d{2}$/.test(clean)) {
      setVerifyError('Masukkan tepat 4 karakter ID Petugas (2 huruf + 2 angka, contoh: HF42).');
      return;
    }

    setVerifying(true);
    setVerifyError(null);
    setSubmitError(null);

    try {
      const res = await fetch('/api/petugas/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idPetugas: clean }),
      });
      const json = await safeParseJson<{ success?: boolean; message?: string; data?: VerifiedOfficer }>(res);

      if (res.ok && json?.success && json.data) {
        const statusInfo = json.data.attendanceStatus;
        setVerifiedOfficer(json.data);
        setPinCode(json.data.idPetugas);
        setVerifyError(null);
        if (statusInfo) {
          if ((statusInfo.todayMasuk || statusInfo.carryOverMasukDate) && !statusInfo.todayPulang) {
            setJenisAbsen('PULANG');
          } else if (!statusInfo.todayMasuk && !statusInfo.todayPulang) {
            setJenisAbsen('MASUK');
          }
        }
        // Auto start camera smoothly once ID is verified
        if (!capturedPhoto && cameraState !== 'active') {
          void startFrontCamera();
        }
      } else {
        setVerifiedOfficer(null);
        setVerifyError(json?.message || 'ID Petugas tidak ditemukan atau tidak aktif.');
      }
    } catch {
      setVerifiedOfficer(null);
      setVerifyError('Gagal terhubung ke server verifikasi ID Petugas.');
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmitAbsensi = async () => {
    if (!verifiedOfficer || !capturedPhoto || !coords || !isWithinRadius || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/absensi-petugas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_petugas: verifiedOfficer.idPetugas,
          jenis_absen: jenisAbsen,
          foto_wajah: capturedPhoto,
          latitude: coords.lat,
          longitude: coords.lng,
        }),
      });
      const json = await safeParseJson<{
        success?: boolean;
        message?: string;
        data?: AttendanceReceipt;
      }>(res);

      if (res.ok && json?.success && json.data) {
        setReceipt(json.data);
        setSubmitError(null);
        window.dispatchEvent(
          new CustomEvent('sppg-absensi-wajah-updated', {
            detail: { tanggal: json.data.tanggal },
          })
        );
      } else {
        setSubmitError(json?.message || `Absensi ditolak (HTTP ${res.status}).`);
      }
    } catch {
      setSubmitError('Gagal mengirim data absensi ke server. Periksa koneksi internet Anda.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAll = () => {
    stopCamera();
    setPinCode('');
    setVerifiedOfficer(null);
    setVerifyError(null);
    setCapturedPhoto(null);
    setSubmitError(null);
    setReceipt(null);
  };

  const attendanceStatus = verifiedOfficer?.attendanceStatus;
  const isMasukLocked = Boolean(
    attendanceStatus && (attendanceStatus.todayMasuk || attendanceStatus.todayPulang)
  );
  const hasOpenMasukForPulang = Boolean(
    !attendanceStatus || attendanceStatus.todayMasuk || attendanceStatus.carryOverMasukDate
  );
  const isPulangLocked = Boolean(
    attendanceStatus && (attendanceStatus.todayPulang || !hasOpenMasukForPulang)
  );
  const isSelectedJenisBlocked =
    jenisAbsen === 'MASUK' ? isMasukLocked : isPulangLocked;

  const canSubmit = Boolean(
    verifiedOfficer &&
      capturedPhoto &&
      isWithinRadius &&
      !isSelectedJenisBlocked &&
      !isSubmitting
  );

  const handleClosePortal = () => {
    stopCamera();
    stopGpsTracking();
    setIsPortalOpen(false);
    setPinCode('');
    setShowPin(false);
    setVerifiedOfficer(null);
    setVerifyError(null);
    setCapturedPhoto(null);
    setSubmitError(null);
    setReceipt(null);
    setCameraError(null);
    setGpsStatus('idle');
    setGpsError(null);
    setCoords(null);
  };

  return (
    <>
      {/* Dashboard Launcher Button Section */}
      <section
        aria-label="Tombol Portal Absensi Petugas"
        className="print:hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Absensi Petugas (Scan Wajah &amp; GPS)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
              Verifikasi ID Petugas 4 karakter · Radius GPS maks {maxRadius}m · Kamera depan langsung
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsPortalOpen(true)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserCheck className="w-4 h-4" />
          <span>Buka Portal Absensi Petugas</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* Portal Modal */}
      {isPortalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 print:hidden"
          onClick={handleClosePortal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="absensi-portal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[85dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 pb-6 shadow-2xl"
          >
            {/* Portal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="absensi-portal-title"
                      className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
                    >
                      Portal Absensi Petugas (Scan Wajah &amp; GPS)
                    </h2>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                      · Radius Maks {maxRadius}m
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Masukkan 4 digit PIN ID Petugas Anda, aktifkan GPS akurasi tinggi di area SPPG, dan ambil foto wajah secara langsung.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void fetchTargetLokasi();
                    startGpsTracking();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Segarkan GPS</span>
                </button>
                <button
                  type="button"
                  onClick={handleClosePortal}
                  aria-label="Tutup Portal Absensi"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

      {receipt ? (
        /* Success Receipt */
        <div className="mt-5 p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-emerald-900 dark:text-emerald-200">
                Absensi {receipt.jenisAbsen} Berhasil Tercatat!
              </h3>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300">
                Data wajah dan koordinat lokasi Anda telah tersimpan di database SPPG.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800/70 rounded-xl p-3.5 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Petugas</div>
              <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{receipt.namaPetugas}</div>
              <div className="text-[11px] text-slate-500 truncate">{receipt.jabatan}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Jenis &amp; Tanggal</div>
              <div className="font-bold text-emerald-700 dark:text-emerald-300">{receipt.jenisAbsen}</div>
              <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">{receipt.tanggal}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Jam Tercatat (WIB)</div>
              <div className="font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 text-sm">
                {receipt.jamAbsen}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Jarak dari SPPG</div>
              <div className="font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 text-sm">
                {receipt.jarakMeter.toFixed(1)} meter
              </div>
              <div className="text-[10px] text-emerald-600 dark:text-emerald-400">Valid dalam radius</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleClosePortal}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tutup Portal</span>
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Absensi Petugas Lain</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: PIN Verification, Jenis Absen, GPS Radius Check */}
          <div className="lg:col-span-6 space-y-4">
            {/* Step 1: Private 4-Digit Officer PIN */}
            <form onSubmit={handleVerifyPin} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>1. ID Petugas Rahasia (4 Karakter)</span>
                </label>
                {verifiedOfficer && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifiedOfficer(null);
                      setPinCode('');
                      setVerifyError(null);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Ganti ID
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <input
                    type={showPin ? 'text' : 'password'}
                    maxLength={4}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={Boolean(verifiedOfficer)}
                    placeholder="••••"
                    value={pinCode}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
                      setPinCode(val);
                      if (verifyError) setVerifyError(null);
                    }}
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-base sm:text-sm font-mono font-bold tracking-[0.35em] tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Sembunyikan ID Petugas' : 'Tampilkan ID Petugas'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {!verifiedOfficer && (
                  <button
                    type="submit"
                    disabled={verifying || pinCode.trim().length < 4}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {verifying ? 'Memeriksa...' : 'Verifikasi ID'}
                  </button>
                )}
              </div>

              {verifyError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{verifyError}</span>
                </div>
              )}

              {verifiedOfficer && (
                <div className="space-y-2">
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {verifiedOfficer.nama}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                          {verifiedOfficer.jabatan}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                      ID Valid
                    </span>
                  </div>

                  {attendanceStatus?.carryOverMasukDate && !attendanceStatus.todayPulang && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] leading-relaxed">
                      Presensi <strong>MASUK</strong> tanggal <strong>{attendanceStatus.carryOverMasukDate}</strong>{' '}
                      ({attendanceStatus.carryOverMasukTime?.slice(0, 5) || '-'} WIB) belum diselesaikan dengan PULANG, sehingga otomatis masuk ke presensi hari ini. Silakan kirim presensi <strong>PULANG</strong>.
                    </div>
                  )}

                  {attendanceStatus?.isCompletedToday && (
                    <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 text-[11px] leading-relaxed font-semibold">
                      Presensi hari ini sudah lengkap (Masuk &amp; Pulang tercatat). Pengisian ulang dinonaktifkan untuk mencegah data ganda.
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Step 2: Jenis Absen MASUK / PULANG */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                2. Pilih Jenis Absensi (Maks 1x per Hari)
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                <button
                  type="button"
                  disabled={isMasukLocked}
                  onClick={() => setJenisAbsen('MASUK')}
                  className={`min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    isMasukLocked
                      ? 'opacity-45 cursor-not-allowed text-slate-400'
                      : jenisAbsen === 'MASUK'
                      ? 'bg-emerald-600 text-white shadow-xs cursor-pointer'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{attendanceStatus?.todayMasuk ? 'MASUK (Sudah)' : 'MASUK'}</span>
                </button>
                <button
                  type="button"
                  disabled={isPulangLocked}
                  onClick={() => setJenisAbsen('PULANG')}
                  className={`min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    isPulangLocked
                      ? 'opacity-45 cursor-not-allowed text-slate-400'
                      : jenisAbsen === 'PULANG'
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-xs cursor-pointer'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{attendanceStatus?.todayPulang ? 'PULANG (Sudah)' : 'PULANG'}</span>
                </button>
              </div>
            </div>

            {/* Step 3: GPS Radius Validation (<= 15m) */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>3. Verifikasi Lokasi GPS (Maks {maxRadius} Meter)</span>
              </div>

              {gpsStatus === 'locating' && !coords ? (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                  <span>Mencari titik koordinat GPS akurasi tinggi...</span>
                </div>
              ) : gpsError && !coords ? (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{gpsError}</span>
                  </div>
                </div>
              ) : coords && distanceMeters !== null ? (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                    isWithinRadius
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      {isWithinRadius ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span>
                        {isWithinRadius
                          ? `Dalam Radius SPPG (≤ ${maxRadius} m)`
                          : `Di Luar Radius SPPG (> ${maxRadius} m)`}
                      </span>
                    </div>
                    <span className="font-mono font-extrabold tabular-nums">
                      {distanceMeters.toFixed(1)} m
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-85 font-mono tabular-nums">
                    <span>
                      Posisi: {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
                    </span>
                    <span>Akurasi ±{Math.round(coords.accuracy)}m</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* RIGHT COLUMN: Circular Front Camera & Submit */}
          <div className="lg:col-span-6 flex flex-col items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
            <div className="w-full flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>4. Foto Wajah Langsung (Kamera Depan)</span>
              </span>
              {capturedPhoto && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Foto Siap</span>
                </span>
              )}
            </div>

            {/* Circular Camera Frame */}
            <div
              className={`relative w-52 h-52 sm:w-56 sm:h-56 rounded-full overflow-hidden border-4 flex items-center justify-center bg-slate-900 transition-colors ${
                capturedPhoto
                  ? 'border-emerald-500'
                  : cameraState === 'active'
                  ? 'border-emerald-400'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              {capturedPhoto ? (
                <img
                  src={capturedPhoto}
                  alt="Pratinjau Foto Wajah Petugas"
                  className="w-full h-full object-cover"
                />
              ) : cameraState === 'active' ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="text-center px-5 space-y-2 text-slate-300">
                  <Camera className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {cameraState === 'starting'
                      ? 'Menyiapkan kamera depan...'
                      : 'Tekan tombol di bawah untuk mengaktifkan kamera depan.'}
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="w-full p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* Camera & Submit Controls */}
            <div className="w-full space-y-2.5">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {!capturedPhoto ? (
                  cameraState === 'active' ? (
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="flex-1 min-w-[160px] min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Ambil Foto Wajah</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startFrontCamera}
                      disabled={cameraState === 'starting'}
                      className="flex-1 min-w-[160px] min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4 text-emerald-600" />
                      <span>{cameraState === 'starting' ? 'Membuka Kamera...' : 'Aktifkan Kamera Depan'}</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCapturedPhoto(null);
                      void startFrontCamera();
                    }}
                    className="w-full sm:w-auto min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Foto Ulang</span>
                  </button>
                )}
              </div>

              {submitError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleSubmitAbsensi}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Menyimpan Absensi...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Kirim Absensi {jenisAbsen}</span>
                  </>
                )}
              </button>

              {!canSubmit && (
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  {!verifiedOfficer
                    ? 'Verifikasi 4 digit ID Petugas terlebih dahulu.'
                    : isSelectedJenisBlocked
                    ? jenisAbsen === 'MASUK'
                      ? 'Presensi MASUK hari ini sudah dilakukan atau selesai.'
                      : attendanceStatus?.todayPulang
                      ? 'Presensi PULANG hari ini sudah dilakukan (maks 1x per hari).'
                      : 'Silakan lakukan presensi MASUK terlebih dahulu sebelum presensi PULANG.'
                    : !isWithinRadius
                    ? `Pastikan jarak GPS Anda berada dalam radius ≤ ${maxRadius} meter dari lokasi SPPG.`
                    : !capturedPhoto
                    ? 'Ambil foto wajah menggunakan kamera depan untuk mengirim absensi.'
                    : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
          </div>
        </div>
      )}
    </>
  );
};
