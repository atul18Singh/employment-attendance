import {computed, inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {getDb, handleFirestoreError} from '../core/firebase.client';
import {
  AppNotification,
  AttendanceAudit,
  AttendanceRecord,
  AttendanceStatus,
  BOOTSTRAPPED_ADMIN_EMAIL,
  Department,
  Employee,
  EmployeePublic,
  GENERATED_AVATARS,
  Holiday,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  OfficeConfig,
  OperationType,
  Shift,
  UserProfile,
  UserRole,
} from '../models/attendance.models';
import {AuthStore} from './auth-store';

export interface ServerTimeSnapshot {
  serverIso: string;
  epochMs: number;
  serverDate: string;
  serverTimeStr: string;
}

export interface CalculatedAttendanceMetrics {
  lateMinutes: number;
  earlyDepartureMinutes: number;
  totalWorkingMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
}

@Injectable({providedIn: 'root'})
export class AttendanceStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authStore = inject(AuthStore);

  readonly loading = signal(false);
  readonly seeding = signal(false);
  readonly actionBusy = signal(false);
  readonly toastMessage = signal<{type: 'success' | 'error' | 'info'; text: string} | null>(null);

  readonly officeConfig = signal<OfficeConfig | null>(null);
  readonly departments = signal<Department[]>([]);
  readonly shifts = signal<Shift[]>([]);
  readonly holidays = signal<Holiday[]>([]);
  readonly employeePublic = signal<EmployeePublic[]>([]);
  readonly employees = signal<Employee[]>([]);
  readonly attendance = signal<AttendanceRecord[]>([]);
  readonly attendanceAudits = signal<AttendanceAudit[]>([]);
  readonly leaveRequests = signal<LeaveRequest[]>([]);
  readonly notifications = signal<AppNotification[]>([]);
  readonly users = signal<UserProfile[]>([]);

  readonly serverClock = signal<ServerTimeSnapshot | null>(null);

  private unsubscribers: (() => void)[] = [];
  private activeSubscriptionKey = '';
  private autoSeedAttempted = false;

  readonly todayDateStr = computed(() => {
    const sc = this.serverClock();
    if (sc?.serverDate) return sc.serverDate;
    const now = new Date();
    return this.formatDateYmd(now);
  });

  readonly currentEmployee = computed<Employee | null>(() => {
    const profile = this.authStore.profile();
    const list = this.employees();
    if (!profile) return null;
    return (
      list.find((e) => e.id === profile.employeeId) ??
      list.find((e) => e.userId === profile.uid) ??
      list.find((e) => e.email.toLowerCase() === profile.email.toLowerCase()) ??
      list[0] ??
      null
    );
  });

  readonly todayAttendanceForCurrentUser = computed<AttendanceRecord | null>(() => {
    const emp = this.currentEmployee();
    if (!emp) return null;
    const today = this.todayDateStr();
    return this.attendance().find((a) => a.employeeId === emp.id && a.date === today) ?? null;
  });

  readonly unreadNotificationsCount = computed(
    () => this.notifications().filter((n) => !n.isRead).length,
  );

  // KPI Metrics for Admin/HR Dashboard
  readonly dashboardMetrics = computed(() => {
    const today = this.todayDateStr();
    const activeEmployees = this.employees().length
      ? this.employees().filter((e) => e.status !== 'inactive')
      : this.employeePublic().filter((e) => e.status !== 'inactive');
    const totalEmployees = activeEmployees.length;
    const todayLogs = this.attendance().filter((a) => a.date === today);
    const isHolidayToday = this.holidays().some((h) => h.isActive && h.date === today);

    const approvedLeavesToday = this.leaveRequests().filter(
      (l) => l.status === 'approved' && l.startDate <= today && l.endDate >= today,
    );
    const onLeaveIds = new Set(approvedLeavesToday.map((l) => l.employeeId));

    let presentToday = 0;
    let lateArrivals = 0;
    let currentlyWorking = 0;

    for (const log of todayLogs) {
      if (log.status === 'present' || log.status === 'late' || log.status === 'half_day') {
        presentToday++;
      }
      if (log.status === 'late' || log.lateMinutes > 0) {
        lateArrivals++;
      }
      if (log.clockInAt && !log.clockOutAt) {
        currentlyWorking++;
      }
      if (log.status === 'on_leave') {
        onLeaveIds.add(log.employeeId);
      }
    }

    const onLeaveCount = onLeaveIds.size;
    const absentToday = isHolidayToday
      ? 0
      : Math.max(0, totalEmployees - presentToday - onLeaveCount);
    const eligibleCount = Math.max(1, totalEmployees - onLeaveCount);
    const attendancePercentage =
      totalEmployees === 0 || isHolidayToday
        ? 100
        : Math.round((presentToday / eligibleCount) * 100);

    return {
      totalEmployees,
      presentToday,
      absentToday,
      onLeave: onLeaveCount,
      lateArrivals,
      currentlyWorking,
      attendancePercentage,
      isHolidayToday,
    };
  });

  showToast(type: 'success' | 'error' | 'info', text: string): void {
    this.toastMessage.set({type, text});
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => {
        if (this.toastMessage()?.text === text) {
          this.toastMessage.set(null);
        }
      }, 4200);
    }
  }

  async refreshServerTime(): Promise<ServerTimeSnapshot> {
    if (!isPlatformBrowser(this.platformId)) {
      const now = new Date();
      return {
        serverIso: now.toISOString(),
        epochMs: now.getTime(),
        serverDate: this.formatDateYmd(now),
        serverTimeStr: this.formatHm(now),
      };
    }
    try {
      const resp = await fetch('/api/time');
      if (resp.ok) {
        const data = (await resp.json()) as ServerTimeSnapshot;
        this.serverClock.set(data);
        return data;
      }
    } catch {
      // Fallback to client time only if network unreachable
    }
    const now = new Date();
    const fallback: ServerTimeSnapshot = {
      serverIso: now.toISOString(),
      epochMs: now.getTime(),
      serverDate: this.formatDateYmd(now),
      serverTimeStr: this.formatHm(now),
    };
    this.serverClock.set(fallback);
    return fallback;
  }

  startSubscriptions(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const user = this.authStore.firebaseUser();
    const profile = this.authStore.profile();
    if (!user || !profile) return;

    const key = `${user.uid}_${profile.role}`;
    if (this.activeSubscriptionKey === key) return;
    this.stopSubscriptions();
    this.activeSubscriptionKey = key;
    this.loading.set(true);

    void this.refreshServerTime();

    const db = getDb();
    const isAdminOrHr = profile.role === 'admin' || profile.role === 'hr_manager';

    // 1. Office Config
    this.unsubscribers.push(
      onSnapshot(
        query(collection(db, 'officeConfig'), where('isConfig', '==', true)),
        (snap) => {
          const configs = snap.docs.map((d) => ({id: d.id, ...d.data()}) as OfficeConfig);
          this.officeConfig.set(configs[0] ?? null);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'officeConfig'),
      ),
    );

    // 2. Departments
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'departments')
          : query(collection(db, 'departments'), where('isActive', '==', true)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as Department)
            .sort((a, b) => a.name.localeCompare(b.name));
          this.departments.set(items);
          this.loading.set(false);

          if (items.length === 0 && profile.role === 'admin' && !this.autoSeedAttempted) {
            this.autoSeedAttempted = true;
            void this.seedDemoData();
          }
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'departments'),
      ),
    );

    // 3. Shifts
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'shifts')
          : query(collection(db, 'shifts'), where('isActive', '==', true)),
        (snap) => {
          const items = snap.docs.map((d) => ({id: d.id, ...d.data()}) as Shift);
          this.shifts.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'shifts'),
      ),
    );

    // 4. Holidays
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'holidays')
          : query(collection(db, 'holidays'), where('isActive', '==', true)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as Holiday)
            .sort((a, b) => a.date.localeCompare(b.date));
          this.holidays.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'holidays'),
      ),
    );

    // 5. Public Employee Directory (Zero PII)
    this.unsubscribers.push(
      onSnapshot(
        query(collection(db, 'employeePublic'), where('isPublicDirectory', '==', true)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as EmployeePublic)
            .sort((a, b) => a.fullName.localeCompare(b.fullName));
          this.employeePublic.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'employeePublic'),
      ),
    );

    // 6. Private Employees (Admin/HR gets all; Employee gets only own record)
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'employees')
          : query(collection(db, 'employees'), where('userId', '==', user.uid)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as Employee)
            .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
          this.employees.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'employees'),
      ),
    );

    // 7. Attendance Logs
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? query(collection(db, 'attendance'), orderBy('date', 'desc'))
          : query(collection(db, 'attendance'), where('userId', '==', user.uid)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as AttendanceRecord)
            .sort((a, b) => b.date.localeCompare(a.date));
          this.attendance.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'attendance'),
      ),
    );

    // 8. Leave Requests
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'leaveRequests')
          : query(collection(db, 'leaveRequests'), where('userId', '==', user.uid)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as LeaveRequest)
            .sort((a, b) => b.startDate.localeCompare(a.startDate));
          this.leaveRequests.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'leaveRequests'),
      ),
    );

    // 9. Attendance Audits
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'attendanceAudits')
          : query(collection(db, 'attendanceAudits'), where('changedByUid', '==', user.uid)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as AttendanceAudit)
            .sort((a, b) => b.date.localeCompare(a.date));
          this.attendanceAudits.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'attendanceAudits'),
      ),
    );

    // 10. Notifications
    this.unsubscribers.push(
      onSnapshot(
        isAdminOrHr
          ? collection(db, 'notifications')
          : query(collection(db, 'notifications'), where('targetUserId', '==', user.uid)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({id: d.id, ...d.data()}) as AppNotification)
            .sort((a, b) => this.toMillis(b.createdAt) - this.toMillis(a.createdAt));
          this.notifications.set(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'notifications'),
      ),
    );

    // 11. Users (Admin/HR for role assignment)
    if (isAdminOrHr) {
      this.unsubscribers.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            const items = snap.docs.map((d) => ({id: d.id, ...d.data()}) as UserProfile);
            this.users.set(items);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'users'),
        ),
      );
    }
  }

  stopSubscriptions(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.activeSubscriptionKey = '';
  }

  // ===========================================================================
  // Clock In & Clock Out (Server Timestamps + Server Business Rules API)
  // ===========================================================================
  async clockIn(notes = ''): Promise<void> {
    const profile = this.authStore.profile();
    const emp = this.currentEmployee();
    if (!profile || !emp) {
      this.showToast('error', 'No employee profile is linked to your account.');
      return;
    }

    const serverTime = await this.refreshServerTime();
    const today = serverTime.serverDate;
    const docId = `${emp.id}_${today}`;

    const existingToday = this.attendance().find((a) => a.id === docId);
    if (existingToday) {
      this.showToast('error', 'Duplicate clock-in prevented: you already have a record for today.');
      return;
    }

    const shift =
      this.shifts().find((s) => s.id === emp.shiftId) ??
      this.shifts().find((s) => s.isDefault) ??
      ({
        id: 'shift_standard',
        name: 'Standard Day Shift',
        startTime: '09:00',
        endTime: '18:00',
        graceMinutes: 15,
        breakMinutes: 60,
        isOvernight: false,
      } as Shift);

    const isHoliday = this.holidays().some((h) => h.isActive && h.date === today);
    const isApprovedLeave = this.leaveRequests().some(
      (l) =>
        l.employeeId === emp.id &&
        l.status === 'approved' &&
        l.startDate <= today &&
        l.endDate >= today,
    );

    this.actionBusy.set(true);
    try {
      const calc = await this.calculateMetricsOnServer({
        clockInIso: serverTime.serverIso,
        shiftStartTime: shift.startTime,
        shiftEndTime: shift.endTime,
        graceMinutes: shift.graceMinutes,
        breakMinutes: shift.breakMinutes,
        isOvernight: shift.isOvernight,
        isHoliday,
        isApprovedLeave,
      });

      const db = getDb();
      const record: Omit<AttendanceRecord, 'id'> = {
        employeeId: emp.id,
        userId: profile.uid,
        employeeName: emp.fullName,
        departmentId: emp.departmentId,
        departmentName: emp.departmentName,
        shiftId: shift.id,
        shiftName: shift.name,
        date: today,
        clockInAt: serverTimestamp(),
        clockOutAt: null,
        clockInTimeStr: serverTime.serverTimeStr,
        clockOutTimeStr: '',
        totalWorkingMinutes: 0,
        breakMinutes: calc.breakMinutes,
        lateMinutes: calc.lateMinutes,
        earlyDepartureMinutes: 0,
        overtimeMinutes: 0,
        status: calc.status === 'holiday' || calc.status === 'on_leave' ? 'present' : calc.status,
        notes: notes.trim().slice(0, 500),
        isModifiedByAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'attendance', docId), record);
      await this.writeAudit({
        attendanceId: docId,
        employeeId: emp.id,
        employeeName: emp.fullName,
        date: today,
        action: 'clock_in',
        previousStatus: '',
        newStatus: record.status,
        reason: notes.trim() || 'Employee clocked in',
      });

      this.showToast(
        'success',
        record.status === 'late'
          ? `Clocked in at ${serverTime.serverTimeStr} (${calc.lateMinutes}m late).`
          : `Clocked in on time at ${serverTime.serverTimeStr}.`,
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `attendance/${docId}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async clockOut(notes = ''): Promise<void> {
    const profile = this.authStore.profile();
    const emp = this.currentEmployee();
    if (!profile || !emp) return;

    const serverTime = await this.refreshServerTime();
    const today = serverTime.serverDate;
    const docId = `${emp.id}_${today}`;
    const existingRecord = this.attendance().find((a) => a.id === docId);

    if (!existingRecord || !existingRecord.clockInAt) {
      this.showToast('error', 'You must clock in before clocking out.');
      return;
    }
    if (existingRecord.clockOutAt) {
      this.showToast('error', 'You have already clocked out for today.');
      return;
    }

    const shift =
      this.shifts().find((s) => s.id === existingRecord.shiftId) ??
      this.shifts().find((s) => s.isDefault) ??
      ({
        id: 'shift_standard',
        name: 'Standard Day Shift',
        startTime: '09:00',
        endTime: '18:00',
        graceMinutes: 15,
        breakMinutes: 60,
        isOvernight: false,
      } as Shift);

    const clockInMillis = this.toMillis(existingRecord.clockInAt) || Date.now() - 3600000;
    const clockInIso = new Date(clockInMillis).toISOString();

    this.actionBusy.set(true);
    try {
      const calc = await this.calculateMetricsOnServer({
        clockInIso,
        clockOutIso: serverTime.serverIso,
        shiftStartTime: shift.startTime,
        shiftEndTime: shift.endTime,
        graceMinutes: shift.graceMinutes,
        breakMinutes: shift.breakMinutes,
        isOvernight: shift.isOvernight,
        isHoliday: false,
        isApprovedLeave: false,
      });

      const finalStatus: AttendanceStatus =
        calc.status === 'half_day'
          ? 'half_day'
          : existingRecord.lateMinutes > 0
            ? 'late'
            : 'present';

      const db = getDb();
      await updateDoc(doc(db, 'attendance', docId), {
        clockOutAt: serverTimestamp(),
        clockOutTimeStr: serverTime.serverTimeStr,
        totalWorkingMinutes: calc.totalWorkingMinutes,
        earlyDepartureMinutes: calc.earlyDepartureMinutes,
        overtimeMinutes: calc.overtimeMinutes,
        status: finalStatus,
        notes: (notes.trim() || existingRecord.notes).slice(0, 500),
        updatedAt: serverTimestamp(),
      });

      await this.writeAudit({
        attendanceId: docId,
        employeeId: emp.id,
        employeeName: emp.fullName,
        date: today,
        action: 'clock_out',
        previousStatus: existingRecord.status,
        newStatus: finalStatus,
        reason: notes.trim() || 'Employee clocked out',
      });

      const hrs = (calc.totalWorkingMinutes / 60).toFixed(1);
      this.showToast('success', `Clocked out at ${serverTime.serverTimeStr} (${hrs} hrs logged).`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attendance/${docId}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  // Admin Attendance Edit / Override with mandatory Audit Log
  async adminSaveAttendance(payload: {
    employee: Employee;
    date: string;
    clockInTimeStr: string;
    clockOutTimeStr: string;
    status: AttendanceStatus;
    lateMinutes: number;
    earlyDepartureMinutes: number;
    overtimeMinutes: number;
    totalWorkingMinutes: number;
    notes: string;
    reason: string;
  }): Promise<void> {
    const db = getDb();
    const docId = `${payload.employee.id}_${payload.date}`;
    const existing = this.attendance().find((a) => a.id === docId);
    const shift =
      this.shifts().find((s) => s.id === payload.employee.shiftId) ?? this.shifts()[0];

    const clockInDate = payload.clockInTimeStr
      ? Timestamp.fromDate(new Date(`${payload.date}T${payload.clockInTimeStr}:00`))
      : null;
    const clockOutDate = payload.clockOutTimeStr
      ? Timestamp.fromDate(new Date(`${payload.date}T${payload.clockOutTimeStr}:00`))
      : null;

    this.actionBusy.set(true);
    try {
      if (existing) {
        await updateDoc(doc(db, 'attendance', docId), {
          clockInAt: clockInDate,
          clockOutAt: clockOutDate,
          clockInTimeStr: payload.clockInTimeStr,
          clockOutTimeStr: payload.clockOutTimeStr,
          totalWorkingMinutes: Math.max(0, Math.min(1440, Math.round(payload.totalWorkingMinutes))),
          lateMinutes: Math.max(0, Math.min(720, Math.round(payload.lateMinutes))),
          earlyDepartureMinutes: Math.max(
            0,
            Math.min(720, Math.round(payload.earlyDepartureMinutes)),
          ),
          overtimeMinutes: Math.max(0, Math.min(720, Math.round(payload.overtimeMinutes))),
          status: payload.status,
          notes: payload.notes.trim().slice(0, 500),
          isModifiedByAdmin: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        const newRec: Omit<AttendanceRecord, 'id'> = {
          employeeId: payload.employee.id,
          userId: payload.employee.userId,
          employeeName: payload.employee.fullName,
          departmentId: payload.employee.departmentId,
          departmentName: payload.employee.departmentName,
          shiftId: shift?.id ?? payload.employee.shiftId,
          shiftName: shift?.name ?? payload.employee.shiftName,
          date: payload.date,
          clockInAt: clockInDate,
          clockOutAt: clockOutDate,
          clockInTimeStr: payload.clockInTimeStr,
          clockOutTimeStr: payload.clockOutTimeStr,
          totalWorkingMinutes: Math.max(0, Math.min(1440, Math.round(payload.totalWorkingMinutes))),
          breakMinutes: shift?.breakMinutes ?? 60,
          lateMinutes: Math.max(0, Math.min(720, Math.round(payload.lateMinutes))),
          earlyDepartureMinutes: Math.max(
            0,
            Math.min(720, Math.round(payload.earlyDepartureMinutes)),
          ),
          overtimeMinutes: Math.max(0, Math.min(720, Math.round(payload.overtimeMinutes))),
          status: payload.status,
          notes: payload.notes.trim().slice(0, 500),
          isModifiedByAdmin: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'attendance', docId), newRec);
      }

      await this.writeAudit({
        attendanceId: docId,
        employeeId: payload.employee.id,
        employeeName: payload.employee.fullName,
        date: payload.date,
        action: existing ? 'admin_edit' : 'admin_create',
        previousStatus: existing?.status ?? '',
        newStatus: payload.status,
        reason: payload.reason.trim() || 'Administrative attendance adjustment',
      });

      this.showToast('success', `Attendance record for ${payload.employee.fullName} saved.`);
    } catch (error) {
      handleFirestoreError(
        error,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `attendance/${docId}`,
      );
    } finally {
      this.actionBusy.set(false);
    }
  }

  // ===========================================================================
  // Employee Management CRUD (Private + Public Directory Sync)
  // ===========================================================================
  async saveEmployee(input: {
    id?: string;
    employeeCode: string;
    fullName: string;
    photoUrl: string;
    email: string;
    phone: string;
    departmentId: string;
    designation: string;
    joiningDate: string;
    status: 'active' | 'inactive' | 'on_leave';
    shiftId: string;
    userId?: string;
  }): Promise<void> {
    const db = getDb();
    const dept = this.departments().find((d) => d.id === input.departmentId);
    const shift = this.shifts().find((s) => s.id === input.shiftId);
    const empId = input.id || input.employeeCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
    const existing = this.employees().find((e) => e.id === empId);

    this.actionBusy.set(true);
    try {
      const empData: Omit<Employee, 'id'> = {
        employeeCode: input.employeeCode.trim().slice(0, 32),
        fullName: input.fullName.trim().slice(0, 120),
        photoUrl: (input.photoUrl || GENERATED_AVATARS[0]).slice(0, 500),
        email: input.email.trim().toLowerCase().slice(0, 160),
        phone: input.phone.trim().slice(0, 32),
        departmentId: input.departmentId,
        departmentName: dept?.name ?? 'General',
        designation: input.designation.trim().slice(0, 100),
        joiningDate: input.joiningDate,
        status: input.status,
        shiftId: input.shiftId,
        shiftName: shift?.name ?? 'Standard Day Shift',
        userId: input.userId ?? existing?.userId ?? '',
        leaveBalance: existing?.leaveBalance ?? {
          casual: 10,
          sick: 8,
          earned: 15,
          unpaid: 0,
        },
        createdAt: existing?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const pubData: Omit<EmployeePublic, 'id'> = {
        employeeCode: empData.employeeCode,
        fullName: empData.fullName,
        photoUrl: empData.photoUrl,
        departmentId: empData.departmentId,
        departmentName: empData.departmentName,
        designation: empData.designation,
        status: empData.status,
        shiftId: empData.shiftId,
        shiftName: empData.shiftName,
        userId: empData.userId,
        isPublicDirectory: true,
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'employees', empId), empData);
      batch.set(doc(db, 'employeePublic', empId), pubData);
      await batch.commit();

      this.showToast('success', `Employee ${empData.fullName} saved.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `employees/${empId}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async deactivateEmployee(emp: Employee): Promise<void> {
    const db = getDb();
    this.actionBusy.set(true);
    try {
      const nextStatus = emp.status === 'inactive' ? 'active' : 'inactive';
      const batch = writeBatch(db);
      batch.update(doc(db, 'employees', emp.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'employeePublic', emp.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      this.showToast(
        'info',
        `${emp.fullName} marked as ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`,
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `employees/${emp.id}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async deleteEmployee(empId: string): Promise<void> {
    const db = getDb();
    this.actionBusy.set(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'employees', empId));
      batch.delete(doc(db, 'employeePublic', empId));
      await batch.commit();
      this.showToast('info', 'Employee record removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `employees/${empId}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  // ===========================================================================
  // Leave Management
  // ===========================================================================
  async applyLeave(payload: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
    attachmentName: string;
    attachmentDataUrl: string;
  }): Promise<void> {
    const profile = this.authStore.profile();
    const emp = this.currentEmployee();
    if (!profile || !emp) {
      this.showToast('error', 'No employee profile found for your account.');
      return;
    }

    const start = new Date(`${payload.startDate}T00:00:00`);
    const end = new Date(`${payload.endDate}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      this.showToast('error', 'End date must be on or after start date.');
      return;
    }

    // Count non-holiday days in range
    const holidaySet = new Set(this.holidays().filter((h) => h.isActive).map((h) => h.date));
    let daysCount = 0;
    const cursor = new Date(start);
    while (cursor <= end) {
      const ymd = this.formatDateYmd(cursor);
      const day = cursor.getDay();
      if (day !== 0 && day !== 6 && !holidaySet.has(ymd)) {
        daysCount++;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    if (daysCount === 0) daysCount = 1;

    if (payload.leaveType !== 'unpaid') {
      const available = emp.leaveBalance[payload.leaveType];
      if (daysCount > available) {
        this.showToast(
          'error',
          `Insufficient ${payload.leaveType} leave balance (${available} days available, ${daysCount} requested).`,
        );
        return;
      }
    }

    const db = getDb();
    this.actionBusy.set(true);
    try {
      const leaveDoc: Omit<LeaveRequest, 'id'> = {
        employeeId: emp.id,
        userId: profile.uid,
        employeeName: emp.fullName,
        departmentId: emp.departmentId,
        departmentName: emp.departmentName,
        leaveType: payload.leaveType,
        startDate: payload.startDate,
        endDate: payload.endDate,
        daysCount,
        reason: payload.reason.trim().slice(0, 1000),
        attachmentName: payload.attachmentName.slice(0, 200),
        attachmentDataUrl: payload.attachmentDataUrl.slice(0, 250000),
        status: 'pending',
        reviewedByUid: '',
        reviewedByName: '',
        reviewComment: '',
        reviewedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const ref = await addDoc(collection(db, 'leaveRequests'), leaveDoc);
      await addDoc(collection(db, 'notifications'), {
        targetUserId: 'role:hr_manager',
        title: `New Leave Request: ${emp.fullName}`,
        message: `${emp.fullName} requested ${daysCount} day(s) of ${payload.leaveType} leave (${payload.startDate} to ${payload.endDate}).`,
        category: 'leave',
        isRead: false,
        relatedId: ref.id,
        createdAt: serverTimestamp(),
      });

      this.showToast('success', `Leave application submitted (${daysCount} working day(s)).`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'leaveRequests');
    } finally {
      this.actionBusy.set(false);
    }
  }

  async reviewLeave(
    leave: LeaveRequest,
    decision: 'approved' | 'rejected',
    comment: string,
  ): Promise<void> {
    const profile = this.authStore.profile();
    if (!profile) return;

    const db = getDb();
    this.actionBusy.set(true);
    try {
      await updateDoc(doc(db, 'leaveRequests', leave.id), {
        status: decision,
        reviewedByUid: profile.uid,
        reviewedByName: profile.displayName,
        reviewComment: comment.trim().slice(0, 500),
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        const emp = this.employees().find((e) => e.id === leave.employeeId);
        if (emp) {
          const nextBal = {...emp.leaveBalance};
          if (leave.leaveType === 'unpaid') {
            nextBal.unpaid += leave.daysCount;
          } else {
            nextBal[leave.leaveType] = Math.max(0, nextBal[leave.leaveType] - leave.daysCount);
          }
          await updateDoc(doc(db, 'employees', emp.id), {
            leaveBalance: nextBal,
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (leave.userId) {
        await addDoc(collection(db, 'notifications'), {
          targetUserId: leave.userId,
          title: `Leave Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
          message: `Your ${leave.leaveType} leave (${leave.startDate} to ${leave.endDate}) was ${decision} by ${profile.displayName}.`,
          category: 'leave',
          isRead: false,
          relatedId: leave.id,
          createdAt: serverTimestamp(),
        });
      }

      this.showToast('success', `Leave request ${decision}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leaveRequests/${leave.id}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async cancelLeave(leave: LeaveRequest): Promise<void> {
    const db = getDb();
    this.actionBusy.set(true);
    try {
      await updateDoc(doc(db, 'leaveRequests', leave.id), {
        status: 'cancelled' as LeaveStatus,
        updatedAt: serverTimestamp(),
      });
      this.showToast('info', 'Leave request cancelled.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leaveRequests/${leave.id}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  // ===========================================================================
  // Organization Config: Departments, Shifts, Holidays, Office Settings, Roles
  // ===========================================================================
  async saveDepartment(input: {
    id?: string;
    name: string;
    code: string;
    managerId: string;
    description: string;
  }): Promise<void> {
    const db = getDb();
    const id = input.id || `dept_${input.code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const existing = this.departments().find((d) => d.id === id);
    const mgr = this.employees().find((e) => e.id === input.managerId);

    this.actionBusy.set(true);
    try {
      await setDoc(doc(db, 'departments', id), {
        name: input.name.trim().slice(0, 100),
        code: input.code.trim().toUpperCase().slice(0, 20),
        managerId: input.managerId.slice(0, 64),
        managerName: mgr?.fullName ?? existing?.managerName ?? 'Unassigned',
        description: input.description.trim().slice(0, 400),
        isActive: true,
        createdAt: existing?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      this.showToast('success', `Department ${input.name} saved.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `departments/${id}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async deleteDepartment(id: string): Promise<void> {
    const db = getDb();
    try {
      await deleteDoc(doc(db, 'departments', id));
      this.showToast('info', 'Department removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `departments/${id}`);
    }
  }

  async saveShift(input: {
    id?: string;
    name: string;
    startTime: string;
    endTime: string;
    graceMinutes: number;
    breakMinutes: number;
    isOvernight: boolean;
    workingDays: string[];
    isDefault: boolean;
  }): Promise<void> {
    const db = getDb();
    const id = input.id || `shift_${Date.now()}`;
    const existing = this.shifts().find((s) => s.id === id);

    this.actionBusy.set(true);
    try {
      await setDoc(doc(db, 'shifts', id), {
        name: input.name.trim().slice(0, 100),
        startTime: input.startTime,
        endTime: input.endTime,
        graceMinutes: Math.max(0, Math.min(120, Math.round(input.graceMinutes))),
        breakMinutes: Math.max(0, Math.min(240, Math.round(input.breakMinutes))),
        isOvernight: input.isOvernight,
        workingDays: input.workingDays.length ? input.workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        isDefault: input.isDefault,
        isActive: true,
        createdAt: existing?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      this.showToast('success', `Shift "${input.name}" saved.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `shifts/${id}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async saveHoliday(input: {
    id?: string;
    name: string;
    date: string;
    type: 'public' | 'company' | 'optional';
    description: string;
  }): Promise<void> {
    const db = getDb();
    const id = input.id || `hol_${input.date}`;
    const existing = this.holidays().find((h) => h.id === id);

    this.actionBusy.set(true);
    try {
      await setDoc(doc(db, 'holidays', id), {
        name: input.name.trim().slice(0, 120),
        date: input.date,
        type: input.type,
        description: input.description.trim().slice(0, 300),
        isActive: true,
        createdAt: existing?.createdAt ?? serverTimestamp(),
      });
      this.showToast('success', `Holiday "${input.name}" saved.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `holidays/${id}`);
    } finally {
      this.actionBusy.set(false);
    }
  }

  async deleteHoliday(id: string): Promise<void> {
    const db = getDb();
    try {
      await deleteDoc(doc(db, 'holidays', id));
      this.showToast('info', 'Holiday removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `holidays/${id}`);
    }
  }

  async saveOfficeConfig(input: {
    companyName: string;
    defaultShiftId: string;
    defaultStartTime: string;
    defaultEndTime: string;
    gracePeriodMinutes: number;
    breakDurationMinutes: number;
    standardWorkHours: number;
    overtimeThresholdMinutes: number;
  }): Promise<void> {
    const db = getDb();
    this.actionBusy.set(true);
    try {
      await setDoc(doc(db, 'officeConfig', 'default'), {
        ...input,
        companyName: input.companyName.trim().slice(0, 120),
        gracePeriodMinutes: Math.round(input.gracePeriodMinutes),
        breakDurationMinutes: Math.round(input.breakDurationMinutes),
        overtimeThresholdMinutes: Math.round(input.overtimeThresholdMinutes),
        isConfig: true,
        updatedAt: serverTimestamp(),
      });
      this.showToast('success', 'Office working hours configuration updated.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'officeConfig/default');
    } finally {
      this.actionBusy.set(false);
    }
  }

  async updateUserRole(targetUid: string, role: UserRole, employeeId: string): Promise<void> {
    const db = getDb();
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        role,
        employeeId,
        updatedAt: serverTimestamp(),
      });
      this.showToast('success', 'User role permissions updated.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
    }
  }

  async markNotificationRead(id: string): Promise<void> {
    const db = getDb();
    try {
      await updateDoc(doc(db, 'notifications', id), {isRead: true});
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
    }
  }

  async markAllNotificationsRead(): Promise<void> {
    const unread = this.notifications().filter((n) => !n.isRead);
    if (unread.length === 0) return;
    const db = getDb();
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'notifications', n.id), {isRead: true});
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'notifications');
    }
  }

  // ===========================================================================
  // Seed Realistic Demo Data (Idempotent Batch)
  // ===========================================================================
  async seedDemoData(): Promise<void> {
    const profile = this.authStore.profile();
    if (!profile || profile.role !== 'admin') return;

    this.seeding.set(true);
    const db = getDb();
    const batch = writeBatch(db);
    const today = this.todayDateStr();

    try {
      // 1. Shifts
      const shifts: Omit<Shift, 'createdAt' | 'updatedAt'>[] = [
        {
          id: 'shift_standard',
          name: 'Standard Day Shift',
          startTime: '09:00',
          endTime: '18:00',
          graceMinutes: 15,
          breakMinutes: 60,
          isOvernight: false,
          workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          isDefault: true,
          isActive: true,
        },
        {
          id: 'shift_early',
          name: 'Morning APAC Overlap',
          startTime: '07:30',
          endTime: '16:30',
          graceMinutes: 15,
          breakMinutes: 60,
          isOvernight: false,
          workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          isDefault: false,
          isActive: true,
        },
        {
          id: 'shift_overnight',
          name: 'Night Operations Shift',
          startTime: '22:00',
          endTime: '06:00',
          graceMinutes: 15,
          breakMinutes: 45,
          isOvernight: true,
          workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          isDefault: false,
          isActive: true,
        },
      ];

      for (const s of shifts) {
        const {id, ...rest} = s;
        batch.set(doc(db, 'shifts', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // 2. Office Config
      batch.set(doc(db, 'officeConfig', 'default'), {
        companyName: 'Meridian Technologies',
        defaultShiftId: 'shift_standard',
        defaultStartTime: '09:00',
        defaultEndTime: '18:00',
        gracePeriodMinutes: 15,
        breakDurationMinutes: 60,
        standardWorkHours: 8,
        overtimeThresholdMinutes: 15,
        isConfig: true,
        updatedAt: serverTimestamp(),
      });

      // 3. Departments
      const depts: Omit<Department, 'createdAt' | 'updatedAt'>[] = [
        {
          id: 'dept_eng',
          name: 'Engineering',
          code: 'ENG',
          managerId: 'EMP-1001',
          managerName: profile.displayName || 'Atul Singh',
          description: 'Core platform architecture, cloud infrastructure, and product engineering.',
          isActive: true,
        },
        {
          id: 'dept_hr',
          name: 'Human Resources',
          code: 'HR',
          managerId: 'EMP-1002',
          managerName: 'Claire Bennett',
          description: 'People operations, talent acquisition, compliance, and payroll.',
          isActive: true,
        },
        {
          id: 'dept_design',
          name: 'Product & Design',
          code: 'DES',
          managerId: 'EMP-1003',
          managerName: 'Kenji Takahashi',
          description: 'Product strategy, UX research, and enterprise design systems.',
          isActive: true,
        },
        {
          id: 'dept_ops',
          name: 'Operations',
          code: 'OPS',
          managerId: 'EMP-1004',
          managerName: 'Amara Okafor',
          description: 'Site reliability, 24/7 support shifts, and vendor operations.',
          isActive: true,
        },
      ];

      for (const d of depts) {
        const {id, ...rest} = d;
        batch.set(doc(db, 'departments', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // 4. Holidays
      const holidays: Omit<Holiday, 'createdAt'>[] = [
        {
          id: 'hol_2026-12-25',
          name: 'Christmas Day',
          date: '2026-12-25',
          type: 'public',
          description: 'Statutory year-end public holiday.',
          isActive: true,
        },
        {
          id: 'hol_2027-01-01',
          name: "New Year's Day",
          date: '2027-01-01',
          type: 'public',
          description: 'New Year public holiday.',
          isActive: true,
        },
        {
          id: 'hol_2026-11-26',
          name: 'Thanksgiving Day',
          date: '2026-11-26',
          type: 'public',
          description: 'Observed company-wide holiday.',
          isActive: true,
        },
        {
          id: 'hol_2026-12-31',
          name: 'Year-End Recharge Day',
          date: '2026-12-31',
          type: 'company',
          description: 'Company wellness holiday prior to New Year.',
          isActive: true,
        },
      ];
      for (const h of holidays) {
        const {id, ...rest} = h;
        batch.set(doc(db, 'holidays', id), {
          ...rest,
          createdAt: serverTimestamp(),
        });
      }

      // 5. Employees (Private + Public Directory)
      const adminEmail = profile.email || BOOTSTRAPPED_ADMIN_EMAIL;
      const sampleEmployees: Omit<Employee, 'createdAt' | 'updatedAt'>[] = [
        {
          id: 'EMP-1001',
          employeeCode: 'EMP-1001',
          fullName: profile.displayName || 'Atul Singh',
          photoUrl: profile.photoUrl || GENERATED_AVATARS[0],
          email: adminEmail.toLowerCase(),
          phone: '+1 (415) 890-2410',
          departmentId: 'dept_eng',
          departmentName: 'Engineering',
          designation: 'VP of Engineering',
          joiningDate: '2022-03-14',
          status: 'active',
          shiftId: 'shift_standard',
          shiftName: 'Standard Day Shift',
          userId: profile.uid,
          leaveBalance: {casual: 9, sick: 7, earned: 14, unpaid: 0},
        },
        {
          id: 'EMP-1002',
          employeeCode: 'EMP-1002',
          fullName: 'Claire Bennett',
          photoUrl: GENERATED_AVATARS[1],
          email: 'claire.bennett@meridian.io',
          phone: '+1 (415) 890-2411',
          departmentId: 'dept_hr',
          departmentName: 'Human Resources',
          designation: 'HR Director',
          joiningDate: '2022-06-01',
          status: 'active',
          shiftId: 'shift_standard',
          shiftName: 'Standard Day Shift',
          userId: '',
          leaveBalance: {casual: 8, sick: 8, earned: 16, unpaid: 0},
        },
        {
          id: 'EMP-1003',
          employeeCode: 'EMP-1003',
          fullName: 'Kenji Takahashi',
          photoUrl: GENERATED_AVATARS[2],
          email: 'kenji.takahashi@meridian.io',
          phone: '+1 (415) 890-2412',
          departmentId: 'dept_design',
          departmentName: 'Product & Design',
          designation: 'Principal Product Designer',
          joiningDate: '2023-01-09',
          status: 'active',
          shiftId: 'shift_early',
          shiftName: 'Morning APAC Overlap',
          userId: '',
          leaveBalance: {casual: 10, sick: 6, earned: 12, unpaid: 0},
        },
        {
          id: 'EMP-1004',
          employeeCode: 'EMP-1004',
          fullName: 'Amara Okafor',
          photoUrl: GENERATED_AVATARS[3],
          email: 'amara.okafor@meridian.io',
          phone: '+1 (415) 890-2413',
          departmentId: 'dept_ops',
          departmentName: 'Operations',
          designation: 'Operations Manager',
          joiningDate: '2023-04-17',
          status: 'active',
          shiftId: 'shift_overnight',
          shiftName: 'Night Operations Shift',
          userId: '',
          leaveBalance: {casual: 7, sick: 8, earned: 11, unpaid: 0},
        },
        {
          id: 'EMP-1005',
          employeeCode: 'EMP-1005',
          fullName: 'Priya Nair',
          photoUrl: GENERATED_AVATARS[4],
          email: 'priya.nair@meridian.io',
          phone: '+1 (415) 890-2414',
          departmentId: 'dept_eng',
          departmentName: 'Engineering',
          designation: 'Senior Backend Engineer',
          joiningDate: '2023-09-05',
          status: 'active',
          shiftId: 'shift_standard',
          shiftName: 'Standard Day Shift',
          userId: '',
          leaveBalance: {casual: 10, sick: 8, earned: 15, unpaid: 0},
        },
        {
          id: 'EMP-1006',
          employeeCode: 'EMP-1006',
          fullName: 'Marcus Vance',
          photoUrl: GENERATED_AVATARS[0],
          email: 'marcus.vance@meridian.io',
          phone: '+1 (415) 890-2415',
          departmentId: 'dept_ops',
          departmentName: 'Operations',
          designation: 'Site Reliability Lead',
          joiningDate: '2024-02-12',
          status: 'on_leave',
          shiftId: 'shift_standard',
          shiftName: 'Standard Day Shift',
          userId: '',
          leaveBalance: {casual: 6, sick: 5, earned: 10, unpaid: 0},
        },
      ];

      for (const e of sampleEmployees) {
        const {id, ...rest} = e;
        batch.set(doc(db, 'employees', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'employeePublic', id), {
          employeeCode: e.employeeCode,
          fullName: e.fullName,
          photoUrl: e.photoUrl,
          departmentId: e.departmentId,
          departmentName: e.departmentName,
          designation: e.designation,
          status: e.status,
          shiftId: e.shiftId,
          shiftName: e.shiftName,
          userId: e.userId,
          isPublicDirectory: true,
          updatedAt: serverTimestamp(),
        });
      }

      // Link current Admin user doc to EMP-1001
      batch.update(doc(db, 'users', profile.uid), {
        employeeId: 'EMP-1001',
        updatedAt: serverTimestamp(),
      });

      // 6. Attendance History (Today + Past 7 working days)
      const baseDate = new Date(`${today}T09:00:00`);
      for (let offset = 0; offset < 8; offset++) {
        const d = new Date(baseDate);
        d.setDate(d.getDate() - offset);
        const dow = d.getDay();
        if (dow === 0 || dow === 6) continue;
        const dateStr = this.formatDateYmd(d);

        for (const emp of sampleEmployees) {
          // Leave today open for current user EMP-1001 so they can test live Clock In!
          if (offset === 0 && emp.id === 'EMP-1001') continue;

          const docId = `${emp.id}_${dateStr}`;
          let status: AttendanceStatus = 'present';
          let clockInStr = '08:56';
          let clockOutStr = offset === 0 ? '' : '18:05';
          let lateMin = 0;
          const earlyMin = 0;
          let overtimeMin = 0;
          let workedMin = offset === 0 ? 0 : 489;

          if (emp.id === 'EMP-1006' && offset <= 1) {
            status = 'on_leave';
            clockInStr = '';
            clockOutStr = '';
            workedMin = 0;
          } else if (emp.id === 'EMP-1003' && offset % 3 === 0) {
            status = 'late';
            clockInStr = '07:54';
            clockOutStr = offset === 0 ? '' : '16:40';
            lateMin = 24;
            workedMin = offset === 0 ? 0 : 466;
          } else if (emp.id === 'EMP-1005' && offset === 2) {
            status = 'present';
            clockInStr = '08:50';
            clockOutStr = '19:45';
            overtimeMin = 115;
            workedMin = 595;
          } else if (emp.id === 'EMP-1004') {
            clockInStr = '21:55';
            clockOutStr = offset === 0 ? '' : '06:10';
            workedMin = offset === 0 ? 0 : 450;
          }

          const inTs = clockInStr
            ? Timestamp.fromDate(new Date(`${dateStr}T${clockInStr}:00`))
            : null;
          const outTs = clockOutStr
            ? Timestamp.fromDate(new Date(`${dateStr}T${clockOutStr}:00`))
            : null;

          batch.set(doc(db, 'attendance', docId), {
            employeeId: emp.id,
            userId: emp.userId,
            employeeName: emp.fullName,
            departmentId: emp.departmentId,
            departmentName: emp.departmentName,
            shiftId: emp.shiftId,
            shiftName: emp.shiftName,
            date: dateStr,
            clockInAt: inTs,
            clockOutAt: outTs,
            clockInTimeStr: clockInStr,
            clockOutTimeStr: clockOutStr,
            totalWorkingMinutes: workedMin,
            breakMinutes: workedMin > 0 ? 60 : 0,
            lateMinutes: lateMin,
            earlyDepartureMinutes: earlyMin,
            overtimeMinutes: overtimeMin,
            status,
            notes: status === 'on_leave' ? 'Approved Earned Leave' : '',
            isModifiedByAdmin: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // 7. Sample Leave Requests
      const tomorrow = new Date(baseDate);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const nextWeek = new Date(baseDate);
      nextWeek.setDate(nextWeek.getDate() + 4);
      const ymdTomorrow = this.formatDateYmd(tomorrow);
      const ymdNextWeek = this.formatDateYmd(nextWeek);

      const sampleLeaves: Omit<LeaveRequest, 'createdAt' | 'updatedAt'>[] = [
        {
          id: 'leave_sample_1',
          employeeId: 'EMP-1005',
          userId: '',
          employeeName: 'Priya Nair',
          departmentId: 'dept_eng',
          departmentName: 'Engineering',
          leaveType: 'casual',
          startDate: ymdTomorrow,
          endDate: ymdNextWeek,
          daysCount: 3,
          reason: 'Attending family wedding out of town.',
          attachmentName: '',
          attachmentDataUrl: '',
          status: 'pending',
          reviewedByUid: '',
          reviewedByName: '',
          reviewComment: '',
          reviewedAt: null,
        },
        {
          id: 'leave_sample_2',
          employeeId: 'EMP-1003',
          userId: '',
          employeeName: 'Kenji Takahashi',
          departmentId: 'dept_design',
          departmentName: 'Product & Design',
          leaveType: 'sick',
          startDate: ymdTomorrow,
          endDate: ymdTomorrow,
          daysCount: 1,
          reason: 'Scheduled dental procedure and recovery.',
          attachmentName: 'clinic-appointment.txt',
          attachmentDataUrl: '',
          status: 'pending',
          reviewedByUid: '',
          reviewedByName: '',
          reviewComment: '',
          reviewedAt: null,
        },
        {
          id: 'leave_sample_3',
          employeeId: 'EMP-1006',
          userId: '',
          employeeName: 'Marcus Vance',
          departmentId: 'dept_ops',
          departmentName: 'Operations',
          leaveType: 'earned',
          startDate: today,
          endDate: ymdTomorrow,
          daysCount: 2,
          reason: 'Annual recharge leave.',
          attachmentName: '',
          attachmentDataUrl: '',
          status: 'approved',
          reviewedByUid: profile.uid,
          reviewedByName: profile.displayName,
          reviewComment: 'Approved — handoff completed.',
          reviewedAt: serverTimestamp(),
        },
      ];

      for (const l of sampleLeaves) {
        const {id, ...rest} = l;
        batch.set(doc(db, 'leaveRequests', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // 8. Initial Notification
      batch.set(doc(db, 'notifications', 'notif_welcome_1'), {
        targetUserId: 'role:hr_manager',
        title: '2 Pending Leave Requests',
        message: 'Priya Nair and Kenji Takahashi have leave applications awaiting review.',
        category: 'leave',
        isRead: false,
        relatedId: 'leave_sample_1',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      this.showToast('success', 'Sample enterprise workforce data initialized.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seedDemoData');
    } finally {
      this.seeding.set(false);
    }
  }

  // ===========================================================================
  // Helpers
  // ===========================================================================
  private async calculateMetricsOnServer(payload: {
    clockInIso: string;
    clockOutIso?: string;
    shiftStartTime: string;
    shiftEndTime: string;
    graceMinutes: number;
    breakMinutes: number;
    isOvernight: boolean;
    isHoliday: boolean;
    isApprovedLeave: boolean;
  }): Promise<CalculatedAttendanceMetrics> {
    const token = await this.authStore.getIdToken();
    const cfg = this.officeConfig();
    const resp = await fetch('/api/attendance/calculate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...payload,
        overtimeThresholdMinutes: cfg?.overtimeThresholdMinutes ?? 15,
      }),
    });

    if (!resp.ok) {
      throw new Error('Server attendance calculation failed.');
    }
    return (await resp.json()) as CalculatedAttendanceMetrics;
  }

  private async writeAudit(input: {
    attendanceId: string;
    employeeId: string;
    employeeName: string;
    date: string;
    action: 'clock_in' | 'clock_out' | 'admin_edit' | 'admin_create';
    previousStatus: string;
    newStatus: string;
    reason: string;
  }): Promise<void> {
    const profile = this.authStore.profile();
    if (!profile) return;
    const db = getDb();
    try {
      await addDoc(collection(db, 'attendanceAudits'), {
        attendanceId: input.attendanceId,
        employeeId: input.employeeId,
        employeeName: input.employeeName,
        date: input.date,
        action: input.action,
        changedByUid: profile.uid,
        changedByName: profile.displayName,
        changedByRole: profile.role,
        previousStatus: input.previousStatus,
        newStatus: input.newStatus,
        reason: input.reason.slice(0, 500),
        timestamp: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'attendanceAudits');
    }
  }

  toMillis(ts: unknown): number {
    if (!ts) return 0;
    if (ts instanceof Timestamp) return ts.toMillis();
    if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
      return Number((ts as {seconds: number}).seconds) * 1000;
    }
    if (ts instanceof Date) return ts.getTime();
    return 0;
  }

  formatDateYmd(date: Date): string {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  formatHm(date: Date): string {
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${min}`;
  }

  formatMinutesAsHours(minutes: number): string {
    if (!minutes || minutes <= 0) return '0h 00m';
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
}
