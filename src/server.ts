import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, {NextFunction, Request, Response} from 'express';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {getApp, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import ExcelJS from 'exceljs';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({limit: '2mb'}));

// Load Firebase Project ID from provisioned config for ID token verification (no IAM required)
function getFirebaseProjectId(): string | null {
  try {
    const candidates = [
      join(process.cwd(), 'firebase-applet-config.json'),
      join(import.meta.dirname, '../../../firebase-applet-config.json'),
    ];
    for (const filePath of candidates) {
      if (existsSync(filePath)) {
        const raw = JSON.parse(readFileSync(filePath, 'utf-8')) as {
          projectId?: string;
        };
        if (
          raw.projectId &&
          raw.projectId !== 'remixed-project-id'
        ) {
          return raw.projectId;
        }
      }
    }
  } catch {
    // Fallback handled gracefully
  }
  return null;
}

const firebaseProjectId = getFirebaseProjectId();
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({projectId: firebaseProjectId})
  : null;

interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({error: 'Missing or invalid authorization token.'});
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({error: 'Empty authorization token.'});
    return;
  }

  if (!adminApp) {
    res.status(503).json({error: 'Authentication verifier is not configured.'});
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.authUid = decoded.uid;
    req.authEmail = decoded.email ?? '';
    next();
  } catch {
    res.status(401).json({error: 'Invalid or expired authentication token.'});
  }
}

function parseTimeToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 540;
  return h * 60 + m;
}

function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  // Prevent CSV/Excel formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'meridian-attendance-api',
    serverTime: new Date().toISOString(),
  });
});

// Authoritative server clock endpoint
app.get('/api/time', (_req, res) => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  res.json({
    serverIso: now.toISOString(),
    epochMs: now.getTime(),
    serverDate: `${yyyy}-${mm}-${dd}`,
    serverTimeStr: `${hh}:${min}`,
  });
});

// Server-side attendance business rules calculator
app.post('/api/attendance/calculate', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = req.body as Record<string, unknown>;
  const clockInIso = typeof body['clockInIso'] === 'string' ? body['clockInIso'] : '';
  const clockOutIso = typeof body['clockOutIso'] === 'string' ? body['clockOutIso'] : '';
  const shiftStartTime =
    typeof body['shiftStartTime'] === 'string' && /^\d{2}:\d{2}$/.test(body['shiftStartTime'])
      ? body['shiftStartTime']
      : '09:00';
  const shiftEndTime =
    typeof body['shiftEndTime'] === 'string' && /^\d{2}:\d{2}$/.test(body['shiftEndTime'])
      ? body['shiftEndTime']
      : '18:00';
  const graceMinutes =
    typeof body['graceMinutes'] === 'number' && Number.isFinite(body['graceMinutes'])
      ? Math.max(0, Math.min(120, Math.round(body['graceMinutes'])))
      : 15;
  const configuredBreakMinutes =
    typeof body['breakMinutes'] === 'number' && Number.isFinite(body['breakMinutes'])
      ? Math.max(0, Math.min(240, Math.round(body['breakMinutes'])))
      : 60;
  const isOvernight = Boolean(body['isOvernight']);
  const isHoliday = Boolean(body['isHoliday']);
  const isApprovedLeave = Boolean(body['isApprovedLeave']);
  const overtimeThresholdMinutes =
    typeof body['overtimeThresholdMinutes'] === 'number' &&
    Number.isFinite(body['overtimeThresholdMinutes'])
      ? Math.max(0, Math.min(240, Math.round(body['overtimeThresholdMinutes'])))
      : 15;

  if (isHoliday) {
    res.json({
      lateMinutes: 0,
      earlyDepartureMinutes: 0,
      totalWorkingMinutes: 0,
      breakMinutes: 0,
      overtimeMinutes: 0,
      status: 'holiday',
    });
    return;
  }

  if (isApprovedLeave) {
    res.json({
      lateMinutes: 0,
      earlyDepartureMinutes: 0,
      totalWorkingMinutes: 0,
      breakMinutes: 0,
      overtimeMinutes: 0,
      status: 'on_leave',
    });
    return;
  }

  const clockInDate = clockInIso ? new Date(clockInIso) : null;
  if (!clockInDate || Number.isNaN(clockInDate.getTime())) {
    res.status(400).json({error: 'Valid clockInIso timestamp is required.'});
    return;
  }

  const startMin = parseTimeToMinutes(shiftStartTime);
  let endMin = parseTimeToMinutes(shiftEndTime);
  if (isOvernight || endMin <= startMin) {
    endMin += 1440;
  }

  const expectedNetShiftMinutes = Math.max(60, endMin - startMin - configuredBreakMinutes);

  let inMin = clockInDate.getHours() * 60 + clockInDate.getMinutes();
  // Handle overnight clock-ins occurring past midnight (e.g. 00:15 for a 22:00 shift)
  if (isOvernight && inMin < startMin - 360) {
    inMin += 1440;
  }

  const rawLate = Math.max(0, inMin - startMin);
  const lateMinutes = rawLate > graceMinutes ? rawLate : 0;

  let totalWorkingMinutes = 0;
  let earlyDepartureMinutes = 0;
  let overtimeMinutes = 0;
  let effectiveBreakMinutes = 0;

  if (clockOutIso) {
    const clockOutDate = new Date(clockOutIso);
    if (Number.isNaN(clockOutDate.getTime())) {
      res.status(400).json({error: 'Invalid clockOutIso timestamp.'});
      return;
    }

    const grossMinutes = Math.max(
      0,
      Math.round((clockOutDate.getTime() - clockInDate.getTime()) / 60000),
    );
    effectiveBreakMinutes = grossMinutes >= configuredBreakMinutes + 120 ? configuredBreakMinutes : 0;
    totalWorkingMinutes = Math.max(0, grossMinutes - effectiveBreakMinutes);

    let outMin = clockOutDate.getHours() * 60 + clockOutDate.getMinutes();
    if (isOvernight || outMin < inMin) {
      outMin += 1440;
    }

    if (outMin < endMin) {
      earlyDepartureMinutes = Math.max(0, endMin - outMin);
    }

    const extraWorked = totalWorkingMinutes - expectedNetShiftMinutes;
    if (extraWorked > overtimeThresholdMinutes) {
      overtimeMinutes = extraWorked;
    }
  }

  let status: 'present' | 'late' | 'half_day' = 'present';
  if (clockOutIso && totalWorkingMinutes > 0 && totalWorkingMinutes < expectedNetShiftMinutes * 0.55) {
    status = 'half_day';
  } else if (lateMinutes > 0) {
    status = 'late';
  }

  res.json({
    lateMinutes,
    earlyDepartureMinutes,
    totalWorkingMinutes,
    breakMinutes: effectiveBreakMinutes,
    overtimeMinutes,
    status,
  });
});

// Server-side CSV and Excel (.xlsx) report generator
app.post('/api/reports/export', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body as Record<string, unknown>;
  const format = body['format'] === 'xlsx' ? 'xlsx' : 'csv';
  const reportTitle =
    typeof body['reportTitle'] === 'string' && body['reportTitle'].trim()
      ? body['reportTitle'].trim().slice(0, 80)
      : 'Attendance Report';
  const rawColumns = Array.isArray(body['columns']) ? body['columns'] : [];
  const rawRows = Array.isArray(body['rows']) ? body['rows'] : [];

  const columns = rawColumns
    .filter((c): c is string => typeof c === 'string')
    .map((c) => c.slice(0, 64));

  if (columns.length === 0 || columns.length > 25) {
    res.status(400).json({error: 'Report columns must contain between 1 and 25 headers.'});
    return;
  }

  if (rawRows.length > 5000) {
    res.status(400).json({error: 'Export row limit exceeded (max 5000 rows).'});
    return;
  }

  const safeFileBase = reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'attendance-report';

  if (format === 'csv') {
    const headerLine = columns.map(escapeCsvCell).join(',');
    const bodyLines = rawRows.map((row) => {
      const cells = Array.isArray(row) ? row : [];
      return columns.map((_, idx) => escapeCsvCell(cells[idx] ?? '')).join(',');
    });
    const csvContent = [headerLine, ...bodyLines].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileBase}.csv"`);
    res.send(csvContent);
    return;
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Meridian Attendance';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(reportTitle.slice(0, 31));

  sheet.addRow([reportTitle]);
  sheet.getRow(1).font = {bold: true, size: 14, color: {argb: 'FF0F294A'}};
  sheet.addRow([`Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`]);
  sheet.getRow(2).font = {size: 10, color: {argb: 'FF64748B'}};
  sheet.addRow([]);

  const headerRow = sheet.addRow(columns.map((c) => sanitizeSpreadsheetCell(c)));
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FF0F294A'},
    };
    cell.font = {bold: true, color: {argb: 'FFFFFFFF'}, size: 10};
    cell.alignment = {vertical: 'middle', horizontal: 'left'};
  });

  for (const row of rawRows) {
    const cells = Array.isArray(row) ? row : [];
    const normalized = columns.map((_, idx) => {
      const val = cells[idx];
      return typeof val === 'number' ? val : sanitizeSpreadsheetCell(val ?? '');
    });
    sheet.addRow(normalized);
  }

  sheet.columns.forEach((col, i) => {
    const headerLen = columns[i]?.length ?? 12;
    col.width = Math.min(36, Math.max(14, headerLen + 6));
  });

  const buffer = await workbook.xlsx.writeBuffer();
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileBase}.xlsx"`);
  res.send(Buffer.from(buffer));
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
