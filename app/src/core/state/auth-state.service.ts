import { Injectable, computed, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AuthStateService {
  private readonly accessTokenSignal = signal<string | null>(null);
  private readonly refreshingSignal = signal<boolean>(false);

  readonly accessToken = this.accessTokenSignal.asReadonly();
  readonly isRefreshing = this.refreshingSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.accessTokenSignal()));

  setAccessToken(token: string | null): void {
    this.accessTokenSignal.set(token);
  }

  setRefreshing(refreshing: boolean): void {
    this.refreshingSignal.set(refreshing);
  }

  clearSession(): void {
    this.accessTokenSignal.set(null);
    this.refreshingSignal.set(false);
  }
}
