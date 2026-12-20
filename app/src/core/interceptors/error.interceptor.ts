import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export interface ApiErrorEnvelope {
  code: string;
  message: string;
  correlationId?: string;
  status: number;
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const body = (error.error ?? {}) as Record<string, unknown>;
        const envelope: ApiErrorEnvelope = {
          code: typeof body['code'] === 'string' ? body['code'] : `HTTP_${error.status}`,
          message:
            typeof body['message'] === 'string'
              ? body['message']
              : error.message || 'Unexpected API error',
          correlationId:
            typeof body['correlation_id'] === 'string' ? body['correlation_id'] : undefined,
          status: error.status,
        };
        return throwError(() => envelope);
      }

      return throwError(() => error);
    })
  );
};
