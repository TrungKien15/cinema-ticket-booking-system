import { z } from 'zod';
import { cinemaCreateSchema, adminComboFormSchema, adminComboRowSchema, adminMovieFormSchema, adminMovieRowSchema, adminRoomCreateSchema, adminRoomUpdateSchema, adminRoomRowSchema, adminPricingFormSchema, adminPricingRowSchema, movieCreateSchema } from '@cinema/shared';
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
  formSchema: (record) => cinemaCreateSchema.extend({
    // PATCH /cinemas/:id ignores a missing phone, so a saved number can be replaced but not cleared.
    phone: optionalPhone.superRefine((value, context) => {
      if (record?.phone && !value) context.addIssue({ code: 'custom', message: 'Chưa thể xóa số điện thoại đã lưu. Hãy nhập số khác.' });
    }),
  }),
  toForm: ({ name, address, city, phone, isActive }) => ({ name, address, city, phone: phone ?? '', isActive }),
  defaults: { name: '', address: '', city: '', phone: '', isActive: true },
  fields: [
    { key: 'name', label: 'Tên cụm rạp', maxLength: 150 },
    { key: 'address', label: 'Địa chỉ', maxLength: 255 },
    { key: 'city', label: 'Thành phố', maxLength: 100 },
    { key: 'phone', label: 'Số điện thoại (không bắt buộc)', type: 'tel', maxLength: 20, optional: true },
    activeField,
  ],
};

const MOVIE_URL_FIELDS = ['posterUrl', 'trailerUrl'];

/**
 * POST and PATCH /movies accept only absolute URLs and cannot clear one that is set, while the
 * seeded posters are site paths. So a URL is checked, and sent, only when the admin changed it.
 */
function movieFormSchema(record) {
  const text = (key) => movieCreateSchema.shape[key].unwrap();
  return adminMovieFormSchema.extend({
    description: text('description'),
    director: text('director'),
    cast: text('cast'),
    genreIds: z.array(z.uuid()),
    ...Object.fromEntries(MOVIE_URL_FIELDS.map((key) => [key, z.string().trim().superRefine((value, context) => {
      const saved = record?.[key] ?? '';
      if (value === saved) return;
      if (!value) context.addIssue({ code: 'custom', message: 'Chưa thể xóa liên kết đã lưu. Hãy nhập liên kết khác.' });
      else if (!text(key).safeParse(value).success) context.addIssue({ code: 'custom', message: 'Liên kết phải là URL đầy đủ, bắt đầu bằng https://.' });
    })])),
  });
}

function movieToForm(movie, genres) {
  return {
    ...movie,
    description: movie.description ?? '', director: movie.director ?? '', cast: movie.cast ?? '',
    posterUrl: movie.posterUrl ?? '', trailerUrl: movie.trailerUrl ?? '',
    // The API lists a movie's genres by name but saves them by id.
    genreIds: genres.filter((genre) => movie.genres.includes(genre.name)).map((genre) => genre.id),
  };
}

// Every other field is always sent: PATCH /movies/:id fills in defaults for missing ones,
// which would clear the genres and reset the age rating and status.
function movieToPayload(values, record) {
  return Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    !MOVIE_URL_FIELDS.includes(key) || value !== (record?.[key] ?? '')));
}

export const catalogConfig = {
  movies: {
    title: 'Phim', singular: 'phim', usesGenres: true,
    // /admin/movies saves only the basic fields; /movies saves the whole movie at once.
    savePath: '/movies', formSchema: movieFormSchema, toForm: movieToForm, toPayload: movieToPayload,
    rowSchema: adminMovieRowSchema.extend({
      description: z.string().nullish(), director: z.string().nullish(), cast: z.string().nullish(),
      posterUrl: z.string().nullish(), trailerUrl: z.string().nullish(), genres: z.array(z.string()).default([]),
    }),
    defaults: {
      title: '', durationMinutes: 90, releaseDate: '', ageRating: 'P', status: 'coming_soon', genreIds: [],
      director: '', cast: '', description: '', posterUrl: '', trailerUrl: '',
    },
    statuses: movieStatuses,
    columns: [
      { key: 'title', label: 'Tên phim' }, { key: 'durationMinutes', label: 'Thời lượng', render: (row) => `${row.durationMinutes} phút` },
      { key: 'releaseDate', label: 'Khởi chiếu', render: (row) => row.releaseDate.split('-').reverse().join('/') },
      { key: 'genres', label: 'Thể loại', render: (row) => row.genres.join(', ') || 'Chưa gán' },
      { key: 'ageRating', label: 'Độ tuổi' }, { key: 'status', label: 'Trạng thái', render: (row) => movieStatuses[row.status] },
    ],
    fields: [
      { key: 'title', label: 'Tên phim', maxLength: 255 },
      { key: 'durationMinutes', label: 'Thời lượng (phút)', type: 'number', min: 1, max: 600 },
      { key: 'releaseDate', label: 'Ngày khởi chiếu', type: 'date' },
      { key: 'ageRating', label: 'Độ tuổi', options: { P: 'P', K: 'K', T13: 'T13', T16: 'T16', T18: 'T18' } },
      { key: 'status', label: 'Trạng thái', options: movieStatuses },
      { key: 'genreIds', label: 'Thể loại', genres: true },
      { key: 'director', label: 'Đạo diễn', maxLength: 150, optional: true },
      { key: 'cast', label: 'Diễn viên (cách nhau bằng dấu phẩy)', maxLength: 1000, optional: true },
      { key: 'description', label: 'Mô tả', maxLength: 5000, multiline: true, optional: true },
      { key: 'posterUrl', label: 'URL ảnh poster', type: 'url', maxLength: 500, optional: true, preview: 'aspect-[2/3] w-28' },
      { key: 'trailerUrl', label: 'URL trailer', type: 'url', maxLength: 500, optional: true },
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
  combos: {
    title: 'Combo bắp nước', singular: 'combo', adminOnly: true,
    createSchema: adminComboFormSchema, updateSchema: adminComboFormSchema,
    rowSchema: adminComboRowSchema.extend({ imageUrl: z.string().nullish() }),
    defaults: { name: '', description: '', priceVnd: 79000, imageUrl: '', isActive: true },
    statuses: activeStatuses,
    columns: [
      { key: 'name', label: 'Tên combo' },
      { key: 'description', label: 'Mô tả', render: (row) => row.description || '—' },
      { key: 'priceVnd', label: 'Giá bán', render: (row) => formatCurrencyVND(row.priceVnd) },
      { key: 'isActive', label: 'Trạng thái', render: (row) => row.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động' },
    ],
    fields: [
      { key: 'name', label: 'Tên combo', maxLength: 150 },
      { key: 'description', label: 'Mô tả', maxLength: 500, multiline: true, optional: true },
      { key: 'priceVnd', label: 'Giá bán (đ)', type: 'number', min: 0, max: 10_000_000 },
      { key: 'imageUrl', label: 'URL ảnh combo', type: 'url', maxLength: 500, optional: true, preview: 'aspect-square w-28' },
      activeField,
    ],
  },
};
