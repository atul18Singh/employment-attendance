export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type UserRole = 'admin' | 'hr_manager' | 'employee';
export type EmployeeStatus = 'active' | 'inactive' | 'on_leave';
export type AttendanceStatus = 'present' | 'late' | 'half_day' | 'absent' | 'on_leave' | 'holiday';
export type LeaveType = 'casual' | 'sick' | 'earned' | 'unpaid';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type HolidayType = 'public' | 'company' | 'optional';

export interface LeaveBalance {
  casual: number;
  sick: number;
  earned: number;
  unpaid: number;
}

export interface UserProfile {
  id?: string;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  role: UserRole;
  employeeId: string;
  themePreference: 'light' | 'dark';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  photoUrl: string;
  email: string;
  phone: string;
  departmentId: string;
  departmentName: string;
  designation: string;
  joiningDate: string;
  status: EmployeeStatus;
  shiftId: string;
  shiftName: string;
  userId: string;
  leaveBalance: LeaveBalance;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmployeePublic {
  id: string;
  employeeCode: string;
  fullName: string;
  photoUrl: string;
  departmentId: string;
  departmentName: string;
  designation: string;
  status: EmployeeStatus;
  shiftId: string;
  shiftName: string;
  userId: string;
  isPublicDirectory: boolean;
  updatedAt?: unknown;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  managerId: string;
  managerName: string;
  description: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Shift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  isOvernight: boolean;
  workingDays: string[];
  isDefault: boolean;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
  type: HolidayType;
  description: string;
  isActive: boolean;
  createdAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  userId: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  shiftId: string;
  shiftName: string;
  date: string;
  clockInAt: unknown;
  clockOutAt: unknown;
  clockInTimeStr: string;
  clockOutTimeStr: string;
  totalWorkingMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  notes: string;
  isModifiedByAdmin: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceAudit {
  id: string;
  attendanceId: string;
  employeeId: string;
  employeeName: string;
  date: string;
  action: 'clock_in' | 'clock_out' | 'admin_edit' | 'admin_create';
  changedByUid: string;
  changedByName: string;
  changedByRole: UserRole;
  previousStatus: string;
  newStatus: string;
  reason: string;
  timestamp?: unknown;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  userId: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  attachmentName: string;
  attachmentDataUrl: string;
  status: LeaveStatus;
  reviewedByUid: string;
  reviewedByName: string;
  reviewComment: string;
  reviewedAt: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  targetUserId: string;
  title: string;
  message: string;
  category: 'leave' | 'attendance' | 'system';
  isRead: boolean;
  relatedId: string;
  createdAt?: unknown;
}

export interface OfficeConfig {
  id: string;
  companyName: string;
  defaultShiftId: string;
  defaultStartTime: string;
  defaultEndTime: string;
  gracePeriodMinutes: number;
  breakDurationMinutes: number;
  standardWorkHours: number;
  overtimeThresholdMinutes: number;
  isConfig: boolean;
  updatedAt?: unknown;
}

export const GENERATED_AVATARS = [
  '/src/assets/images/avatar_engineering_lead_1796374505212.jpg',
  '/src/assets/images/avatar_hr_director_1796374505612.jpg',
  '/src/assets/images/avatar_product_designer_1796374505570.jpg',
  '/src/assets/images/avatar_operations_manager_1796374506691.jpg',
  '/src/assets/images/avatar_software_engineer_1796374510759.jpg',
] as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'atul18singh@gmail.com';
