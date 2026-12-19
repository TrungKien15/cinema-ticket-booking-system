import { useMemo, useState } from 'react';
import { Check, Download, Printer } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import {
  buildQrPathData,
  buildTicketQrPayload,
  downloadTicketQr,
  generateQrMatrix,
} from './ticketQrUtils.js';

export function QRCodeDisplay({ ticket }) {
  const [downloaded, setDownloaded] = useState(false);

  const payload = useMemo(() => buildTicketQrPayload(ticket), [ticket]);
  const qrRender = useMemo(() => {
    const matrix = generateQrMatrix(payload);
    const margin = 4;
    return {
      viewBoxSize: matrix.size + margin * 2,
      pathData: buildQrPathData(matrix, margin),
    };
  }, [payload]);

  async function handleDownload() {
    const result = await downloadTicketQr({
      bookingCode: ticket?.bookingCode,
      payload,
      qrImageUrl: ticket?.qrImageUrl,
    });

    if (result.ok) {
      setDownloaded(true);
      globalThis.setTimeout(() => setDownloaded(false), 2500);
    }
  }

  function handlePrint() {
    globalThis.print?.();
  }

  return (
    <div className="flex flex-col items-center justify-center gap-4 text-center">
      <div className="rounded-xl border border-white/20 bg-white p-4 shadow-sm print:border-slate-200">
        {ticket?.qrImageUrl ? (
          <img
            src={ticket.qrImageUrl}
            alt={`Mã QR vé điện tử cho mã đặt chỗ ${ticket.bookingCode}`}
            width={176}
            height={176}
            decoding="async"
            className="h-44 w-44 object-contain"
          />
        ) : (
          <svg
            viewBox={`0 0 ${qrRender.viewBoxSize} ${qrRender.viewBoxSize}`}
            className="h-44 w-44"
            role="img"
            aria-label={`Mã QR vé điện tử cho mã đặt chỗ ${ticket?.bookingCode || ''}`}
          >
            <rect width={qrRender.viewBoxSize} height={qrRender.viewBoxSize} fill="#ffffff" />
            <path d={qrRender.pathData} fill="#0f172a" />
          </svg>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium text-[#EEF0F5] print:text-slate-900">Mã QR vé điện tử</p>
        <p className="text-xs text-slate-400 print:text-slate-600">
          Quét mã QR tại quầy soát vé để vào phòng chiếu
        </p>
      </div>

      <div className="flex w-full flex-col gap-2 sm:flex-row md:flex-col print:hidden">
        <Button
          type="button"
          variant="outline"
          className="w-full rounded-lg border-white/12 bg-[#1A1E28] font-medium text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
          onClick={handleDownload}
        >
          {downloaded ? (
            <>
              <Check className="mr-2 h-4 w-4 text-emerald-400" aria-hidden="true" />
              Đã tải mã QR
            </>
          ) : (
            <>
              <Download className="mr-2 h-4 w-4 text-slate-400" aria-hidden="true" />
              Tải mã QR
            </>
          )}
        </Button>

        <Button
          type="button"
          className="w-full rounded-lg bg-rose-600 font-medium text-white hover:bg-rose-500"
          onClick={handlePrint}
        >
          <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
          In vé
        </Button>
      </div>
    </div>
  );
}
