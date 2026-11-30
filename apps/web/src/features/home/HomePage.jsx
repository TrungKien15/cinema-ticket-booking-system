import { useState, useEffect } from 'react';
import { Film, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { formatCurrencyVND } from '@/lib/utils';

export function HomePage() {
  const [servicesStatus, setServicesStatus] = useState({
    core: 'checking',
    payment: 'checking',
    notification: 'checking',
  });

  const checkServices = async () => {
    setServicesStatus({ core: 'checking', payment: 'checking', notification: 'checking' });

    try {
      const res = await fetch('http://localhost:4001/health');
      setServicesStatus((prev) => ({ ...prev, core: res.ok ? 'online' : 'error' }));
    } catch {
      setServicesStatus((prev) => ({ ...prev, core: 'offline' }));
    }

    try {
      const res = await fetch('http://localhost:4002/health');
      setServicesStatus((prev) => ({ ...prev, payment: res.ok ? 'online' : 'error' }));
    } catch {
      setServicesStatus((prev) => ({ ...prev, payment: 'offline' }));
    }

    try {
      const res = await fetch('http://localhost:4003/health');
      setServicesStatus((prev) => ({ ...prev, notification: res.ok ? 'online' : 'error' }));
    } catch {
      setServicesStatus((prev) => ({ ...prev, notification: 'offline' }));
    }
  };

  useEffect(() => {
    let isMounted = true;
    const check = async () => {
      try {
        const res = await fetch('http://localhost:4001/health');
        if (isMounted) setServicesStatus((prev) => ({ ...prev, core: res.ok ? 'online' : 'error' }));
      } catch {
        if (isMounted) setServicesStatus((prev) => ({ ...prev, core: 'offline' }));
      }

      try {
        const res = await fetch('http://localhost:4002/health');
        if (isMounted) setServicesStatus((prev) => ({ ...prev, payment: res.ok ? 'online' : 'error' }));
      } catch {
        if (isMounted) setServicesStatus((prev) => ({ ...prev, payment: 'offline' }));
      }

      try {
        const res = await fetch('http://localhost:4003/health');
        if (isMounted) setServicesStatus((prev) => ({ ...prev, notification: res.ok ? 'online' : 'error' }));
      } catch {
        if (isMounted) setServicesStatus((prev) => ({ ...prev, notification: 'offline' }));
      }
    };

    check();
    return () => {
      isMounted = false;
    };
  }, []);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'online':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5" /> Hoạt động
          </span>
        );
      case 'offline':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <AlertCircle className="w-3.5 h-3.5" /> Chưa bật (Offline)
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
            <AlertCircle className="w-3.5 h-3.5" /> Lỗi kết nối
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang kiểm tra...
          </span>
        );
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-800 text-white p-8 md:p-12 shadow-xl">
        <div className="max-w-2xl space-y-4">
          <span className="inline-block px-3 py-1 bg-indigo-500/30 text-indigo-200 rounded-full text-xs font-semibold tracking-wide uppercase">
            Hệ thống đặt vé xem phim trực tuyến
          </span>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight">
            Chào mừng đến với Cinema Ticket Booking System
          </h1>
          <p className="text-indigo-200 text-base md:text-lg">
            Môi trường phát triển đã sẵn sàng với kiến trúc SOA gồm React 19 SPA và 3 Microservices Node.js/Express.
          </p>
        </div>
      </div>

      {/* Services Health Check Status Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Trạng thái các Microservices</h2>
            <p className="text-sm text-slate-500">Kiểm tra kết nối trực tiếp đến các endpoint /health của hệ thống</p>
          </div>
          <button
            onClick={checkServices}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Kiểm tra lại</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-800">services/api</span>
              {getStatusBadge(servicesStatus.core)}
            </div>
            <p className="text-xs text-slate-500 font-mono">Port 4001 • Dịch vụ lõi, Auth, Movies</p>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-800">Payment API</span>
              {getStatusBadge(servicesStatus.payment)}
            </div>
            <p className="text-xs text-slate-500 font-mono">Port 4002 • Giả lập thanh toán</p>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-800">Notification API</span>
              {getStatusBadge(servicesStatus.notification)}
            </div>
            <p className="text-xs text-slate-500 font-mono">Port 4003 • Email vé QR, Mailpit</p>
          </div>
        </div>
      </div>

      {/* Feature quick check preview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <Film className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900">Chuẩn tiền tệ & múi giờ</h3>
          <p className="text-sm text-slate-600">
            Định dạng tiền Việt Nam: <span className="font-semibold text-indigo-600">{formatCurrencyVND(95000)}</span> theo đúng yêu cầu đề bài.
          </p>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            ✓
          </div>
          <h3 className="font-bold text-slate-900">Quản lý State theo Flux</h3>
          <p className="text-sm text-slate-600">
            Sử dụng React Context + useReducer kết hợp TanStack Query v5 để đồng bộ và cache dữ liệu máy chủ.
          </p>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            🛡️
          </div>
          <h3 className="font-bold text-slate-900">Bảo mật & Phân quyền</h3>
          <p className="text-sm text-slate-600">
            Xác thực JWT trong bộ nhớ, Refresh Token cookie HttpOnly SameSite=Strict, phân quyền 5 cấp độ vai trò.
          </p>
        </div>
      </div>
    </div>
  );
}
