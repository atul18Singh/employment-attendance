import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {AttendanceStore} from '../services/attendance-store';
import {AuthStore} from '../services/auth-store';
import {AttendanceChart, ChartDatasetInput} from '../components/attendance-chart';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-dashboard-page',
  imports: [MatIconModule, ReactiveFormsModule, RouterLink, AttendanceChart],
  template: `
    <div class="space-y-6">
      <!-- Clock In / Clock Out Focal Workstation -->
      <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{{ todayFormatted() }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ currentShiftLabel() }}</span>
              @if (store.currentEmployee()) {
                <span aria-hidden="true">·</span>
                <span class="font-mono tabular-nums">{{ store.currentEmployee()?.employeeCode }}</span>
              }
            </div>
            <div class="flex items-baseline gap-4">
              <h2 class="font-display text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                {{ liveTimeStr() }}
              </h2>
              <span class="text-sm font-medium" [class]="attendanceStatusColor()">
                {{ attendanceStatusLabel() }}
              </span>
            </div>
            @if (todayRecord(); as rec) {
              <p class="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                Clock In: {{ rec.clockInTimeStr || '—' }}
                <span class="mx-2 text-slate-300 dark:text-slate-700">|</span>
                Clock Out: {{ rec.clockOutTimeStr || 'Active session' }}
                <span class="mx-2 text-slate-300 dark:text-slate-700">|</span>
                Worked: {{ store.formatMinutesAsHours(rec.totalWorkingMinutes) }}
                @if (rec.lateMinutes > 0) {
                  <span class="mx-2 text-slate-300 dark:text-slate-700">|</span>
                  <span class="text-amber-600 dark:text-amber-400">Late: {{ rec.lateMinutes }}m</span>
                }
                @if (rec.overtimeMinutes > 0) {
                  <span class="mx-2 text-slate-300 dark:text-slate-700">|</span>
                  <span class="text-emerald-600 dark:text-emerald-400">OT: {{ rec.overtimeMinutes }}m</span>
                }
              </p>
            } @else {
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Server-verified timestamps record your shift start and calculate breaks, lateness, and overtime automatically.
              </p>
            }
          </div>

          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="text"
              [formControl]="noteControl"
              placeholder="Optional shift note..."
              class="px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 w-full sm:w-56"
            />
            <button
              type="button"
              [disabled]="!canClockIn() || store.actionBusy()"
              (click)="onClockIn()"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]!">login</mat-icon>
              <span>Clock In</span>
            </button>
            <button
              type="button"
              [disabled]="!canClockOut() || store.actionBusy()"
              (click)="onClockOut()"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]!">logout</mat-icon>
              <span>Clock Out</span>
            </button>
          </div>
        </div>
      </section>

      @if (authStore.isHrOrAdmin()) {
        <!-- Admin / HR Manager KPI Strip -->
        <section class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Total Employees</p>
            <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {{ store.dashboardMetrics().totalEmployees }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Active headcount</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Present Today</p>
            <p class="mt-2 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {{ store.dashboardMetrics().presentToday }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Checked in</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Absent Today</p>
            <p class="mt-2 font-display text-2xl font-bold text-red-600 dark:text-red-400 font-mono tabular-nums">
              {{ store.dashboardMetrics().absentToday }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {{ store.dashboardMetrics().isHolidayToday ? 'Holiday excluded' : 'Unrecorded' }}
            </p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">On Leave</p>
            <p class="mt-2 font-display text-2xl font-bold text-blue-700 dark:text-blue-400 font-mono tabular-nums">
              {{ store.dashboardMetrics().onLeave }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Approved today</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Late Arrivals</p>
            <p class="mt-2 font-display text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
              {{ store.dashboardMetrics().lateArrivals }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Past grace window</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Attendance Rate</p>
            <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {{ store.dashboardMetrics().attendancePercentage }}%
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Excluding leave</p>
          </div>
        </section>

        <!-- Charts Row -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Attendance Overview
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Today's workforce distribution</p>
              </div>
            </div>
            <app-attendance-chart
              type="doughnut"
              [labels]="['On Time', 'Late', 'On Leave', 'Absent']"
              [datasets]="overviewDatasets()"
              [height]="230"
            />
          </div>

          <div class="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Weekly Attendance Trends
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Last 5 working days</p>
              </div>
            </div>
            <app-attendance-chart
              type="line"
              [labels]="weeklyTrendData().labels"
              [datasets]="weeklyTrendData().datasets"
              [height]="230"
            />
          </div>

          <div class="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Department Attendance
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Present vs total by team</p>
              </div>
            </div>
            <app-attendance-chart
              type="bar"
              [labels]="departmentChartData().labels"
              [datasets]="departmentChartData().datasets"
              [height]="230"
            />
          </div>
        </section>

        <!-- Operational Queues -->
        <section class="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <!-- Currently Working -->
          <div class="xl:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Employees Currently Working
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  {{ currentlyWorkingList().length }} active shift sessions today
                </p>
              </div>
              <a
                routerLink="/attendance"
                class="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                View all logs
              </a>
            </div>

            @if (currentlyWorkingList().length === 0) {
              <p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No active open clock-in sessions right now.
              </p>
            } @else {
              <div class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (item of currentlyWorkingList(); track item.id) {
                  <div class="py-3 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <img
                        [src]="getEmployeePhoto(item.employeeId)"
                        [alt]="item.employeeName"
                        referrerpolicy="no-referrer"
                        class="w-9 h-9 rounded-full object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                      />
                      <div class="min-w-0">
                        <p class="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {{ item.employeeName }}
                        </p>
                        <p class="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {{ item.departmentName }} · {{ item.shiftName }}
                        </p>
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-200">
                        In {{ item.clockInTimeStr || '09:00' }}
                      </p>
                      <p class="text-xs" [class]="item.lateMinutes > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'">
                        {{ item.lateMinutes > 0 ? item.lateMinutes + 'm late' : 'On time' }}
                      </p>
                    </div>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Pending Leave Requests -->
          <div class="xl:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Pending Leave Requests
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  {{ pendingLeaves().length }} awaiting decision
                </p>
              </div>
              <a
                routerLink="/leaves"
                class="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Manage leaves
              </a>
            </div>

            @if (pendingLeaves().length === 0) {
              <p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                All leave applications have been reviewed.
              </p>
            } @else {
              <div class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (leave of pendingLeaves().slice(0, 4); track leave.id) {
                  <div class="py-3 space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <p class="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {{ leave.employeeName }}
                        </p>
                        <p class="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {{ formatLeaveType(leave.leaveType) }} · {{ leave.startDate }} ({{ leave.daysCount }}d)
                        </p>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          [disabled]="store.actionBusy()"
                          (click)="store.reviewLeave(leave, 'approved', 'Approved from dashboard')"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          <mat-icon class="text-[14px]! w-3.5! h-3.5! leading-3.5!">check</mat-icon>
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          [disabled]="store.actionBusy()"
                          (click)="store.reviewLeave(leave, 'rejected', 'Declined from dashboard')"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <mat-icon class="text-[14px]! w-3.5! h-3.5! leading-3.5!">close</mat-icon>
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                    <p class="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                      {{ leave.reason }}
                    </p>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Recent Employee Activity -->
          <div class="xl:col-span-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Recent Activity
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Latest attendance logs</p>
              </div>
            </div>

            @if (recentActivity().length === 0) {
              <p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No recent attendance events recorded.
              </p>
            } @else {
              <div class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (rec of recentActivity(); track rec.id) {
                  <div class="py-2.5 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {{ rec.employeeName }}
                      </p>
                      <p class="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {{ rec.date }} · {{ rec.clockInTimeStr || 'Leave' }}
                      </p>
                    </div>
                    <span class="text-xs font-medium shrink-0" [class]="statusTextClass(rec.status)">
                      {{ formatStatus(rec.status) }}
                    </span>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      } @else {
        <!-- Employee Personal Dashboard -->
        <section class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Hours Logged (Month)</p>
            <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {{ personalStats().monthlyHours }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Net excluding breaks</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">On-Time Rate</p>
            <p class="mt-2 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {{ personalStats().onTimeRate }}%
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Within grace period</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Casual &amp; Sick Balance</p>
            <p class="mt-2 font-display text-2xl font-bold text-blue-700 dark:text-blue-400 font-mono tabular-nums">
              {{ store.currentEmployee()?.leaveBalance?.casual ?? 10 }} / {{ store.currentEmployee()?.leaveBalance?.sick ?? 8 }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Days remaining</p>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Earned Leave Balance</p>
            <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {{ store.currentEmployee()?.leaveBalance?.earned ?? 15 }} days
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Available to book</p>
          </div>
        </section>

        <!-- Personal Attendance History with Daily/Weekly/Monthly Filter -->
        <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
            <div>
              <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                Personal Attendance History
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Inspect your daily, weekly, and monthly attendance logs
              </p>
            </div>
            <div class="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                (click)="personalPeriod.set('daily')"
                class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer"
                [class]="personalPeriod() === 'daily' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
              >
                Today
              </button>
              <button
                type="button"
                (click)="personalPeriod.set('weekly')"
                class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer"
                [class]="personalPeriod() === 'weekly' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
              >
                7 Days
              </button>
              <button
                type="button"
                (click)="personalPeriod.set('monthly')"
                class="px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer"
                [class]="personalPeriod() === 'monthly' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
              >
                30 Days
              </button>
            </div>
          </div>

          @if (filteredPersonalLogs().length === 0) {
            <p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No attendance records found for the selected timeframe.
            </p>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th class="py-2.5 pr-4">Date</th>
                    <th class="py-2.5 pr-4">Shift</th>
                    <th class="py-2.5 pr-4">Clock In</th>
                    <th class="py-2.5 pr-4">Clock Out</th>
                    <th class="py-2.5 pr-4 text-right">Worked</th>
                    <th class="py-2.5 pr-4 text-right">Late / OT</th>
                    <th class="py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  @for (row of filteredPersonalLogs(); track row.id) {
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td class="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">{{ row.date }}</td>
                      <td class="py-2.5 pr-4 text-xs text-slate-600 dark:text-slate-300">{{ row.shiftName }}</td>
                      <td class="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">{{ row.clockInTimeStr || '—' }}</td>
                      <td class="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">{{ row.clockOutTimeStr || '—' }}</td>
                      <td class="py-2.5 pr-4 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white">{{ store.formatMinutesAsHours(row.totalWorkingMinutes) }}</td>
                      <td class="py-2.5 pr-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                        {{ row.lateMinutes }}m / {{ row.overtimeMinutes }}m
                      </td>
                      <td class="py-2.5 text-right text-xs font-semibold" [class]="statusTextClass(row.status)">
                        {{ formatStatus(row.status) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class DashboardPage implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  readonly store = inject(AttendanceStore);
  readonly authStore = inject(AuthStore);

  readonly noteControl = new FormControl('', {nonNullable: true});
  readonly personalPeriod = signal<'daily' | 'weekly' | 'monthly'>('weekly');
  readonly liveNow = signal(new Date());

  private clockInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.clockInterval = setInterval(() => {
        this.liveNow.set(new Date());
      }, 1000);
    }
  }

  ngOnDestroy(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
    }
  }

  readonly liveTimeStr = computed(() => {
    const d = this.liveNow();
    return d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'});
  });

  readonly todayFormatted = computed(() => {
    return this.liveNow().toLocaleDateString([], {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  });

  readonly currentShiftLabel = computed(() => {
    const emp = this.store.currentEmployee();
    const shift =
      this.store.shifts().find((s) => s.id === emp?.shiftId) ??
      this.store.shifts().find((s) => s.isDefault);
    if (!shift) return 'Standard Day Shift · 09:00 – 18:00';
    return `${shift.name} · ${shift.startTime} – ${shift.endTime}`;
  });

  readonly todayRecord = computed(() => this.store.todayAttendanceForCurrentUser());

  readonly canClockIn = computed(() => Boolean(this.store.currentEmployee()) && !this.todayRecord());
  readonly canClockOut = computed(() => {
    const rec = this.todayRecord();
    return Boolean(rec && rec.clockInAt && !rec.clockOutAt);
  });

  readonly attendanceStatusLabel = computed(() => {
    const rec = this.todayRecord();
    if (!rec) return 'Not Clocked In';
    if (rec.clockOutAt) return 'Shift Completed';
    return rec.status === 'late' ? 'Clocked In (Late)' : 'Currently Working';
  });

  readonly attendanceStatusColor = computed(() => {
    const rec = this.todayRecord();
    if (!rec) return 'text-slate-500 dark:text-slate-400';
    if (rec.clockOutAt) return 'text-blue-700 dark:text-blue-400';
    return rec.status === 'late'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';
  });

  readonly overviewDatasets = computed<ChartDatasetInput[]>(() => {
    const m = this.store.dashboardMetrics();
    const onTime = Math.max(0, m.presentToday - m.lateArrivals);
    return [
      {
        label: 'Headcount',
        data: [onTime, m.lateArrivals, m.onLeave, m.absentToday],
        backgroundColor: ['#16A34A', '#D97706', '#1E3A8A', '#DC2626'],
      },
    ];
  });

  readonly weeklyTrendData = computed(() => {
    const allLogs = this.store.attendance();
    const dates = Array.from(new Set(allLogs.map((a) => a.date)))
      .sort()
      .slice(-5);

    const presentSeries = dates.map(
      (dt) =>
        allLogs.filter((a) => a.date === dt && (a.status === 'present' || a.status === 'half_day'))
          .length,
    );
    const lateSeries = dates.map(
      (dt) => allLogs.filter((a) => a.date === dt && a.status === 'late').length,
    );

    return {
      labels: dates.map((d) => d.slice(5)),
      datasets: [
        {
          label: 'On Time',
          data: presentSeries,
          borderColor: '#0F294A',
          backgroundColor: 'rgba(15, 41, 74, 0.12)',
          fill: true,
          tension: 0.3,
        },
        {
          label: 'Late',
          data: lateSeries,
          borderColor: '#D97706',
          backgroundColor: 'rgba(217, 119, 6, 0.12)',
          fill: false,
          tension: 0.3,
        },
      ] as ChartDatasetInput[],
    };
  });

  readonly departmentChartData = computed(() => {
    const depts = this.store.departments();
    const today = this.store.todayDateStr();
    const todayLogs = this.store.attendance().filter((a) => a.date === today);
    const roster = this.store.employeePublic();

    const labels = depts.map((d) => d.code || d.name);
    const presentCounts = depts.map(
      (d) =>
        todayLogs.filter(
          (a) =>
            a.departmentId === d.id &&
            (a.status === 'present' || a.status === 'late' || a.status === 'half_day'),
        ).length,
    );
    const totalCounts = depts.map(
      (d) => roster.filter((e) => e.departmentId === d.id && e.status !== 'inactive').length,
    );

    return {
      labels,
      datasets: [
        {
          label: 'Present Today',
          data: presentCounts,
          backgroundColor: '#1E3A8A',
          borderRadius: 4,
        },
        {
          label: 'Team Size',
          data: totalCounts,
          backgroundColor: '#94A3B8',
          borderRadius: 4,
        },
      ] as ChartDatasetInput[],
    };
  });

  readonly currentlyWorkingList = computed(() => {
    const today = this.store.todayDateStr();
    return this.store.attendance().filter((a) => a.date === today && a.clockInAt && !a.clockOutAt);
  });

  readonly pendingLeaves = computed(() =>
    this.store.leaveRequests().filter((l) => l.status === 'pending'),
  );

  readonly recentActivity = computed(() => this.store.attendance().slice(0, 6));

  readonly filteredPersonalLogs = computed(() => {
    const emp = this.store.currentEmployee();
    if (!emp) return [];
    const logs = this.store.attendance().filter((a) => a.employeeId === emp.id);
    const period = this.personalPeriod();
    const today = this.store.todayDateStr();
    if (period === 'daily') {
      return logs.filter((l) => l.date === today);
    }
    const daysBack = period === 'weekly' ? 7 : 30;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysBack);
    const cutoffStr = this.store.formatDateYmd(cutoff);
    return logs.filter((l) => l.date >= cutoffStr);
  });

  readonly personalStats = computed(() => {
    const emp = this.store.currentEmployee();
    if (!emp) return {monthlyHours: '0h 00m', onTimeRate: 100};
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const cutoffStr = this.store.formatDateYmd(cutoff);
    const logs = this.store
      .attendance()
      .filter((a) => a.employeeId === emp.id && a.date >= cutoffStr);
    const totalMin = logs.reduce((acc, l) => acc + (l.totalWorkingMinutes || 0), 0);
    const workedDays = logs.filter((l) => l.status === 'present' || l.status === 'late' || l.status === 'half_day');
    const onTimeDays = workedDays.filter((l) => l.status === 'present').length;
    const onTimeRate = workedDays.length ? Math.round((onTimeDays / workedDays.length) * 100) : 100;
    return {
      monthlyHours: this.store.formatMinutesAsHours(totalMin),
      onTimeRate,
    };
  });

  getEmployeePhoto(employeeId: string): string {
    const pub = this.store.employeePublic().find((e) => e.id === employeeId);
    return pub?.photoUrl || '/src/assets/images/avatar_engineering_lead_1796374505212.jpg';
  }

  onClockIn(): void {
    void this.store.clockIn(this.noteControl.value);
    this.noteControl.setValue('');
  }

  onClockOut(): void {
    void this.store.clockOut(this.noteControl.value);
    this.noteControl.setValue('');
  }

  formatStatus(status: string): string {
    switch (status) {
      case 'present':
        return 'Present';
      case 'late':
        return 'Late';
      case 'half_day':
        return 'Half Day';
      case 'on_leave':
        return 'On Leave';
      case 'holiday':
        return 'Holiday';
      default:
        return 'Absent';
    }
  }

  statusTextClass(status: string): string {
    switch (status) {
      case 'present':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'late':
        return 'text-amber-600 dark:text-amber-400';
      case 'on_leave':
        return 'text-blue-700 dark:text-blue-400';
      case 'holiday':
        return 'text-slate-500 dark:text-slate-400';
      default:
        return 'text-red-600 dark:text-red-400';
    }
  }

  formatLeaveType(t: string): string {
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
}
