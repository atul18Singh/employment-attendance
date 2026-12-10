import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {LeaveRequest, LeaveType} from '../models/attendance.models';
import {AttendanceStore} from '../services/attendance-store';
import {AuthStore} from '../services/auth-store';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-leaves-page',
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Leave Balances & Action Bar -->
      <section class="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Casual Leave</p>
          <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {{ store.currentEmployee()?.leaveBalance?.casual ?? 10 }} days
          </p>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Available balance</p>
        </div>

        <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Sick Leave</p>
          <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {{ store.currentEmployee()?.leaveBalance?.sick ?? 8 }} days
          </p>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Available balance</p>
        </div>

        <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Earned Leave</p>
          <p class="mt-2 font-display text-2xl font-bold text-blue-700 dark:text-blue-400 font-mono tabular-nums">
            {{ store.currentEmployee()?.leaveBalance?.earned ?? 15 }} days
          </p>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Available balance</p>
        </div>

        <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Unpaid Leave Used</p>
          <p class="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {{ store.currentEmployee()?.leaveBalance?.unpaid ?? 0 }} days
          </p>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Year to date</p>
        </div>

        <div class="col-span-2 lg:col-span-1 flex items-center justify-end">
          <button
            type="button"
            (click)="applyModalOpen.set(true)"
            class="w-full h-full min-h-[72px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <mat-icon class="text-[20px]! w-5! h-5! leading-5!">event_available</mat-icon>
            <span>Apply for Leave</span>
          </button>
        </div>
      </section>

      <!-- Filter Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          @for (tab of statusTabs; track tab.value) {
            <button
              type="button"
              (click)="statusFilter.set(tab.value)"
              class="px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
              [class]="statusFilter() === tab.value ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'"
            >
              {{ tab.label }}
            </button>
          }
        </div>
      </div>

      <!-- Leave Applications Table -->
      <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        @if (filteredLeaves().length === 0) {
          <div class="py-12 text-center">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-300">
              No leave applications found.
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Click "Apply for Leave" to submit a new time-off request.
            </p>
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th class="py-3 px-4">Employee</th>
                  <th class="py-3 px-4">Leave Type</th>
                  <th class="py-3 px-4">Dates</th>
                  <th class="py-3 px-4 text-right">Days</th>
                  <th class="py-3 px-4">Reason &amp; Document</th>
                  <th class="py-3 px-4">Status</th>
                  <th class="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                @for (leave of filteredLeaves(); track leave.id) {
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td class="py-3 px-4">
                      <p class="text-xs font-semibold text-slate-900 dark:text-white">{{ leave.employeeName }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ leave.departmentName }} · {{ leave.employeeId }}</p>
                    </td>
                    <td class="py-3 px-4 text-xs font-medium text-slate-800 dark:text-slate-200">
                      {{ formatLeaveType(leave.leaveType) }} Leave
                    </td>
                    <td class="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {{ leave.startDate }} → {{ leave.endDate }}
                    </td>
                    <td class="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white">
                      {{ leave.daysCount }}
                    </td>
                    <td class="py-3 px-4 max-w-xs">
                      <p class="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{{ leave.reason }}</p>
                      @if (leave.attachmentName) {
                        <p class="mt-1 inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400">
                          <mat-icon class="text-[13px]! w-3.5! h-3.5! leading-3.5!">attach_file</mat-icon>
                          <span>{{ leave.attachmentName }}</span>
                        </p>
                      }
                      @if (leave.reviewComment) {
                        <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Note: {{ leave.reviewComment }}
                        </p>
                      }
                    </td>
                    <td class="py-3 px-4">
                      <span class="text-xs font-semibold" [class]="leaveStatusClass(leave.status)">
                        {{ formatLeaveType(leave.status) }}
                      </span>
                    </td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      @if (leave.status === 'pending') {
                        <div class="inline-flex items-center gap-1.5">
                          @if (authStore.isHrOrAdmin()) {
                            <button
                              type="button"
                              (click)="openReviewModal(leave)"
                              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-medium cursor-pointer"
                            >
                              <mat-icon class="text-[14px]! w-3.5! h-3.5! leading-3.5!">fact_check</mat-icon>
                              <span>Review</span>
                            </button>
                          }
                          @if (leave.userId === authStore.profile()?.uid) {
                            <button
                              type="button"
                              (click)="store.cancelLeave(leave)"
                              class="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                          }
                        </div>
                      } @else {
                        <span class="text-[11px] text-slate-400">
                          {{ leave.reviewedByName ? 'By ' + leave.reviewedByName : 'Closed' }}
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <!-- Apply for Leave Modal -->
      @if (applyModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div class="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">
                Apply for Leave
              </h3>
              <button
                type="button"
                (click)="applyModalOpen.set(false)"
                class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <form [formGroup]="leaveForm" (ngSubmit)="submitLeave()" class="space-y-4">
              <div>
                <label for="leave-type" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Leave Type</label>
                <select
                  id="leave-type"
                  formControlName="leaveType"
                  class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="casual">Casual Leave ({{ store.currentEmployee()?.leaveBalance?.casual ?? 10 }}d avail)</option>
                  <option value="sick">Sick Leave ({{ store.currentEmployee()?.leaveBalance?.sick ?? 8 }}d avail)</option>
                  <option value="earned">Earned Leave ({{ store.currentEmployee()?.leaveBalance?.earned ?? 15 }}d avail)</option>
                  <option value="unpaid">Unpaid Leave</option>
                </select>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="leave-start" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Start Date</label>
                  <input
                    id="leave-start"
                    type="date"
                    formControlName="startDate"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label for="leave-end" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">End Date</label>
                  <input
                    id="leave-end"
                    type="date"
                    formControlName="endDate"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div>
                <label for="leave-reason" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Reason</label>
                <textarea
                  id="leave-reason"
                  rows="3"
                  formControlName="reason"
                  placeholder="Provide reason for leave request..."
                  class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                ></textarea>
              </div>

              <div>
                <label for="leave-file" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Supporting Document (Optional, max 150 KB)
                </label>
                <input
                  id="leave-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt"
                  (change)="onFileSelected($event)"
                  class="block w-full text-xs text-slate-600 dark:text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-slate-200 dark:file:bg-slate-800 file:text-slate-800 dark:file:text-slate-200"
                />
                @if (selectedFileName()) {
                  <p class="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                    Attached: {{ selectedFileName() }}
                  </p>
                }
              </div>

              <div class="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  (click)="applyModalOpen.set(false)"
                  class="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="leaveForm.invalid || store.actionBusy()"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <mat-icon class="text-[16px]! w-4! h-4! leading-4!">send</mat-icon>
                  <span>Submit Application</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Review Modal for Admin / HR Manager -->
      @if (reviewingLeave(); as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div class="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">
              Review Leave Application
            </h3>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {{ target.employeeName }} · {{ formatLeaveType(target.leaveType) }} Leave ({{ target.daysCount }} days)
            </p>
            <p class="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300">
              {{ target.reason }}
            </p>

            <div class="mt-4">
              <label for="leave-review-note" class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Review Note</label>
              <input
                id="leave-review-note"
                type="text"
                [formControl]="reviewCommentControl"
                placeholder="Optional approval or rejection comment..."
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div class="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="reviewingLeave.set(null)"
                class="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                (click)="decideLeave('rejected')"
                class="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                <mat-icon class="text-[15px]! w-4! h-4! leading-4!">close</mat-icon>
                <span>Reject</span>
              </button>
              <button
                type="button"
                (click)="decideLeave('approved')"
                class="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <mat-icon class="text-[15px]! w-4! h-4! leading-4!">check</mat-icon>
                <span>Approve</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class LeavesPage {
  readonly store = inject(AttendanceStore);
  readonly authStore = inject(AuthStore);

  readonly statusFilter = signal<'all' | 'pending' | 'approved' | 'rejected' | 'cancelled'>('all');
  readonly applyModalOpen = signal(false);
  readonly reviewingLeave = signal<LeaveRequest | null>(null);
  readonly selectedFileName = signal('');
  readonly selectedFileDataUrl = signal('');

  readonly reviewCommentControl = new FormControl('', {nonNullable: true});

  readonly statusTabs: {label: string; value: 'all' | 'pending' | 'approved' | 'rejected' | 'cancelled'}[] = [
    {label: 'All Requests', value: 'all'},
    {label: 'Pending', value: 'pending'},
    {label: 'Approved', value: 'approved'},
    {label: 'Rejected', value: 'rejected'},
    {label: 'Cancelled', value: 'cancelled'},
  ];

  readonly leaveForm = new FormGroup({
    leaveType: new FormControl<LeaveType>('casual', {nonNullable: true}),
    startDate: new FormControl(this.store.todayDateStr(), {
      nonNullable: true,
      validators: [Validators.required],
    }),
    endDate: new FormControl(this.store.todayDateStr(), {
      nonNullable: true,
      validators: [Validators.required],
    }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3)],
    }),
  });

  readonly filteredLeaves = computed(() => {
    const f = this.statusFilter();
    const list = this.store.leaveRequests();
    return f === 'all' ? list : list.filter((l) => l.status === f);
  });

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 150 * 1024) {
      this.store.showToast('error', 'Document must be smaller than 150 KB.');
      input.value = '';
      return;
    }
    this.selectedFileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.selectedFileDataUrl.set(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async submitLeave(): Promise<void> {
    if (this.leaveForm.invalid) return;
    const v = this.leaveForm.getRawValue();
    await this.store.applyLeave({
      leaveType: v.leaveType,
      startDate: v.startDate,
      endDate: v.endDate,
      reason: v.reason,
      attachmentName: this.selectedFileName(),
      attachmentDataUrl: this.selectedFileDataUrl(),
    });
    this.applyModalOpen.set(false);
    this.leaveForm.controls.reason.setValue('');
    this.selectedFileName.set('');
    this.selectedFileDataUrl.set('');
  }

  openReviewModal(leave: LeaveRequest): void {
    this.reviewingLeave.set(leave);
    this.reviewCommentControl.setValue('');
  }

  async decideLeave(decision: 'approved' | 'rejected'): Promise<void> {
    const leave = this.reviewingLeave();
    if (!leave) return;
    await this.store.reviewLeave(leave, decision, this.reviewCommentControl.value);
    this.reviewingLeave.set(null);
  }

  formatLeaveType(t: string): string {
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  leaveStatusClass(status: string): string {
    switch (status) {
      case 'approved':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'pending':
        return 'text-amber-600 dark:text-amber-400';
      case 'rejected':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-slate-500 dark:text-slate-400';
    }
  }
}
