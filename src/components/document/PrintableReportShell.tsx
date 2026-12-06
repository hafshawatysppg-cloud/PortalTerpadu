import React from 'react';

interface PrintableReportShellProps {
  kop: React.ReactNode;
  children: React.ReactNode;
  kopOnlyOnPrint?: boolean;
  className?: string;
}

/**
 * Pembungkus dokumen cetak berbasis HTML <table> dengan <thead> berulang,
 * sehingga Kop Resmi otomatis muncul di setiap halaman kertas apabila dokumen
 * melebihi 1 halaman saat dicetak melalui window.print().
 */
export const PrintableReportShell: React.FC<PrintableReportShellProps> = ({
  kop,
  children,
  kopOnlyOnPrint = false,
  className = ''
}) => {
  return (
    <table
      className={`print-page-shell ${
        kopOnlyOnPrint ? 'print-page-shell--print-only-kop' : ''
      } ${className}`.trim()}
    >
      <thead>
        <tr>
          <td className="print-kop-cell">{kop}</td>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="print-body-cell">{children}</td>
        </tr>
      </tbody>
    </table>
  );
};
