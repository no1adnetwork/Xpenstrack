import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthStateService } from '../state/auth-state.service';

const AUTH_EXEMPT_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const isAuthExempt = AUTH_EXEMPT_PATHS.some((path) => req.url.includes(path));
  if (isAuthExempt) {
    return next(req);
  }

  const token = inject(AuthStateService).accessToken();
  if (!token) {
    return next(req);
  }

  const authorizedReq = req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  });

  return next(authorizedReq);
};
