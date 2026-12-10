import {ChangeDetectionStrategy, Component, effect, inject, signal} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {UserRole} from '../models/attendance.models';
import {AttendanceStore} from '../services/attendance-store';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-settings-page',
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Sub-Navigation Tabs -->
      <div class="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
        @for (t of tabs; track t.id) {
          <button
            type="button"
            (click)="activeTab.set(t.id)"
            class="px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
            [class]="activeTab() === t.id ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
          >
            {{ t.label }}
          </button>
        }
      </div>

      @if (activeTab() === 'office') {
        <!-- Office Working Hours -->
        <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-3xl">
          <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">
            Office Working Hours &amp; Attendance Rules
          </h3>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Configure default shift timings, grace periods, break deductions, and overtime thresholds.
          </p>

          <form [formGroup]="officeForm" (ngSubmit)="saveOffice()" class="mt-5 space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="cfg-company" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Organization Name</label>
                <input id="cfg-company" type="text" formControlName="companyName" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
              </div>
              <div>
                <label for="cfg-shift" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Default Shift</label>
                <select id="cfg-shift" formControlName="defaultShiftId" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                  @for (s of store.shifts(); track s.id) {
                    <option [value]="s.id">{{ s.name }} ({{ s.startTime }} - {{ s.endTime }})</option>
                  }
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label for="cfg-start" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Start Time</label>
                <input id="cfg-start" type="time" formControlName="defaultStartTime" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
              </div>
              <div>
                <label for="cfg-end" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">End Time</label>
                <input id="cfg-end" type="time" formControlName="defaultEndTime" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
              </div>
              <div>
                <label for="cfg-grace" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Grace Period (m)</label>
                <input id="cfg-grace" type="number" formControlName="gracePeriodMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
              </div>
              <div>
                <label for="cfg-break" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Break (m)</label>
                <input id="cfg-break" type="number" formControlName="breakDurationMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="cfg-hours" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Standard Work Hours / Day</label>
                <input id="cfg-hours" type="number" formControlName="standardWorkHours" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
              </div>
              <div>
                <label for="cfg-ot" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Overtime Threshold (min)</label>
                <input id="cfg-ot" type="number" formControlName="overtimeThresholdMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
              </div>
            </div>

            <div class="pt-2">
              <button
                type="submit"
                [disabled]="officeForm.invalid || store.actionBusy()"
                class="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <mat-icon class="text-[16px]! w-4! h-4! leading-4!">save</mat-icon>
                <span>Save Office Configuration</span>
              </button>
            </div>
          </form>
        </section>
      }

      @if (activeTab() === 'shifts') {
        <!-- Shifts -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section class="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Configured Shifts</h3>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (s of store.shifts(); track s.id) {
                <div class="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p class="text-sm font-semibold text-slate-900 dark:text-white">
                      {{ s.name }}
                      @if (s.isOvernight) {
                        <span class="ml-2 text-xs font-medium text-blue-700 dark:text-blue-400">· Overnight</span>
                      }
                      @if (s.isDefault) {
                        <span class="ml-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">· Default</span>
                      }
                    </p>
                    <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {{ s.startTime }} – {{ s.endTime }} · Grace {{ s.graceMinutes }}m · Break {{ s.breakMinutes }}m
                    </p>
                  </div>
                </div>
              }
            </div>
          </section>

          <section class="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Add Shift Schedule</h3>
            <form [formGroup]="shiftForm" (ngSubmit)="saveShift()" class="space-y-3">
              <div>
                <label for="shift-name" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Shift Name</label>
                <input id="shift-name" type="text" formControlName="name" placeholder="Evening Support Shift" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="shift-start" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Start Time</label>
                  <input id="shift-start" type="time" formControlName="startTime" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label for="shift-end" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">End Time</label>
                  <input id="shift-end" type="time" formControlName="endTime" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="shift-grace" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Grace (min)</label>
                  <input id="shift-grace" type="number" formControlName="graceMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label for="shift-break" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Break (min)</label>
                  <input id="shift-break" type="number" formControlName="breakMinutes" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
              </div>
              <label class="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                <input type="checkbox" formControlName="isOvernight" class="rounded" />
                <span>Overnight shift (crosses midnight)</span>
              </label>
              <button
                type="submit"
                [disabled]="shiftForm.invalid || store.actionBusy()"
                class="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <mat-icon class="text-[16px]! w-4! h-4! leading-4!">add</mat-icon>
                <span>Create Shift</span>
              </button>
            </form>
          </section>
        </div>
      }

      @if (activeTab() === 'departments') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section class="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Departments &amp; Managers</h3>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (d of store.departments(); track d.id) {
                <div class="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p class="text-sm font-semibold text-slate-900 dark:text-white">
                      {{ d.name }} <span class="font-mono text-xs text-slate-500">({{ d.code }})</span>
                    </p>
                    <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Manager: {{ d.managerName || 'Unassigned' }} · {{ d.description }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="store.deleteDepartment(d.id)"
                    class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]!">delete</mat-icon>
                  </button>
                </div>
              }
            </div>
          </section>

          <section class="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Create Department</h3>
            <form [formGroup]="deptForm" (ngSubmit)="saveDepartment()" class="space-y-3">
              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label for="dept-name" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Department Name</label>
                  <input id="dept-name" type="text" formControlName="name" placeholder="Finance" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
                </div>
                <div>
                  <label for="dept-code" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Code</label>
                  <input id="dept-code" type="text" formControlName="code" placeholder="FIN" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
              </div>
              <div>
                <label for="dept-mgr" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Assign Manager</label>
                <select id="dept-mgr" formControlName="managerId" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                  @for (e of store.employees(); track e.id) {
                    <option [value]="e.id">{{ e.fullName }} ({{ e.designation }})</option>
                  }
                </select>
              </div>
              <div>
                <label for="dept-desc" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <input id="dept-desc" type="text" formControlName="description" placeholder="Payroll and corporate accounting" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
              </div>
              <button
                type="submit"
                [disabled]="deptForm.invalid || store.actionBusy()"
                class="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <mat-icon class="text-[16px]! w-4! h-4! leading-4!">add</mat-icon>
                <span>Save Department</span>
              </button>
            </form>
          </section>
        </div>
      }

      @if (activeTab() === 'holidays') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section class="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">Holiday Calendar</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">Configured holidays are excluded from absence metrics.</p>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (h of store.holidays(); track h.id) {
                <div class="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p class="text-sm font-semibold text-slate-900 dark:text-white">
                      {{ h.name }}
                      <span class="ml-2 font-mono text-xs text-blue-700 dark:text-blue-400">{{ h.date }}</span>
                    </p>
                    <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {{ h.type.toUpperCase() }} · {{ h.description }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="store.deleteHoliday(h.id)"
                    class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]!">delete</mat-icon>
                  </button>
                </div>
              }
            </div>
          </section>

          <section class="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white mb-4">Add Holiday</h3>
            <form [formGroup]="holidayForm" (ngSubmit)="saveHoliday()" class="space-y-3">
              <div>
                <label for="hol-name" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Holiday Name</label>
                <input id="hol-name" type="text" formControlName="name" placeholder="Founders Day" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="hol-date" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Date</label>
                  <input id="hol-date" type="date" formControlName="date" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label for="hol-type" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Type</label>
                  <select id="hol-type" formControlName="type" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                    <option value="public">Public</option>
                    <option value="company">Company</option>
                    <option value="optional">Optional</option>
                  </select>
                </div>
              </div>
              <div>
                <label for="hol-desc" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <input id="hol-desc" type="text" formControlName="description" placeholder="Company-wide observance" class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
              </div>
              <button
                type="submit"
                [disabled]="holidayForm.invalid || store.actionBusy()"
                class="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <mat-icon class="text-[16px]! w-4! h-4! leading-4!">event</mat-icon>
                <span>Add Holiday</span>
              </button>
            </form>
          </section>
        </div>
      }

      @if (activeTab() === 'roles') {
        <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">User Role &amp; Access Management</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">Assign Admin, HR Manager, or Employee roles to authenticated users.</p>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th class="py-3 px-4">User</th>
                  <th class="py-3 px-4">Email</th>
                  <th class="py-3 px-4">Linked Employee ID</th>
                  <th class="py-3 px-4">Role</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                @for (u of store.users(); track u.uid) {
                  <tr>
                    <td class="py-3 px-4 font-semibold text-slate-900 dark:text-white">{{ u.displayName }}</td>
                    <td class="py-3 px-4 text-slate-600 dark:text-slate-300">{{ u.email }}</td>
                    <td class="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">{{ u.employeeId || 'Unlinked' }}</td>
                    <td class="py-3 px-4">
                      <select
                        [value]="u.role"
                        (change)="onRoleChange(u.uid, u.employeeId, $event)"
                        class="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium"
                      >
                        <option value="admin">Admin</option>
                        <option value="hr_manager">HR Manager</option>
                        <option value="employee">Employee</option>
                      </select>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    </div>
  `,
})
export class SettingsPage {
  readonly store = inject(AttendanceStore);

  readonly activeTab = signal<'office' | 'shifts' | 'departments' | 'holidays' | 'roles'>('office');
  readonly tabs: {id: 'office' | 'shifts' | 'departments' | 'holidays' | 'roles'; label: string}[] = [
    {id: 'office', label: 'Office Hours'},
    {id: 'shifts', label: 'Shifts'},
    {id: 'departments', label: 'Departments'},
    {id: 'holidays', label: 'Holidays'},
    {id: 'roles', label: 'User Roles'},
  ];

  readonly officeForm = new FormGroup({
    companyName: new FormControl('Meridian Technologies', {nonNullable: true, validators: [Validators.required]}),
    defaultShiftId: new FormControl('shift_standard', {nonNullable: true}),
    defaultStartTime: new FormControl('09:00', {nonNullable: true}),
    defaultEndTime: new FormControl('18:00', {nonNullable: true}),
    gracePeriodMinutes: new FormControl(15, {nonNullable: true}),
    breakDurationMinutes: new FormControl(60, {nonNullable: true}),
    standardWorkHours: new FormControl(8, {nonNullable: true}),
    overtimeThresholdMinutes: new FormControl(15, {nonNullable: true}),
  });

  readonly shiftForm = new FormGroup({
    name: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    startTime: new FormControl('09:00', {nonNullable: true, validators: [Validators.required]}),
    endTime: new FormControl('18:00', {nonNullable: true, validators: [Validators.required]}),
    graceMinutes: new FormControl(15, {nonNullable: true}),
    breakMinutes: new FormControl(60, {nonNullable: true}),
    isOvernight: new FormControl(false, {nonNullable: true}),
  });

  readonly deptForm = new FormGroup({
    name: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    code: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    managerId: new FormControl('EMP-1001', {nonNullable: true}),
    description: new FormControl('', {nonNullable: true}),
  });

  readonly holidayForm = new FormGroup({
    name: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    date: new FormControl(this.store.todayDateStr(), {nonNullable: true, validators: [Validators.required]}),
    type: new FormControl<'public' | 'company' | 'optional'>('company', {nonNullable: true}),
    description: new FormControl('', {nonNullable: true}),
  });

  constructor() {
    effect(() => {
      const cfg = this.store.officeConfig();
      if (cfg) {
        this.officeForm.patchValue({
          companyName: cfg.companyName,
          defaultShiftId: cfg.defaultShiftId,
          defaultStartTime: cfg.defaultStartTime,
          defaultEndTime: cfg.defaultEndTime,
          gracePeriodMinutes: cfg.gracePeriodMinutes,
          breakDurationMinutes: cfg.breakDurationMinutes,
          standardWorkHours: cfg.standardWorkHours,
          overtimeThresholdMinutes: cfg.overtimeThresholdMinutes,
        });
      }
    });
  }

  async saveOffice(): Promise<void> {
    if (this.officeForm.invalid) return;
    await this.store.saveOfficeConfig(this.officeForm.getRawValue());
  }

  async saveShift(): Promise<void> {
    if (this.shiftForm.invalid) return;
    const v = this.shiftForm.getRawValue();
    await this.store.saveShift({
      ...v,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      isDefault: false,
    });
    this.shiftForm.controls.name.setValue('');
  }

  async saveDepartment(): Promise<void> {
    if (this.deptForm.invalid) return;
    await this.store.saveDepartment(this.deptForm.getRawValue());
    this.deptForm.reset({name: '', code: '', managerId: 'EMP-1001', description: ''});
  }

  async saveHoliday(): Promise<void> {
    if (this.holidayForm.invalid) return;
    await this.store.saveHoliday(this.holidayForm.getRawValue());
    this.holidayForm.controls.name.setValue('');
    this.holidayForm.controls.description.setValue('');
  }

  onRoleChange(uid: string, employeeId: string, event: Event): void {
    const val = (event.target as HTMLSelectElement).value as UserRole;
    void this.store.updateUserRole(uid, val, employeeId);
  }
}
