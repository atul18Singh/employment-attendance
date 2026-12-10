import {inject, Injectable} from '@angular/core';
import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import {AuthStore} from './auth-store';

export interface ExportPayload {
  reportTitle: string;
  subtitle?: string;
  columns: string[];
  rows: (string | number)[][];
}

@Injectable({providedIn: 'root'})
export class ReportExporter {
  private readonly authStore = inject(AuthStore);

  async downloadCsvOrExcel(format: 'csv' | 'xlsx', payload: ExportPayload): Promise<void> {
    const token = await this.authStore.getIdToken();
    const resp = await fetch('/api/reports/export', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        format,
        reportTitle: payload.reportTitle,
        columns: payload.columns,
        rows: payload.rows,
      }),
    });

    if (!resp.ok) {
      throw new Error(`Unable to generate ${format.toUpperCase()} export.`);
    }

    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safeName =
      payload.reportTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'attendance-report';
    anchor.href = url;
    anchor.download = `${safeName}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  downloadPdf(payload: ExportPayload): void {
    const doc = new jsPDF({orientation: 'landscape', unit: 'pt', format: 'a4'});

    doc.setFillColor(15, 41, 74); // Navy Blue #0F294A
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(payload.reportTitle, 36, 32);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const sub = payload.subtitle || `Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    doc.text(sub, 36, 48);

    autoTable(doc, {
      startY: 82,
      head: [payload.columns],
      body: payload.rows.map((r) => r.map((c) => String(c ?? ''))),
      styles: {
        fontSize: 8.5,
        cellPadding: 6,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [15, 41, 74],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      margin: {left: 36, right: 36},
    });

    const safeName =
      payload.reportTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'attendance-report';
    doc.save(`${safeName}.pdf`);
  }
}
