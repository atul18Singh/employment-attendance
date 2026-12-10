import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {AttendanceStore} from '../services/attendance-store';
import {ReportExporter} from '../services/report-exporter';

type ReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'employee'
  | 'department'
  | 'late'
  | 'overtime'
  | 'leave';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-reports-page',
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Report Type Selector & Export Actions -->
      <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div class="flex flex-wrap gap-1.5">
            @for (rt of reportTypes; track rt.id) {
              <button
                type="button"
                (click)="activeReport.set(rt.id)"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                [class]="activeReport() === rt.id ? 'bg-[#0F294A] dark:bg-blue-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'"
              >
                {{ rt.label }}
              </button>
            }
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              [disabled]="exportBusy()"
              (click)="exportFile('csv')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <mat-icon class="text-[16px]! w-4! h-4! leading-4!">download</mat-icon>
              <span>CSV</span>
            </button>
            <button
              type="button"
              [disabled]="exportBusy()"
              (click)="exportFile('xlsx')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer whitespace-nowrap"
            >
              <mat-icon class="text-[16px]! w-4! h-4! leading-4!">table_view</mat-icon>
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              [disabled]="exportBusy()"
              (click)="exportFile('pdf')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <mat-icon class="text-[16px]! w-4! h-4! leading-4!">picture_as_pdf</mat-icon>
              <span>PDF Report</span>
            </button>
          </div>
        </div>

        <!-- Report Filters -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label for="rep-start" class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Start Date</label>
            <input
              id="rep-start"
              type="date"
              [formControl]="startDateControl"
              class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
            />
          </div>
          <div>
            <label for="rep-end" class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">End Date</label>
            <input
              id="rep-end"
              type="date"
              [formControl]="endDateControl"
              class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
            />
          </div>
          <div>
            <label for="rep-dept" class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Department</label>
            <select
              id="rep-dept"
              [formControl]="deptControl"
              class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Departments</option>
              @for (d of store.departments(); track d.id) {
                <option [value]="d.id">{{ d.name }}</option>
              }
            </select>
          </div>
          <div>
            <label for="rep-emp" class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Employee</label>
            <select
              id="rep-emp"
              [formControl]="employeeControl"
              class="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Employees</option>
              @for (e of store.employees(); track e.id) {
                <option [value]="e.id">{{ e.fullName }}</option>
              }
            </select>
          </div>
          <div>
            <label for="rep-status" class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Status</label>
            <select
              id="rep-status"
              [formControl]="statusControl"
              class="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="on_leave">On Leave</option>
              <option value="absent">Absent</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Report Output Table -->
      <section class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 class="font-display text-base font-bold text-slate-900 dark:text-white">
              {{ reportData().title }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {{ reportData().rows.length }} record(s) · {{ startDateVal() }} to {{ endDateVal() }}
            </p>
          </div>
        </div>

        @if (reportData().rows.length === 0) {
          <p class="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No report records found for the active filter criteria.
          </p>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  @for (col of reportData().columns; track col) {
                    <th class="py-3 px-4 whitespace-nowrap">{{ col }}</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                @for (row of reportData().rows; track $index) {
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    @for (cell of row; track $index) {
                      <td class="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {{ cell }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
})
export class ReportsPage {
  readonly store = inject(AttendanceStore);
  private readonly exporter = inject(ReportExporter);

  readonly activeReport = signal<ReportType>('daily');
  readonly exportBusy = signal(false);

  readonly reportTypes: {id: ReportType; label: string}[] = [
    {id: 'daily', label: 'Daily Report'},
    {id: 'weekly', label: 'Weekly Report'},
    {id: 'monthly', label: 'Monthly Report'},
    {id: 'employee', label: 'Employee-wise'},
    {id: 'department', label: 'Department-wise'},
    {id: 'late', label: 'Late Arrivals'},
    {id: 'overtime', label: 'Overtime'},
    {id: 'leave', label: 'Leave Report'},
  ];

  readonly startDateControl = new FormControl(this.defaultStartDate(), {nonNullable: true});
  readonly endDateControl = new FormControl(this.store.todayDateStr(), {nonNullable: true});
  readonly deptControl = new FormControl('all', {nonNullable: true});
  readonly employeeControl = new FormControl('all', {nonNullable: true});
  readonly statusControl = new FormControl('all', {nonNullable: true});

  readonly startDateVal = signal(this.defaultStartDate());
  readonly endDateVal = signal(this.store.todayDateStr());
  readonly deptVal = signal('all');
  readonly empVal = signal('all');
  readonly statusVal = signal('all');

  constructor() {
    this.startDateControl.valueChanges.subscribe((v) => this.startDateVal.set(v));
    this.endDateControl.valueChanges.subscribe((v) => this.endDateVal.set(v));
    this.deptControl.valueChanges.subscribe((v) => this.deptVal.set(v));
    this.employeeControl.valueChanges.subscribe((v) => this.empVal.set(v));
    this.statusControl.valueChanges.subscribe((v) => this.statusVal.set(v));
  }

  private defaultStartDate(): string {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return this.store.formatDateYmd(d);
  }

  private filteredLogs = computed(() => {
    const type = this.activeReport();
    const today = this.store.todayDateStr();
    let start = this.startDateVal();
    const end = this.endDateVal();

    if (type === 'daily') {
      start = end || today;
    } else if (type === 'weekly') {
      const d = new Date(`${end || today}T00:00:00`);
      d.setDate(d.getDate() - 6);
      start = this.store.formatDateYmd(d);
    } else if (type === 'monthly') {
      const d = new Date(`${end || today}T00:00:00`);
      d.setDate(d.getDate() - 29);
      start = this.store.formatDateYmd(d);
    }

    const dept = this.deptVal();
    const emp = this.empVal();
    const st = this.statusVal();

    return this.store.attendance().filter((a) => {
      if (start && a.date < start) return false;
      if (end && a.date > end) return false;
      if (dept !== 'all' && a.departmentId !== dept) return false;
      if (emp !== 'all' && a.employeeId !== emp) return false;
      if (st !== 'all' && a.status !== st) return false;
      return true;
    });
  });

  readonly reportData = computed<{
    title: string;
    columns: string[];
    rows: (string | number)[][];
  }>(() => {
    const type = this.activeReport();
    const logs = this.filteredLogs();

    if (type === 'leave') {
      const dept = this.deptVal();
      const emp = this.empVal();
      const leaves = this.store.leaveRequests().filter((l) => {
        if (dept !== 'all' && l.departmentId !== dept) return false;
        if (emp !== 'all' && l.employeeId !== emp) return false;
        return true;
      });
      return {
        title: 'Leave Utilization Report',
        columns: ['Employee ID', 'Employee', 'Department', 'Type', 'Start Date', 'End Date', 'Days', 'Status'],
        rows: leaves.map((l) => [
          l.employeeId,
          l.employeeName,
          l.departmentName,
          l.leaveType.toUpperCase(),
          l.startDate,
          l.endDate,
          l.daysCount,
          l.status.toUpperCase(),
        ]),
      };
    }

    if (type === 'employee') {
      const byEmp = new Map<
        string,
        {name: string; dept: string; present: number; late: number; totalMin: number; otMin: number}
      >();
      for (const l of logs) {
        const cur = byEmp.get(l.employeeId) ?? {
          name: l.employeeName,
          dept: l.departmentName,
          present: 0,
          late: 0,
          totalMin: 0,
          otMin: 0,
        };
        if (l.status === 'present' || l.status === 'late' || l.status === 'half_day') cur.present++;
        if (l.lateMinutes > 0 || l.status === 'late') cur.late++;
        cur.totalMin += l.totalWorkingMinutes;
        cur.otMin += l.overtimeMinutes;
        byEmp.set(l.employeeId, cur);
      }
      return {
        title: 'Employee-wise Attendance Summary',
        columns: ['Employee ID', 'Name', 'Department', 'Days Present', 'Late Days', 'Total Hours', 'Overtime Hours'],
        rows: Array.from(byEmp.entries()).map(([id, v]) => [
          id,
          v.name,
          v.dept,
          v.present,
          v.late,
          (v.totalMin / 60).toFixed(1),
          (v.otMin / 60).toFixed(1),
        ]),
      };
    }

    if (type === 'department') {
      const byDept = new Map<string, {name: string; logs: number; present: number; late: number; otMin: number}>();
      for (const l of logs) {
        const cur = byDept.get(l.departmentId) ?? {
          name: l.departmentName,
          logs: 0,
          present: 0,
          late: 0,
          otMin: 0,
        };
        cur.logs++;
        if (l.status === 'present' || l.status === 'late' || l.status === 'half_day') cur.present++;
        if (l.lateMinutes > 0 || l.status === 'late') cur.late++;
        cur.otMin += l.overtimeMinutes;
        byDept.set(l.departmentId, cur);
      }
      return {
        title: 'Department-wise Attendance Report',
        columns: ['Department', 'Total Records', 'Present / Worked', 'Late Arrivals', 'Attendance %', 'Overtime Hours'],
        rows: Array.from(byDept.values()).map((d) => [
          d.name,
          d.logs,
          d.present,
          d.late,
          d.logs ? `${Math.round((d.present / d.logs) * 100)}%` : '0%',
          (d.otMin / 60).toFixed(1),
        ]),
      };
    }

    if (type === 'late') {
      const lateRows = logs.filter((l) => l.lateMinutes > 0 || l.status === 'late');
      return {
        title: 'Late Arrival Report',
        columns: ['Date', 'Employee ID', 'Employee', 'Department', 'Shift', 'Clock In', 'Late (Min)'],
        rows: lateRows.map((l) => [
          l.date,
          l.employeeId,
          l.employeeName,
          l.departmentName,
          l.shiftName,
          l.clockInTimeStr || '—',
          l.lateMinutes,
        ]),
      };
    }

    if (type === 'overtime') {
      const otRows = logs.filter((l) => l.overtimeMinutes > 0);
      return {
        title: 'Overtime & Payroll Hours Report',
        columns: ['Date', 'Employee ID', 'Employee', 'Department', 'Worked Hours', 'Overtime (Min)', 'Overtime Hours'],
        rows: otRows.map((l) => [
          l.date,
          l.employeeId,
          l.employeeName,
          l.departmentName,
          (l.totalWorkingMinutes / 60).toFixed(1),
          l.overtimeMinutes,
          (l.overtimeMinutes / 60).toFixed(2),
        ]),
      };
    }

    const titleMap: Record<string, string> = {
      daily: 'Daily Attendance Report',
      weekly: 'Weekly Attendance Report',
      monthly: 'Monthly Attendance Report',
    };

    return {
      title: titleMap[type] ?? 'Attendance Report',
      columns: ['Date', 'Employee ID', 'Employee', 'Department', 'Clock In', 'Clock Out', 'Worked', 'Late (m)', 'OT (m)', 'Status'],
      rows: logs.map((l) => [
        l.date,
        l.employeeId,
        l.employeeName,
        l.departmentName,
        l.clockInTimeStr || '—',
        l.clockOutTimeStr || '—',
        this.store.formatMinutesAsHours(l.totalWorkingMinutes),
        l.lateMinutes,
        l.overtimeMinutes,
        l.status.toUpperCase(),
      ]),
    };
  });

  async exportFile(format: 'csv' | 'xlsx' | 'pdf'): Promise<void> {
    const data = this.reportData();
    if (data.rows.length === 0) {
      this.store.showToast('info', 'No rows available to export for the current filters.');
      return;
    }

    this.exportBusy.set(true);
    try {
      if (format === 'pdf') {
        this.exporter.downloadPdf({
          reportTitle: data.title,
          subtitle: `Period: ${this.startDateVal()} to ${this.endDateVal()}`,
          columns: data.columns,
          rows: data.rows,
        });
      } else {
        await this.exporter.downloadCsvOrExcel(format, {
          reportTitle: data.title,
          columns: data.columns,
          rows: data.rows,
        });
      }
      this.store.showToast('success', `${format.toUpperCase()} report downloaded.`);
    } catch (err) {
      this.store.showToast('error', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      this.exportBusy.set(false);
    }
  }
}
