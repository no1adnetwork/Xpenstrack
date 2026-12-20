import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthStateService } from '../state/auth-state.service';

let isRefreshingToken = false;
const refreshTokenSubject$ = new BehaviorSubject<string | null>(null);

export const refreshInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
): Observable<HttpEvent<unknown>> => {
  const authState = inject(AuthStateService);
  const router = inject(Router);

  const isRefreshEndpoint = req.url.includes('/auth/refresh') || req.url.includes('/auth/login');

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || isRefreshEndpoint) {
        return throwError(() => error);
      }

      if (!isRefreshingToken) {
        isRefreshingToken = true;
        refreshTokenSubject$.next(null);
        authState.setRefreshing(true);

        // Replace with your AuthApiService.refreshToken() call when wired
        return throwError(() => error).pipe(
          catchError((refreshErr) => {
            isRefreshingToken = false;
            authState.setRefreshing(false);
            authState.clearSession();
            void router.navigate(['/auth/login']);
            return throwError(() => refreshErr);
          })
        );
      }

      return refreshTokenSubject$.pipe(
        filter((token): token is string => token !== null),
        take(1),
        switchMap((token) =>
          next(
            req.clone({
              setHeaders: { Authorization: `Bearer ${token}` },
            })
          )
        )
      );
    })
  );
};
