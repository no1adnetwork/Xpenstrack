import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import {
  LayoutDashboard,
  Receipt,
  PiggyBank,
  Tags,
  Settings,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-angular';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { refreshInterceptor } from './core/interceptors/refresh.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideZonelessChangeDetection(),
  provideRouter(routes),
  provideHttpClient(
    withInterceptors([authInterceptor, refreshInterceptor, errorInterceptor])
  ),
  {
    provide: LUCIDE_ICONS,
    multi: true,
    useValue: new LucideIconProvider({
      LayoutDashboard,
      Receipt,
      PiggyBank,
      Tags,
      Settings,
      LogOut,
      Plus,
      Search,
      ShieldCheck,
    }),
  },
  ],

};
