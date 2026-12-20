import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';

export const routes: Routes = [
    {
        path: '',
        loadComponent: () =>
            import('./features/home/home-page.component').then((m) => m.HomePageComponent),
        title: 'Xpenstrack — Smart Expense Tracking',
    },
    {
        path: 'auth',
        canActivate: [guestGuard],
        children: [
            {
                path: 'login',
                loadComponent: () =>
                    import('./features/auth/login-page.component').then((m) => m.LoginPageComponent),
            },
            {
                path: 'register',
                loadComponent: () =>
                    import('./features/auth/register-page.component').then((m) => m.RegisterPageComponent),
            },
            { path: '', redirectTo: 'login', pathMatch: 'full' },
        ],
    },
    {
        path: '',
        canActivate: [authGuard],
        loadComponent: () =>
            import('./layout/app-shell.component').then((m) => m.AppShellComponent),
        children: [
            {
                path: 'dashboard',
                loadComponent: () =>
                    import('./features/dashboard/dashboard-page.component').then(
                        (m) => m.DashboardPageComponent
                    ),
            },
            {
                path: 'expenses',
                loadComponent: () =>
                    import('./features/expenses/expenses-page.component').then(
                        (m) => m.ExpensesPageComponent
                    ),
            },
            {
                path: 'budgets',
                loadComponent: () =>
                    import('./features/budgets/budgets-page.component').then((m) => m.BudgetsPageComponent),
            },
            {
                path: 'categories',
                loadComponent: () =>
                    import('./features/categories/categories-page.component').then(
                        (m) => m.CategoriesPageComponent
                    ),
            },
            {
                path: 'settings',
                loadComponent: () =>
                    import('./features/settings/settings-page.component').then(
                        (m) => m.SettingsPageComponent
                    ),
            },
        ],
    },
    { path: '**', redirectTo: '' },
];
