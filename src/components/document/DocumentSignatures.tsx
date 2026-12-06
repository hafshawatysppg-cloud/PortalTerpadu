import React, { useEffect, useState } from 'react';
import { useDocumentTemplate } from '../../contexts/DocumentTemplateContext';
import { MasterDivisi } from '../../types';
import {
  fetchMasterDivisiList,
  OfficialReportSignerItem,
  resolveAkuntanTwoColumnSigners,
  resolveGiziReportSigners,
  resolveOfficialReportSigners
} from '../../utils/divisiDistribusiHelper';

export interface DocumentSignaturesProps {
  documentTypeId?: string;
  signatureIds?: string[];
  layout?: '1-kolom' | '2-kolom' | '3-kolom';
  cityDate?: string;
  divisiList?: MasterDivisi[];
  className?: string;
}

const formatParenName = (name: string): string => {
  const clean = String(name || '').trim();
  if (!clean) return '(-)';
  if (clean.startsWith('(') && clean.endsWith(')')) return clean;
  return `(${clean})`;
};

export const DocumentSignatures: React.FC<DocumentSignaturesProps> = ({
  documentTypeId,
  signatureIds: _signatureIds,
  layout: _layout,
  cityDate: _cityDate,
  divisiList: externalDivisiList,
  className = ''
}) => {
  const { config } = useDocumentTemplate();
  const [fetchedDivisiList, setFetchedDivisiList] = useState<MasterDivisi[]>([]);

  useEffect(() => {
    if (Array.isArray(externalDivisiList) && externalDivisiList.length > 0) {
      return;
    }
    let mounted = true;
    const loadDivisi = (force = false) => {
      fetchMasterDivisiList(force).then((list) => {
        if (mounted && Array.isArray(list)) {
          setFetchedDivisiList(list);
        }
      });
    };
    loadDivisi(false);

    const onRefresh = (ev: Event) => {
      const detail = (ev as CustomEvent<{ collection?: string }>).detail;
      if (!detail?.collection || detail.collection === 'divisi') {
        loadDivisi(true);
      }
    };
    window.addEventListener('sppg-mysql-collection-refresh', onRefresh);
    return () => {
      mounted = false;
      window.removeEventListener('sppg-mysql-collection-refresh', onRefresh);
    };
  }, [externalDivisiList]);

  const effectiveDivisiList =
    Array.isArray(externalDivisiList) && externalDivisiList.length > 0
      ? externalDivisiList
      : fetchedDivisiList;

  const isGiziDoc = documentTypeId === 'laporan-gizi' || documentTypeId === 'laporan-menu';
  const isAkuntanLaporanDoc = documentTypeId === 'laporan-keuangan';

  let columns: OfficialReportSignerItem[];
  if (isGiziDoc) {
    const giziSigners = resolveGiziReportSigners(effectiveDivisiList, config);
    columns = [giziSigners.col1, giziSigners.col2];
  } else if (isAkuntanLaporanDoc) {
    const akuntanSigners = resolveAkuntanTwoColumnSigners(effectiveDivisiList, config);
    columns = [akuntanSigners.col1, akuntanSigners.col2];
  } else {
    const signers = resolveOfficialReportSigners(effectiveDivisiList, config);
    columns = [signers.col1, signers.col2, signers.col3];
  }

  return (
    <div
      className={`w-full mt-8 pt-4 page-break-inside-avoid text-slate-900 text-left ${className}`}
    >
      <div className="text-xs font-bold text-slate-900 mb-1.5 text-left">
        Mengetahui
      </div>

      <div className={`grid ${columns.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-6 text-left text-xs items-start`}>
        {columns.map((item, idx) => (
          <div key={idx} className="flex flex-col items-start text-left">
            <div className="leading-snug text-slate-900">
              <span className="block font-normal">{item.roleLabel}</span>
              <span className="block font-normal">{item.jabatan}</span>
            </div>

            <div className="h-14 my-1.5 w-full flex items-center justify-start relative">
              {item.stampImageUrl && (
                <img
                  src={item.stampImageUrl}
                  alt="Cap Resmi SPPG"
                  className="max-h-12 max-w-12 object-contain opacity-80 pointer-events-none absolute left-10 z-0"
                />
              )}
              {item.signatureImageUrl && (
                <img
                  src={item.signatureImageUrl}
                  alt={`Tanda Tangan ${item.nama}`}
                  className="max-h-12 max-w-[130px] object-contain relative z-10"
                />
              )}
            </div>

            <div className="font-bold text-slate-950 text-left">
              {formatParenName(item.nama)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

