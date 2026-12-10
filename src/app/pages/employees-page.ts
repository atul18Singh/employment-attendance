import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {Employee, GENERATED_AVATARS} from '../models/attendance.models';
import {AttendanceStore} from '../services/attendance-store';
import {AuthStore} from '../services/auth-store';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-employees-page',
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Toolbar -->
      <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div class="relative">
            <mat-icon class="text-[18px]! w-[18px]! h-[18px]! leading-[18px]! text-slate-400 absolute left-3 top-2.5">search</mat-icon>
            <input
              type="text"
              [formControl]="searchControl"
              placeholder="Search name, code, designation..."
              class="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            [formControl]="deptControl"
            class="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Departments</option>
            @for (d of store.departments(); track d.id) {
              <option [value]="d.id">{{ d.name }}</option>
            }
          </select>

          <select
            [formControl]="statusControl"
            class="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="on_leave">On Leave</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        @if (authStore.isAdmin()) {
          <button
            type="button"
            (click)="openEmployeeModal(null)"
            class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <mat-icon class="text-[16px]! w-4! h-4! leading-4!">person_add</mat-icon>
            <span>Add Employee</span>
          </button>
        }
      </section>

      <!-- Directory Table -->
      <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        @if (filteredEmployees().length === 0) {
          <div class="py-12 text-center">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-300">
              No employees found matching your search.
            </p>
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th class="py-3 px-4">Employee</th>
                  <th class="py-3 px-4">Department &amp; Role</th>
                  <th class="py-3 px-4">Contact</th>
                  <th class="py-3 px-4">Assigned Shift</th>
                  <th class="py-3 px-4">Joined</th>
                  <th class="py-3 px-4">Status</th>
                  <th class="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                @for (emp of filteredEmployees(); track emp.id) {
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td class="py-3 px-4">
                      <div class="flex items-center gap-3">
                        <img
                          [src]="emp.photoUrl"
                          [alt]="emp.fullName"
                          referrerpolicy="no-referrer"
                          class="w-9 h-9 rounded-full object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                        />
                        <div>
                          <p class="font-semibold text-slate-900 dark:text-white text-xs">{{ emp.fullName }}</p>
                          <p class="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">{{ emp.employeeCode }}</p>
                        </div>
                      </div>
                    </td>
                    <td class="py-3 px-4">
                      <p class="text-xs font-medium text-slate-900 dark:text-slate-200">{{ emp.designation }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ emp.departmentName }}</p>
                    </td>
                    <td class="py-3 px-4">
                      <p class="text-xs text-slate-700 dark:text-slate-300">{{ emp.email }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">{{ emp.phone || '—' }}</p>
                    </td>
                    <td class="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">{{ emp.shiftName }}</td>
                    <td class="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">{{ emp.joiningDate }}</td>
                    <td class="py-3 px-4">
                      <span class="text-xs font-semibold" [class]="statusClass(emp.status)">
                        {{ formatStatus(emp.status) }}
                      </span>
                    </td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          (click)="selectedProfile.set(emp)"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <mat-icon class="text-[14px]! w-3.5! h-3.5! leading-3.5!">visibility</mat-icon>
                          <span>Profile</span>
                        </button>
                        @if (authStore.isAdmin()) {
                          <button
                            type="button"
                            (click)="openEmployeeModal(emp)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <mat-icon class="text-[14px]! w-3.5! h-3.5! leading-3.5!">edit</mat-icon>
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            (click)="store.deactivateEmployee(emp)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-medium text-amber-700 dark:text-amber-400 cursor-pointer"
                          >
                            <span>{{ emp.status === 'inactive' ? 'Activate' : 'Deactivate' }}</span>
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <!-- Employee Profile & Attendance History Drawer -->
      @if (selectedProfile(); as emp) {
        <div class="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
          <div class="w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto p-6">
            <div class="flex items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div class="flex items-center gap-4">
                <img
                  [src]="emp.photoUrl"
                  [alt]="emp.fullName"
                  referrerpolicy="no-referrer"
                  class="w-14 h-14 rounded-full object-cover bg-slate-200 dark:bg-slate-800"
                />
                <div>
                  <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">{{ emp.fullName }}</h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400">
                    {{ emp.designation }} · {{ emp.departmentName }} · <span class="font-mono">{{ emp.employeeCode }}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                (click)="selectedProfile.set(null)"
                class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="py-5 grid grid-cols-2 gap-4 text-xs border-b border-slate-200 dark:border-slate-800">
              <div>
                <p class="text-slate-500 dark:text-slate-400">Email</p>
                <p class="mt-0.5 font-medium text-slate-900 dark:text-white">{{ emp.email }}</p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">Phone</p>
                <p class="mt-0.5 font-mono text-slate-900 dark:text-white">{{ emp.phone || '—' }}</p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">Assigned Shift</p>
                <p class="mt-0.5 font-medium text-slate-900 dark:text-white">{{ emp.shiftName }}</p>
              </div>
              <div>
                <p class="text-slate-500 dark:text-slate-400">Leave Balances (C / S / E)</p>
                <p class="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-white">
                  {{ emp.leaveBalance.casual }}d / {{ emp.leaveBalance.sick }}d / {{ emp.leaveBalance.earned }}d
                </p>
              </div>
            </div>

            <div class="pt-5">
              <h4 class="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Attendance History
              </h4>
              @if (profileAttendance().length === 0) {
                <p class="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  No attendance logs recorded for this employee yet.
                </p>
              } @else {
                <div class="divide-y divide-slate-100 dark:divide-slate-800">
                  @for (log of profileAttendance(); track log.id) {
                    <div class="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p class="font-mono tabular-nums font-medium text-slate-900 dark:text-white">{{ log.date }}</p>
                        <p class="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {{ log.clockInTimeStr || '—' }} → {{ log.clockOutTimeStr || '—' }}
                        </p>
                      </div>
                      <div class="text-right">
                        <p class="font-semibold" [class]="statusClass(log.status)">{{ formatStatus(log.status) }}</p>
                        <p class="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {{ store.formatMinutesAsHours(log.totalWorkingMinutes) }}
                        </p>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- Add / Edit Employee Modal -->
      @if (modalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div class="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">
                {{ editingEmployee() ? 'Edit Employee' : 'Add New Employee' }}
              </h3>
              <button
                type="button"
                (click)="modalOpen.set(false)"
                class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <form [formGroup]="empForm" (ngSubmit)="submitEmployee()" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="emp-code" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Employee ID</label>
                  <input
                    id="emp-code"
                    type="text"
                    formControlName="employeeCode"
                    [readonly]="!!editingEmployee()"
                    placeholder="EMP-1007"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label for="emp-name" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                  <input
                    id="emp-name"
                    type="text"
                    formControlName="fullName"
                    placeholder="Jordan Alvarez"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="emp-email" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Corporate Email</label>
                  <input
                    id="emp-email"
                    type="email"
                    formControlName="email"
                    placeholder="jordan@meridian.io"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label for="emp-phone" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone Number</label>
                  <input
                    id="emp-phone"
                    type="text"
                    formControlName="phone"
                    placeholder="+1 (415) 555-0192"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="emp-dept" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                  <select
                    id="emp-dept"
                    formControlName="departmentId"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    @for (d of store.departments(); track d.id) {
                      <option [value]="d.id">{{ d.name }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label for="emp-desig" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Designation</label>
                  <input
                    id="emp-desig"
                    type="text"
                    formControlName="designation"
                    placeholder="Staff Software Engineer"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label for="emp-shift" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Assigned Shift</label>
                  <select
                    id="emp-shift"
                    formControlName="shiftId"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    @for (s of store.shifts(); track s.id) {
                      <option [value]="s.id">{{ s.name }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label for="emp-join" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Joining Date</label>
                  <input
                    id="emp-join"
                    type="date"
                    formControlName="joiningDate"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label for="emp-status" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    id="emp-status"
                    formControlName="status"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <span class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Profile Photo</span>
                <div class="flex flex-wrap items-center gap-3">
                  @for (img of avatars; track img) {
                    <button
                      type="button"
                      (click)="empForm.controls.photoUrl.setValue(img)"
                      class="rounded-full p-0.5 border-2 transition-colors cursor-pointer"
                      [class]="empForm.controls.photoUrl.value === img ? 'border-[#0F294A] dark:border-blue-500' : 'border-transparent'"
                    >
                      <img [src]="img" alt="Portrait option" referrerpolicy="no-referrer" class="w-10 h-10 rounded-full object-cover" />
                    </button>
                  }
                </div>
              </div>

              <div class="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                @if (editingEmployee(); as existing) {
                  <button
                    type="button"
                    (click)="removeEmployee(existing.id)"
                    class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <mat-icon class="text-[16px]! w-4! h-4! leading-4!">delete</mat-icon>
                    <span>Delete Employee</span>
                  </button>
                } @else {
                  <span></span>
                }

                <div class="flex items-center gap-3">
                  <button
                    type="button"
                    (click)="modalOpen.set(false)"
                    class="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    [disabled]="empForm.invalid || store.actionBusy()"
                    class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <mat-icon class="text-[16px]! w-4! h-4! leading-4!">save</mat-icon>
                    <span>Save Employee</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class EmployeesPage {
  readonly store = inject(AttendanceStore);
  readonly authStore = inject(AuthStore);
  readonly avatars = GENERATED_AVATARS;

  readonly searchControl = new FormControl('', {nonNullable: true});
  readonly deptControl = new FormControl('all', {nonNullable: true});
  readonly statusControl = new FormControl('all', {nonNullable: true});

  readonly searchVal = signal('');
  readonly deptVal = signal('all');
  readonly statusVal = signal('all');

  readonly modalOpen = signal(false);
  readonly editingEmployee = signal<Employee | null>(null);
  readonly selectedProfile = signal<Employee | null>(null);

  readonly empForm = new FormGroup({
    employeeCode: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    fullName: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    email: new FormControl('', {nonNullable: true, validators: [Validators.required, Validators.email]}),
    phone: new FormControl('', {nonNullable: true}),
    departmentId: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    designation: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    shiftId: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    joiningDate: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    status: new FormControl<'active' | 'inactive' | 'on_leave'>('active', {nonNullable: true}),
    photoUrl: new FormControl<string>(GENERATED_AVATARS[0], {nonNullable: true}),
  });

  constructor() {
    this.searchControl.valueChanges.subscribe((v) => this.searchVal.set(v.toLowerCase().trim()));
    this.deptControl.valueChanges.subscribe((v) => this.deptVal.set(v));
    this.statusControl.valueChanges.subscribe((v) => this.statusVal.set(v));
  }

  readonly filteredEmployees = computed(() => {
    const q = this.searchVal();
    const dept = this.deptVal();
    const st = this.statusVal();

    return this.store.employees().filter((e) => {
      if (
        q &&
        !e.fullName.toLowerCase().includes(q) &&
        !e.employeeCode.toLowerCase().includes(q) &&
        !e.designation.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (dept !== 'all' && e.departmentId !== dept) return false;
      if (st !== 'all' && e.status !== st) return false;
      return true;
    });
  });

  readonly profileAttendance = computed(() => {
    const emp = this.selectedProfile();
    if (!emp) return [];
    return this.store.attendance().filter((a) => a.employeeId === emp.id).slice(0, 20);
  });

  openEmployeeModal(emp: Employee | null): void {
    this.editingEmployee.set(emp);
    if (emp) {
      this.empForm.setValue({
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        email: emp.email,
        phone: emp.phone,
        departmentId: emp.departmentId,
        designation: emp.designation,
        shiftId: emp.shiftId,
        joiningDate: emp.joiningDate,
        status: emp.status,
        photoUrl: emp.photoUrl,
      });
    } else {
      const nextCode = `EMP-${1001 + this.store.employees().length}`;
      this.empForm.setValue({
        employeeCode: nextCode,
        fullName: '',
        email: '',
        phone: '',
        departmentId: this.store.departments()[0]?.id ?? 'dept_eng',
        designation: '',
        shiftId: this.store.shifts()[0]?.id ?? 'shift_standard',
        joiningDate: this.store.todayDateStr(),
        status: 'active',
        photoUrl: GENERATED_AVATARS[0],
      });
    }
    this.modalOpen.set(true);
  }

  async submitEmployee(): Promise<void> {
    if (this.empForm.invalid) return;
    const v = this.empForm.getRawValue();
    await this.store.saveEmployee({
      id: this.editingEmployee()?.id,
      ...v,
    });
    this.modalOpen.set(false);
  }

  async removeEmployee(id: string): Promise<void> {
    await this.store.deleteEmployee(id);
    this.modalOpen.set(false);
  }

  formatStatus(status: string): string {
    if (status === 'on_leave') return 'On Leave';
    return status === 'active' ? 'Active' : 'Inactive';
  }

  statusClass(status: string): string {
    if (status === 'active' || status === 'present') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'on_leave' || status === 'late') return 'text-amber-600 dark:text-amber-400';
    return 'text-slate-500 dark:text-slate-400';
  }
}
