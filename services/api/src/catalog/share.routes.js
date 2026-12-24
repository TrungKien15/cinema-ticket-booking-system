import { Router } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { getMovieByIdOrSlug } from './movies.service.js';

const HTML_ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ENTITIES[ch]);
}

function renderNotFoundHtml(req) {
  const homeHref = escapeHtml(env.CLIENT_URL);
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Không tìm thấy phim | Cinema Booking</title>
</head>
<body style="font-family:sans-serif;padding:2rem;text-align:center;">
  <h1>Không tìm thấy phim</h1>
  <p>Liên kết chia sẻ không tồn tại hoặc phim đã ngừng chiếu (${escapeHtml(req.params.id)}).</p>
  <a href="${homeHref}">Quay về trang chủ</a>
</body>
</html>`;
}

function renderMovieShareHtml(movie, shareUrl) {
  const safeTitle = escapeHtml(`${movie.title} | Đặt vé xem phim trực tuyến`);
  const safeDescription = escapeHtml(
    movie.description || `Xem lịch chiếu phim ${movie.title} (${movie.ageRating}, ${movie.durationMinutes} phút) và đặt vé trực tuyến.`
  );
  const rawPoster = movie.posterUrl ? String(movie.posterUrl).trim() : '';
  const resolvedPoster = rawPoster.startsWith('/')
    ? `${env.CLIENT_URL.replace(/\/+$/, '')}${rawPoster}`
    : rawPoster;
  const safePoster = resolvedPoster ? escapeHtml(resolvedPoster) : '';
  const safeShareUrl = escapeHtml(shareUrl);
  const targetClientUrl = `${env.CLIENT_URL}/movies/${encodeURIComponent(movie.slug || movie.id)}`;
  const safeClientUrl = escapeHtml(targetClientUrl);
  const safeGenres = escapeHtml((movie.genres || []).join(', ') || 'Phim chiếu rạp');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDescription}" />
  <meta property="og:type" content="video.movie" />
  <meta property="og:url" content="${safeShareUrl}" />
  ${safePoster ? `<meta property="og:image" content="${safePoster}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDescription}" />
  <meta http-equiv="refresh" content="0; url=${safeClientUrl}" />
</head>
<body style="font-family:sans-serif;max-width:600px;margin:2rem auto;padding:1rem;">
  <h1>${escapeHtml(movie.title)}</h1>
  <p><strong>Thể loại:</strong> ${safeGenres} • <strong>Thời lượng:</strong> ${escapeHtml(movie.durationMinutes)} phút • <strong>Phân loại:</strong> ${escapeHtml(movie.ageRating)}</p>
  <p>${safeDescription}</p>
  <p>Đang chuyển hướng tới trang chi tiết phim... <a href="${safeClientUrl}">Bấm vào đây nếu không tự chuyển hướng</a>.</p>
</body>
</html>`;
}

/**
 * SSR router solely for shareable movie pages (Section 2.3: "SSR chỉ dùng cho trang chia sẻ").
 */
export function createShareRouter() {
  const router = Router();

  router.get('/movies/:id', async (req, res, next) => {
    try {
      const movie = await getMovieByIdOrSlug(req.params.id);
      const shareUrl = `${req.protocol}://${req.get('host')}/share/movies/${encodeURIComponent(movie.slug || movie.id)}`;

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(renderMovieShareHtml(movie, shareUrl));
    } catch (err) {
      if (err instanceof AppError && err.status === 404) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(404).send(renderNotFoundHtml(req));
      }
      return next(err);
    }
  });

  return router;
}
