import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {AttendanceRecord, AttendanceStatus} from '../models/attendance.models';
import {AttendanceStore} from '../services/attendance-store';
import {AuthStore} from '../services/auth-store';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-attendance-page',
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Header & Segmented View Tabs -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div class="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
          <button
            type="button"
            (click)="activeTab.set('logs')"
            class="px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
            [class]="activeTab() === 'logs' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
          >
            Attendance Records
          </button>
          <button
            type="button"
            (click)="activeTab.set('audits')"
            class="px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
            [class]="activeTab() === 'audits' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
          >
            Audit Trail ({{ store.attendanceAudits().length }})
          </button>
        </div>

        @if (authStore.isAdmin()) {
          <button
            type="button"
            (click)="openEditModal(null)"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <mat-icon class="text-[16px]! w-4! h-4! leading-4!">edit_calendar</mat-icon>
            <span>Log / Adjust Attendance</span>
          </button>
        }
      </div>

      @if (activeTab() === 'logs') {
        <!-- Filters -->
        <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="relative">
              <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]! text-slate-400 absolute left-3 top-2.5">search</mat-icon>
              <input
                type="text"
                [formControl]="searchControl"
                placeholder="Search employee or ID..."
                class="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <input
              type="date"
              [formControl]="dateFilterControl"
              class="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
            />

            <select
              [formControl]="deptFilterControl"
              class="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Departments</option>
              @for (d of store.departments(); track d.id) {
                <option [value]="d.id">{{ d.name }}</option>
              }
            </select>

            <div class="flex items-center gap-2">
              <select
                [formControl]="statusFilterControl"
                class="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half Day</option>
                <option value="on_leave">On Leave</option>
                <option value="absent">Absent</option>
              </select>
              <button
                type="button"
                (click)="resetFilters()"
                class="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </section>

        <!-- Attendance Table -->
        <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          @if (filteredAttendance().length === 0) {
            <div class="py-12 text-center">
              <p class="text-sm font-medium text-slate-700 dark:text-slate-300">
                No attendance logs match the selected filters.
              </p>
              <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Adjust the date or status filters to view historical records.
              </p>
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th class="py-3 px-4">Date</th>
                    <th class="py-3 px-4">Employee</th>
                    <th class="py-3 px-4">Department · Shift</th>
                    <th class="py-3 px-4">Clock In</th>
                    <th class="py-3 px-4">Clock Out</th>
                    <th class="py-3 px-4 text-right">Worked</th>
                    <th class="py-3 px-4 text-right">Late / Early / OT</th>
                    <th class="py-3 px-4 text-right">Status</th>
                    @if (authStore.isAdmin()) {
                      <th class="py-3 px-4 text-right">Action</th>
                    }
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  @for (row of filteredAttendance(); track row.id) {
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td class="py-3 px-4 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {{ row.date }}
                      </td>
                      <td class="py-3 px-4">
                        <p class="font-medium text-slate-900 dark:text-white text-xs">{{ row.employeeName }}</p>
                        <p class="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">{{ row.employeeId }}</p>
                      </td>
                      <td class="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {{ row.departmentName }} · {{ row.shiftName }}
                      </td>
                      <td class="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                        {{ row.clockInTimeStr || '—' }}
                      </td>
                      <td class="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                        {{ row.clockOutTimeStr || '—' }}
                      </td>
                      <td class="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-white">
                        {{ store.formatMinutesAsHours(row.totalWorkingMinutes) }}
                      </td>
                      <td class="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {{ row.lateMinutes }}m / {{ row.earlyDepartureMinutes }}m / {{ row.overtimeMinutes }}m
                      </td>
                      <td class="py-3 px-4 text-right whitespace-nowrap">
                        <span class="text-xs font-semibold" [class]="statusClass(row.status)">
                          {{ formatStatus(row.status) }}
                        </span>
                        @if (row.isModifiedByAdmin) {
                          <span class="ml-1 text-[11px] text-slate-400" title="Adjusted by Admin">(Edited)</span>
                        }
                      </td>
                      @if (authStore.isAdmin()) {
                        <td class="py-3 px-4 text-right">
                          <button
                            type="button"
                            (click)="openEditModal(row)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <mat-icon class="text-[14px]! w-3.5! h-3.5! leading-3.5!">edit</mat-icon>
                            <span>Edit</span>
                          </button>
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      } @else {
        <!-- Immutable Audit Trail -->
        <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          @if (store.attendanceAudits().length === 0) {
            <p class="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No attendance audit events logged yet. Clock-ins and admin overrides appear here automatically.
            </p>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th class="py-3 px-4">Date</th>
                    <th class="py-3 px-4">Employee</th>
                    <th class="py-3 px-4">Action</th>
                    <th class="py-3 px-4">Transition</th>
                    <th class="py-3 px-4">Actor</th>
                    <th class="py-3 px-4">Reason</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  @for (audit of store.attendanceAudits(); track audit.id) {
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td class="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">{{ audit.date }}</td>
                      <td class="py-3 px-4 font-medium text-slate-900 dark:text-white">{{ audit.employeeName }} · {{ audit.employeeId }}</td>
                      <td class="py-3 px-4 font-mono text-blue-800 dark:text-blue-400">{{ audit.action }}</td>
                      <td class="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {{ audit.previousStatus || 'none' }} → {{ audit.newStatus }}
                      </td>
                      <td class="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {{ audit.changedByName }} ({{ audit.changedByRole }})
                      </td>
                      <td class="py-3 px-4 text-slate-600 dark:text-slate-400">{{ audit.reason }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }

      <!-- Admin Edit Attendance Modal -->
      @if (editModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div class="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">
                Adjust Attendance Record
              </h3>
              <button
                type="button"
                (click)="editModalOpen.set(false)"
                class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <form [formGroup]="editForm" (ngSubmit)="submitAdminEdit()" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="att-emp" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Employee</label>
                  <select
                    id="att-emp"
                    formControlName="employeeId"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    @for (e of store.employees(); track e.id) {
                      <option [value]="e.id">{{ e.fullName }} ({{ e.employeeCode }})</option>
                    }
                  </select>
                </div>
                <div>
                  <label for="att-date" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Date</label>
                  <input
                    id="att-date"
                    type="date"
                    formControlName="date"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label for="att-in" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Clock In</label>
                  <input
                    id="att-in"
                    type="time"
                    formControlName="clockInTimeStr"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label for="att-out" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Clock Out</label>
                  <input
                    id="att-out"
                    type="time"
                    formControlName="clockOutTimeStr"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label for="att-status" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    id="att-status"
                    formControlName="status"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="present">Present</option>
                    <option value="late">Late</option>
                    <option value="half_day">Half Day</option>
                    <option value="on_leave">On Leave</option>
                    <option value="absent">Absent</option>
                    <option value="holiday">Holiday</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label for="att-worked" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Worked (min)</label>
                  <input id="att-worked" type="number" formControlName="totalWorkingMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label for="att-late" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Late (min)</label>
                  <input id="att-late" type="number" formControlName="lateMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label for="att-early" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Early (min)</label>
                  <input id="att-early" type="number" formControlName="earlyDepartureMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label for="att-ot" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Overtime (min)</label>
                  <input id="att-ot" type="number" formControlName="overtimeMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
              </div>

              <div>
                <label for="att-reason" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Audit Reason (Required)
                </label>
                <input
                  id="att-reason"
                  type="text"
                  formControlName="reason"
                  placeholder="e.g., Corrected missed badge scan"
                  class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div class="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  (click)="editModalOpen.set(false)"
                  class="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="editForm.invalid || store.actionBusy()"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <mat-icon class="text-[16px]! w-4! h-4! leading-4!">save</mat-icon>
                  <span>Save &amp; Log Audit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AttendancePage {
  readonly store = inject(AttendanceStore);
  readonly authStore = inject(AuthStore);

  readonly activeTab = signal<'logs' | 'audits'>('logs');
  readonly editModalOpen = signal(false);

  readonly searchControl = new FormControl('', {nonNullable: true});
  readonly dateFilterControl = new FormControl('', {nonNullable: true});
  readonly deptFilterControl = new FormControl('all', {nonNullable: true});
  readonly statusFilterControl = new FormControl('all', {nonNullable: true});

  readonly searchVal = signal('');
  readonly dateVal = signal('');
  readonly deptVal = signal('all');
  readonly statusVal = signal('all');

  readonly editForm = new FormGroup({
    employeeId: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    date: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    clockInTimeStr: new FormControl('09:00', {nonNullable: true}),
    clockOutTimeStr: new FormControl('18:00', {nonNullable: true}),
    status: new FormControl<AttendanceStatus>('present', {nonNullable: true}),
    totalWorkingMinutes: new FormControl(480, {nonNullable: true}),
    lateMinutes: new FormControl(0, {nonNullable: true}),
    earlyDepartureMinutes: new FormControl(0, {nonNullable: true}),
    overtimeMinutes: new FormControl(0, {nonNullable: true}),
    notes: new FormControl('', {nonNullable: true}),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3)],
    }),
  });

  constructor() {
    this.searchControl.valueChanges.subscribe((v) => this.searchVal.set(v.toLowerCase().trim()));
    this.dateFilterControl.valueChanges.subscribe((v) => this.dateVal.set(v));
    this.deptFilterControl.valueChanges.subscribe((v) => this.deptVal.set(v));
    this.statusFilterControl.valueChanges.subscribe((v) => this.statusVal.set(v));
  }

  readonly filteredAttendance = computed(() => {
    const q = this.searchVal();
    const dt = this.dateVal();
    const dept = this.deptVal();
    const st = this.statusVal();

    return this.store.attendance().filter((row) => {
      if (q && !row.employeeName.toLowerCase().includes(q) && !row.employeeId.toLowerCase().includes(q)) {
        return false;
      }
      if (dt && row.date !== dt) return false;
      if (dept !== 'all' && row.departmentId !== dept) return false;
      if (st !== 'all' && row.status !== st) return false;
      return true;
    });
  });

  resetFilters(): void {
    this.searchControl.setValue('');
    this.dateFilterControl.setValue('');
    this.deptFilterControl.setValue('all');
    this.statusFilterControl.setValue('all');
  }

  openEditModal(row: AttendanceRecord | null): void {
    if (row) {
      this.editForm.setValue({
        employeeId: row.employeeId,
        date: row.date,
        clockInTimeStr: row.clockInTimeStr || '09:00',
        clockOutTimeStr: row.clockOutTimeStr || '18:00',
        status: row.status,
        totalWorkingMinutes: row.totalWorkingMinutes,
        lateMinutes: row.lateMinutes,
        earlyDepartureMinutes: row.earlyDepartureMinutes,
        overtimeMinutes: row.overtimeMinutes,
        notes: row.notes,
        reason: '',
      });
    } else {
      const firstEmp = this.store.employees()[0];
      this.editForm.setValue({
        employeeId: firstEmp?.id ?? '',
        date: this.store.todayDateStr(),
        clockInTimeStr: '09:00',
        clockOutTimeStr: '18:00',
        status: 'present',
        totalWorkingMinutes: 480,
        lateMinutes: 0,
        earlyDepartureMinutes: 0,
        overtimeMinutes: 0,
        notes: '',
        reason: '',
      });
    }
    this.editModalOpen.set(true);
  }

  async submitAdminEdit(): Promise<void> {
    if (this.editForm.invalid) return;
    const v = this.editForm.getRawValue();
    const emp = this.store.employees().find((e) => e.id === v.employeeId);
    if (!emp) return;

    await this.store.adminSaveAttendance({
      employee: emp,
      date: v.date,
      clockInTimeStr: v.clockInTimeStr,
      clockOutTimeStr: v.clockOutTimeStr,
      status: v.status,
      totalWorkingMinutes: Number(v.totalWorkingMinutes) || 0,
      lateMinutes: Number(v.lateMinutes) || 0,
      earlyDepartureMinutes: Number(v.earlyDepartureMinutes) || 0,
      overtimeMinutes: Number(v.overtimeMinutes) || 0,
      notes: v.notes,
      reason: v.reason,
    });
    this.editModalOpen.set(false);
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

  statusClass(status: string): string {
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
}
