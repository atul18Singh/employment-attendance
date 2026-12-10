import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import {ThemeStore} from '../services/theme-store';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

export interface ChartDatasetInput {
  label: string;
  data: number[];
  backgroundColor?: string | string[];
  borderColor?: string;
  fill?: boolean;
  tension?: number;
  borderRadius?: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-attendance-chart',
  template: `
    <div class="relative w-full" [style.height.px]="height()">
      <canvas #canvasEl></canvas>
    </div>
  `,
})
export class AttendanceChart implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly themeStore = inject(ThemeStore);

  readonly type = input<'bar' | 'line' | 'doughnut'>('bar');
  readonly labels = input<string[]>([]);
  readonly datasets = input<ChartDatasetInput[]>([]);
  readonly height = input<number>(240);

  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvasEl');
  private chartInstance: Chart | null = null;

  constructor() {
    effect(() => {
      const canvas = this.canvasRef()?.nativeElement;
      const chartType = this.type();
      const labels = this.labels();
      const datasets = this.datasets();
      const dark = this.themeStore.isDark();

      if (!isPlatformBrowser(this.platformId) || !canvas) return;

      this.renderChart(canvas, chartType, labels, datasets, dark);
    });
  }

  private renderChart(
    canvas: HTMLCanvasElement,
    chartType: 'bar' | 'line' | 'doughnut',
    labels: string[],
    datasets: ChartDatasetInput[],
    dark: boolean,
  ): void {
    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }

    const textColor = dark ? '#cbd5e1' : '#475569';
    const gridColor = dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)';

    const config: ChartConfiguration = {
      type: chartType,
      data: {
        labels,
        datasets: datasets.map((ds) => ({
          ...ds,
          borderWidth: chartType === 'doughnut' ? 0 : 2,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {duration: 250},
        plugins: {
          legend: {
            position: chartType === 'doughnut' ? 'bottom' : 'top',
            labels: {
              color: textColor,
              boxWidth: 10,
              boxHeight: 10,
              padding: 14,
              font: {
                family: "'DM Sans', system-ui, sans-serif",
                size: 12,
              },
            },
          },
          tooltip: {
            backgroundColor: dark ? '#0f172a' : '#0f294a',
            titleColor: '#ffffff',
            bodyColor: '#e2e8f0',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales:
          chartType === 'doughnut'
            ? undefined
            : {
                x: {
                  grid: {display: false},
                  ticks: {
                    color: textColor,
                    font: {family: "'DM Sans', sans-serif", size: 11},
                  },
                },
                y: {
                  beginAtZero: true,
                  grid: {color: gridColor},
                  ticks: {
                    color: textColor,
                    precision: 0,
                    font: {family: "'JetBrains Mono', monospace", size: 11},
                  },
                },
              },
      },
    };

    this.chartInstance = new Chart(canvas, config);
  }

  ngOnDestroy(): void {
    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }
  }
}
