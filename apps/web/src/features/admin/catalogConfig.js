import { z } from 'zod';
import { cinemaCreateSchema, adminMovieFormSchema, adminMovieRowSchema, adminRoomCreateSchema, adminRoomUpdateSchema, adminRoomRowSchema, adminPricingFormSchema, adminPricingRowSchema } from '@cinema/shared';
import { formatCurrencyVND } from '@/lib/utils';

export const movieStatuses = { now_showing: 'Đang chiếu', coming_soon: 'Sắp chiếu', ended: 'Đã kết thúc' };
export const activeStatuses = { active: 'Đang hoạt động', inactive: 'Ngừng hoạt động' };
export const seatTypes = { standard: 'Thường', vip: 'VIP', couple: 'Ghế đôi' };
export const dayTypes = { weekday: 'Ngày thường', weekend: 'Cuối tuần', holiday: 'Ngày lễ' };
const formats = { '2D': '2D', '3D': '3D', IMAX: 'IMAX' };
const activeField = { key: 'isActive', label: 'Hoạt động', options: { true: 'Đang hoạt động', false: 'Ngừng hoạt động' }, boolean: true };
const formatField = { key: 'format', label: 'Định dạng', options: formats };

// An empty phone input means "no phone"; the API accepts the field only when it is filled in.
const optionalPhone = z.preprocess((value) => (value === '' ? undefined : value), cinemaCreateSchema.shape.phone);

export const cinemaFormConfig = {
  singular: 'cụm rạp',
  createSchema: cinemaCreateSchema.extend({ phone: optionalPhone }),
  defaults: { name: '', address: '', city: '', phone: '', isActive: true },
  fields: [
    { key: 'name', label: 'Tên cụm rạp', maxLength: 150 },
    { key: 'address', label: 'Địa chỉ', maxLength: 255 },
    { key: 'city', label: 'Thành phố', maxLength: 100 },
    { key: 'phone', label: 'Số điện thoại (không bắt buộc)', type: 'tel', maxLength: 20, optional: true },
    activeField,
  ],
};

export const catalogConfig = {
  movies: {
    title: 'Phim', singular: 'phim', rowSchema: adminMovieRowSchema, createSchema: adminMovieFormSchema, updateSchema: adminMovieFormSchema,
    defaults: { title: '', durationMinutes: 90, releaseDate: '', ageRating: 'P', status: 'coming_soon' },
    statuses: movieStatuses,
    columns: [
      { key: 'title', label: 'Tên phim' }, { key: 'durationMinutes', label: 'Thời lượng', render: (row) => `${row.durationMinutes} phút` },
      { key: 'releaseDate', label: 'Khởi chiếu', render: (row) => row.releaseDate.split('-').reverse().join('/') },
      { key: 'ageRating', label: 'Độ tuổi' }, { key: 'status', label: 'Trạng thái', render: (row) => movieStatuses[row.status] },
    ],
    fields: [
      { key: 'title', label: 'Tên phim', maxLength: 255 },
      { key: 'durationMinutes', label: 'Thời lượng (phút)', type: 'number', min: 1, max: 600 },
      { key: 'releaseDate', label: 'Ngày khởi chiếu', type: 'date' },
      { key: 'ageRating', label: 'Độ tuổi', options: { P: 'P', K: 'K', T13: 'T13', T16: 'T16', T18: 'T18' } },
      { key: 'status', label: 'Trạng thái', options: movieStatuses },
    ],
  },
  rooms: {
    title: 'Phòng chiếu', singular: 'phòng chiếu', rowSchema: adminRoomRowSchema, createSchema: adminRoomCreateSchema, updateSchema: adminRoomUpdateSchema,
    defaults: { name: '', cinemaId: '', format: '2D', totalRows: 5, totalCols: 10, isActive: true },
    statuses: activeStatuses, formats,
    columns: [
      { key: 'name', label: 'Tên phòng' }, { key: 'cinemaName', label: 'Rạp' }, { key: 'format', label: 'Định dạng' },
      { key: 'capacity', label: 'Bố trí ghế', render: (row) => `${row.totalRows} hàng × ${row.totalCols} cột` },
      { key: 'isActive', label: 'Trạng thái', render: (row) => row.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động' },
    ],
    fields: [
      { key: 'name', label: 'Tên phòng', maxLength: 100 }, { key: 'cinemaId', label: 'Rạp', cinema: true, createOnly: true }, formatField,
      { key: 'totalRows', label: 'Số hàng ghế', type: 'number', min: 1, max: 26, createOnly: true },
      { key: 'totalCols', label: 'Số ghế mỗi hàng', type: 'number', min: 1, max: 30, createOnly: true }, activeField,
    ],
  },
  pricing: {
    title: 'Bảng giá vé', singular: 'bảng giá', rowSchema: adminPricingRowSchema, createSchema: adminPricingFormSchema, updateSchema: adminPricingFormSchema,
    defaults: { name: '', format: '2D', seatType: 'standard', dayType: 'weekday', priceVnd: 95000, isActive: true },
    statuses: activeStatuses, formats,
    columns: [
      { key: 'name', label: 'Tên bảng giá' }, { key: 'format', label: 'Định dạng' },
      { key: 'seatType', label: 'Loại ghế', render: (row) => seatTypes[row.seatType] },
      { key: 'dayType', label: 'Loại ngày', render: (row) => dayTypes[row.dayType] },
      { key: 'priceVnd', label: 'Giá vé', render: (row) => formatCurrencyVND(row.priceVnd) },
      { key: 'isActive', label: 'Trạng thái', render: (row) => row.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động' },
    ],
    fields: [
      { key: 'name', label: 'Tên bảng giá', maxLength: 120 }, formatField,
      { key: 'seatType', label: 'Loại ghế', options: seatTypes }, { key: 'dayType', label: 'Loại ngày', options: dayTypes },
      { key: 'priceVnd', label: 'Giá vé (đ)', type: 'number', min: 1, max: 10_000_000 }, activeField,
    ],
  },
};
