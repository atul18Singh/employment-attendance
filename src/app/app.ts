import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {MatIconModule} from '@angular/material/icon';
import {filter} from 'rxjs';
import {LoginView} from './components/login-view';
import {UserRole} from './models/attendance.models';
import {AttendanceStore} from './services/attendance-store';
import {AuthStore} from './services/auth-store';
import {ThemeStore} from './services/theme-store';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  roles: UserRole[];
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, LoginView],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  readonly authStore = inject(AuthStore);
  readonly store = inject(AttendanceStore);
  readonly themeStore = inject(ThemeStore);
  private readonly router = inject(Router);

  readonly mobileSidebarOpen = signal(false);
  readonly notificationsOpen = signal(false);
  readonly profileMenuOpen = signal(false);
  readonly currentPath = signal('/dashboard');

  private readonly allNavItems: NavItem[] = [
    {label: 'Dashboard', route: '/dashboard', icon: 'dashboard', roles: ['admin', 'hr_manager', 'employee']},
    {label: 'Attendance', route: '/attendance', icon: 'schedule', roles: ['admin', 'hr_manager', 'employee']},
    {label: 'Leaves', route: '/leaves', icon: 'event_note', roles: ['admin', 'hr_manager', 'employee']},
    {label: 'Employees', route: '/employees', icon: 'groups', roles: ['admin', 'hr_manager']},
    {label: 'Reports', route: '/reports', icon: 'analytics', roles: ['admin', 'hr_manager']},
    {label: 'Settings', route: '/settings', icon: 'tune', roles: ['admin']},
  ];

  readonly visibleNavItems = computed(() => {
    const role = this.authStore.activeRole();
    return this.allNavItems.filter((item) => item.roles.includes(role));
  });

  readonly currentPageTitle = computed(() => {
    const path = this.currentPath();
    if (path.startsWith('/attendance')) return 'Attendance & Audit Logs';
    if (path.startsWith('/employees')) return 'Employee Directory';
    if (path.startsWith('/leaves')) return 'Leave Management';
    if (path.startsWith('/reports')) return 'Attendance & Payroll Reports';
    if (path.startsWith('/settings')) return 'Organization & Shift Settings';
    const role = this.authStore.activeRole();
    if (role === 'admin') return 'Admin Operations Overview';
    if (role === 'hr_manager') return 'HR Attendance Overview';
    return 'My Attendance Workspace';
  });

  constructor() {
    effect(() => {
      if (this.authStore.isAuthenticated()) {
        this.store.startSubscriptions();
      } else if (this.authStore.authReady()) {
        this.store.stopSubscriptions();
      }
    });

    this.router.events
      .pipe(filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd))
      .subscribe((ev) => {
        this.currentPath.set(ev.urlAfterRedirects);
        this.mobileSidebarOpen.set(false);
      });
  }

  ngOnInit(): void {
    this.authStore.init();
  }

  formatRoleLabel(role: UserRole): string {
    if (role === 'admin') return 'Administrator';
    if (role === 'hr_manager') return 'HR Manager';
    return 'Employee';
  }

  switchPreviewRole(role: UserRole | null): void {
    this.authStore.setPreviewRole(role);
    this.profileMenuOpen.set(false);
    void this.router.navigateByUrl('/dashboard');
  }

  toggleTheme(): void {
    void this.themeStore.toggleTheme(this.authStore.profile()?.uid);
  }
}
