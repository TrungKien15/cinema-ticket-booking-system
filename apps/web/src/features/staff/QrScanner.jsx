import { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';

const SCAN_INTERVAL_MS = 250;
const REPEAT_COOLDOWN_MS = 4000;

async function createDecoder() {
  const Detector = globalThis.BarcodeDetector;
  if (Detector) {
    try {
      const formats = await Detector.getSupportedFormats?.();
      if (!formats || formats.includes('qr_code')) {
        const detector = new Detector({ formats: ['qr_code'] });
        return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
      }
    } catch {
      // Fall through to the canvas decoder.
    }
  }

  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    if (!context || !video.videoWidth) return null;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
}

function cameraErrorMessage(error) {
  if (error?.name === 'NotAllowedError') return 'Chưa được cấp quyền dùng camera. Hãy cho phép trong trình duyệt hoặc nhập mã thủ công.';
  if (error?.name === 'NotFoundError' || error?.name === 'OverconstrainedError') return 'Không tìm thấy camera trên thiết bị này.';
  if (error?.name === 'NotReadableError') return 'Camera đang được ứng dụng khác sử dụng.';
  return 'Không thể mở camera. Hãy nhập mã đặt chỗ thủ công.';
}

/**
 * Live camera preview that reports each QR code it reads. The same code is
 * reported again only after a cooldown, so holding a ticket still does not
 * flood the check-in API. While `paused`, frames are not decoded.
 */
export function QrScanner({ onDetected, paused = false }) {
  const videoRef = useRef(null);
  const pausedRef = useRef(paused);
  const onDetectedRef = useRef(onDetected);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { onDetectedRef.current = onDetected; }, [onDetected]);

  useEffect(() => {
    let stream = null;
    let timer = null;
    let cancelled = false;
    const last = { text: null, at: 0 };

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Trình duyệt không hỗ trợ camera. Hãy nhập mã đặt chỗ thủ công.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (cancelled) return;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        const decode = await createDecoder();
        if (cancelled) return;
        setReady(true);

        const tick = async () => {
          if (cancelled) return;
          if (!pausedRef.current && video.readyState >= 2) {
            const text = await decode(video).catch(() => null);
            const now = Date.now();
            if (text && !cancelled && (text !== last.text || now - last.at > REPEAT_COOLDOWN_MS)) {
              last.text = text;
              last.at = now;
              onDetectedRef.current(text);
            }
          }
          timer = setTimeout(tick, SCAN_INTERVAL_MS);
        };
        void tick();
      } catch (cameraError) {
        if (!cancelled) setError(cameraErrorMessage(cameraError));
      }
    }

    void start();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (error) {
    return (
      <div role="alert" className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/12 bg-[#090B11] p-6 text-center text-sm text-slate-400">
        <CameraOff aria-hidden="true" className="size-8 text-slate-400" />
        {error}
      </div>
    );
  }

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-slate-900">
      <video ref={videoRef} muted playsInline aria-label="Camera quét mã QR" className="size-full object-cover" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-[15%] rounded-2xl border-4 border-white/80 shadow-[0_0_0_999px_rgba(15,23,42,0.45)]" />
      <p role="status" className="absolute inset-x-0 bottom-3 text-center text-sm font-medium text-white">
        {!ready ? 'Đang mở camera…' : paused ? 'Đang kiểm tra vé…' : 'Đưa mã QR trên vé vào khung'}
      </p>
    </div>
  );
}
