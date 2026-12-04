import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

export function ErrorBoundary() {
  const error = useRouteError();

  let statusCode = null;
  let title = 'Đã xảy ra lỗi không mong muốn';
  let description =
    'Trang bạn đang truy cập gặp sự cố tạm thời. Vui lòng thử tải lại trang hoặc quay về trang chủ.';

  if (isRouteErrorResponse(error)) {
    statusCode = error.status;
    if (error.status === 404) {
      title = 'Không tìm thấy nội dung yêu cầu';
      description = 'Liên kết có thể đã hết hạn hoặc phim/suất chiếu không còn tồn tại.';
    } else if (error.status >= 500) {
      title = 'Máy chủ đang bận';
      description = 'Hệ thống không thể phản hồi lúc này. Vui lòng thử lại sau ít phút.';
    }
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md text-center shadow-sm">
        <CardHeader className="items-center space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          {statusCode && (
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Mã lỗi {statusCode}
            </span>
          )}
          <CardTitle className="text-xl">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed text-slate-600">{description}</p>
        </CardContent>
        <CardFooter className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button
            variant="outline"
            onClick={() => window.location.reload()}
            className="w-full sm:w-auto"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Tải lại trang</span>
          </Button>
          <Link to="/" className="w-full sm:w-auto">
            <Button className="w-full">
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Về trang chủ</span>
            </Button>
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
