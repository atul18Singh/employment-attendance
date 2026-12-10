import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {AuthStore} from '../services/auth-store';
import {ThemeStore} from '../services/theme-store';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-login-view',
  imports: [MatIconModule],
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <!-- Top Bar -->
      <header class="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div class="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div class="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div class="w-8 h-8 rounded-lg bg-[#0F294A] dark:bg-blue-700 text-white flex items-center justify-center">
              <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]!">schedule</mat-icon>
            </div>
            <span class="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Meridian Attendance
            </span>
          </div>

          <button
            type="button"
            (click)="themeStore.toggleTheme(null)"
            class="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <mat-icon class="text-[16px]! w-4! h-4! leading-4!">{{
              themeStore.isDark() ? 'light_mode' : 'dark_mode'
            }}</mat-icon>
            <span>{{ themeStore.label() }}</span>
          </button>
        </div>
      </header>

      <!-- Main Split Workspace -->
      <main class="flex-1 flex items-center justify-center px-6 py-12">
        <div class="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <!-- Left Editorial Value Panel -->
          <section class="lg:col-span-7 flex flex-col justify-between p-8 lg:p-10 rounded-xl bg-[#0F294A] text-white">
            <div>
              <p class="text-xs font-medium tracking-wider uppercase text-blue-200">
                Workforce Operations Suite
              </p>
              <h1 class="mt-3 font-display text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-balance">
                Precision attendance, shift rules, and leave governance in one place.
              </h1>
              <p class="mt-4 text-sm lg:text-base text-slate-200 leading-relaxed max-w-xl">
                Server-verified timekeeping with automatic late and overtime calculation, overnight shift support, immutable audit logs, and one-click Excel, CSV, and PDF payroll reporting.
              </p>
            </div>

            <div class="mt-10 pt-8 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p class="font-mono tabular-nums text-xl font-semibold text-white">09:00 – 18:00</p>
                <p class="mt-1 text-xs text-blue-200">Configurable shifts &amp; 15m grace window</p>
              </div>
              <div>
                <p class="font-mono tabular-nums text-xl font-semibold text-white">3 Roles</p>
                <p class="mt-1 text-xs text-blue-200">Admin, HR Manager &amp; Employee views</p>
              </div>
              <div>
                <p class="font-mono tabular-nums text-xl font-semibold text-white">CSV · XLSX · PDF</p>
                <p class="mt-1 text-xs text-blue-200">Audit-ready payroll &amp; leave exports</p>
              </div>
            </div>
          </section>

          <!-- Right Sign-In Card -->
          <section class="lg:col-span-5 flex flex-col justify-center p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Sign in to workspace
            </h2>
            <p class="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Authenticate with your corporate Google account to access your role-based attendance dashboard.
            </p>

            @if (authStore.authError()) {
              <div class="mt-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {{ authStore.authError() }}
              </div>
            }

            <button
              type="button"
              [disabled]="authStore.authLoading()"
              (click)="authStore.signInWithGoogle()"
              class="mt-6 w-full inline-flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              <mat-icon class="text-[20px]! w-5! h-5! leading-5!">login</mat-icon>
              <span>{{ authStore.authLoading() ? 'Signing in...' : 'Continue with Google' }}</span>
            </button>

            <div class="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <p class="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Included role capabilities
              </p>
              <div class="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <p>
                  <span class="font-semibold text-slate-900 dark:text-slate-200">Admin</span>
                  · Manage employees, departments, shifts, holidays, overrides &amp; reports
                </p>
                <p>
                  <span class="font-semibold text-slate-900 dark:text-slate-200">HR Manager</span>
                  · Review leave applications, monitor lateness &amp; export payroll reports
                </p>
                <p>
                  <span class="font-semibold text-slate-900 dark:text-slate-200">Employee</span>
                  · Clock in/out with server time, view history &amp; submit leave requests
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  `,
})
export class LoginView {
  readonly authStore = inject(AuthStore);
  readonly themeStore = inject(ThemeStore);
}
