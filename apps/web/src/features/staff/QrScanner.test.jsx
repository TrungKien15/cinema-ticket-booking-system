import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QrScanner } from './QrScanner';

function stubCamera(getUserMedia) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: getUserMedia ? { getUserMedia } : undefined });
}

afterEach(() => {
  stubCamera(undefined);
  vi.unstubAllGlobals();
});

describe('QrScanner', () => {
  it('asks for manual entry when the browser has no camera API', async () => {
    stubCamera(undefined);
    render(<QrScanner onDetected={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Trình duyệt không hỗ trợ camera');
  });

  it('explains a refused camera permission', async () => {
    stubCamera(vi.fn().mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' })));
    render(<QrScanner onDetected={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa được cấp quyền dùng camera');
  });

  it('reports a detected QR once and stops the camera on unmount', async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] };
    stubCamera(vi.fn().mockResolvedValue(stream));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4);
    const detect = vi.fn().mockResolvedValue([{ rawValue: 'K47A-QAXP-820' }]);
    vi.stubGlobal('BarcodeDetector', class {
      static getSupportedFormats = async () => ['qr_code'];
      detect = detect;
    });

    const onDetected = vi.fn();
    const { unmount } = render(<QrScanner onDetected={onDetected} />);

    await waitFor(() => expect(onDetected).toHaveBeenCalledWith('K47A-QAXP-820'));
    await waitFor(() => expect(detect.mock.calls.length).toBeGreaterThan(1), { timeout: 1500 });
    expect(onDetected).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Đưa mã QR trên vé vào khung');

    unmount();
    expect(stop).toHaveBeenCalled();
  });
});
