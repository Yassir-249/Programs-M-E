/**
 * Chart.js configuration and rendering.
 */

const Charts = {
  _instances: {},
  _defaultAnimation: {
    duration: 1000,
    easing: 'easeOutQuart'
  },

  /**
   * Common Chart.js defaults.
   */
  setDefaults() {
    Chart.defaults.font.family = "'Inter', sans-serif";
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#6B7280';
    Chart.defaults.responsive = true;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation = this._defaultAnimation;

    // Ensure interactivity is enabled
    Chart.defaults.events = ['mousemove', 'mouseout', 'click', 'touchstart', 'touchmove'];
    Chart.defaults.hover.mode = 'nearest';
    Chart.defaults.hover.intersect = true;

    // Legend
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.padding = 16;

    // Tooltip - explicitly enabled with styling
    Chart.defaults.plugins.tooltip.enabled = true;
    Chart.defaults.plugins.tooltip.backgroundColor = '#1F2937';
    Chart.defaults.plugins.tooltip.titleColor = '#FFFFFF';
    Chart.defaults.plugins.tooltip.bodyColor = '#E5E7EB';
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.padding = 12;
    Chart.defaults.plugins.tooltip.titleFont = { weight: '600', size: 13 };
    Chart.defaults.plugins.tooltip.bodyFont = { size: 12 };
    Chart.defaults.plugins.tooltip.displayColors = true;
    Chart.defaults.plugins.tooltip.boxPadding = 4;
    Chart.defaults.plugins.tooltip.caretSize = 6;
  },

  /**
   * Create or update a chart instance.
   */
  createOrUpdate(canvasId, config) {
    if (this._instances[canvasId]) {
      this._instances[canvasId].destroy();
    }
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const ctx = canvas.getContext('2d');
    this._instances[canvasId] = new Chart(ctx, config);
    return this._instances[canvasId];
  },

  /**
   * Destroy a chart instance.
   */
  destroy(canvasId) {
    if (this._instances[canvasId]) {
      this._instances[canvasId].destroy();
      delete this._instances[canvasId];
    }
  },

  /**
   * Destroy all chart instances.
   */
  destroyAll() {
    Object.keys(this._instances).forEach(id => this.destroy(id));
  },

  // =====================
  // Section 1: Jobs & Employment
  // =====================

  /**
   * Line chart: Jobs created over time (stacked by program).
   */
  jobsOverTime(canvasId, timeSeries) {
    const labels = timeSeries.map(t => Utils.formatMonth(t.month));
    const programs = {};

    timeSeries.forEach(t => {
      if (!t.by_program) return;
      Object.entries(t.by_program).forEach(([prog, data]) => {
        if (!programs[prog]) programs[prog] = [];
      });
    });

    const programNames = Object.keys(programs);
    timeSeries.forEach(t => {
      programNames.forEach(prog => {
        const val = t.by_program && t.by_program[prog] ? t.by_program[prog].jobs_created : 0;
        programs[prog].push(val);
      });
    });

    const datasets = programNames.map((prog, i) => ({
      label: prog,
      data: programs[prog],
      borderColor: Utils.getColor(i),
      backgroundColor: Utils.chartColorsAlpha(0.1)[i],
      fill: true,
      tension: 0.3,
      borderWidth: 2,
      pointRadius: 1,
      pointHoverRadius: 5
    }));

    return this.createOrUpdate(canvasId, {
      type: 'line',
      data: { labels, datasets },
      options: {
        plugins: {
          title: { display: false },
          legend: { position: 'bottom' },
          tooltip: {
            mode: 'index',
            intersect: false,
            callbacks: {
              label: ctx => `${ctx.dataset.label}: ${Utils.formatNumber(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            stacked: true,
            title: { display: true, text: 'Jobs Created' },
            ticks: { callback: v => Utils.formatNumber(v) }
          }
        },
        interaction: { mode: 'nearest', axis: 'x', intersect: false }
      }
    });
  },

  /**
   * Doughnut: Male vs Female employment.
   */
  genderBreakdown(canvasId, data) {
    const male = data.reduce((s, r) => s + (r.male_employment || 0), 0);
    const female = data.reduce((s, r) => s + (r.female_employment || 0), 0);

    return this.createOrUpdate(canvasId, {
      type: 'doughnut',
      data: {
        labels: ['Male', 'Female'],
        datasets: [{
          data: [male, female],
          backgroundColor: ['#3B82F6', '#EC4899'],
          borderWidth: 0,
          hoverOffset: 8
        }]
      },
      options: {
        cutout: '65%',
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: ctx => {
                const total = male + female;
                const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
                return `${ctx.label}: ${Utils.formatNumber(ctx.parsed)} (${pct}%)`;
              }
            }
          }
        }
      }
    });
  },

  /**
   * Bar chart: Employment by age range.
   */
  employmentByAge(canvasId, data) {
    const ageRanges = {};

    data.forEach(r => {
      [r.age_range_male, r.age_range_female].forEach(range => {
        if (range && range.trim()) {
          const key = range.trim();
          ageRanges[key] = (ageRanges[key] || 0) + 1;
        }
      });
    });

    // Sort age ranges
    const order = ['18-23', '24-29', '30-35', '36-40', '41-45', 'above 45'];
    const sortedKeys = Object.keys(ageRanges).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    return this.createOrUpdate(canvasId, {
      type: 'bar',
      data: {
        labels: sortedKeys,
        datasets: [{
          label: 'Employees',
          data: sortedKeys.map(k => ageRanges[k]),
          backgroundColor: '#F97316',
          borderRadius: 6,
          barPercentage: 0.7
        }]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => `Count: ${Utils.formatNumber(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatNumber(v) }
          }
        }
      }
    });
  },

  /**
   * Bar chart: Jobs by program.
   */
  jobsByProgram(canvasId, data) {
    const programs = {};
    data.forEach(r => {
      programs[r.program] = (programs[r.program] || 0) + (r.jobs_created || 0);
    });

    const sorted = Object.entries(programs).sort((a, b) => b[1] - a[1]);
    const labels = sorted.map(s => s[0]);
    const values = sorted.map(s => s[1]);

    return this.createOrUpdate(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Jobs Created',
          data: values,
          backgroundColor: labels.map((_, i) => Utils.getColor(i)),
          borderRadius: 6,
          barPercentage: 0.7
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => `${Utils.formatNumber(ctx.parsed.x)} jobs`
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatNumber(v) }
          },
          y: { grid: { display: false } }
        }
      }
    });
  },

  // =====================
  // Section 2: Financial Performance
  // =====================

  /**
   * Line chart: Revenue trend.
   */
  revenueTrend(canvasId, timeSeries) {
    const labels = timeSeries.map(t => Utils.formatMonth(t.month));
    const data = timeSeries.map(t => Math.round(t.revenue_usd));

    return this.createOrUpdate(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Revenue (USD)',
          data,
          borderColor: '#10B981',
          backgroundColor: 'rgba(16,185,129,0.1)',
          fill: true,
          tension: 0.3,
          borderWidth: 2.5,
          pointRadius: 2,
          pointHoverRadius: 6
        }]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => Utils.formatCurrency(ctx.parsed.y)
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatCurrency(v, true) }
          }
        }
      }
    });
  },

  /**
   * Grouped bar: Revenue vs Expenses.
   */
  revenueVsExpenses(canvasId, timeSeries) {
    const labels = timeSeries.map(t => Utils.formatMonth(t.month));

    return this.createOrUpdate(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Revenue',
            data: timeSeries.map(t => Math.round(t.revenue_usd)),
            backgroundColor: '#10B981',
            borderRadius: 4,
            barPercentage: 0.8
          },
          {
            label: 'Expenses',
            data: timeSeries.map(t => Math.round(t.expenses_usd)),
            backgroundColor: '#EF4444',
            borderRadius: 4,
            barPercentage: 0.8
          }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.dataset.label}: ${Utils.formatCurrency(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatCurrency(v, true) }
          }
        }
      }
    });
  },

  /**
   * Area chart: Assets growth.
   */
  assetsGrowth(canvasId, timeSeries) {
    const labels = timeSeries.map(t => Utils.formatMonth(t.month));

    return this.createOrUpdate(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Assets (USD)',
          data: timeSeries.map(t => Math.round(t.assets_usd)),
          borderColor: '#8B5CF6',
          backgroundColor: 'rgba(139,92,246,0.15)',
          fill: true,
          tension: 0.3,
          borderWidth: 2,
          pointRadius: 1,
          pointHoverRadius: 5
        }]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => Utils.formatCurrency(ctx.parsed.y)
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatCurrency(v, true) }
          }
        }
      }
    });
  },

  /**
   * Horizontal bar: Revenue by program.
   */
  revenueByProgram(canvasId, data) {
    const programs = {};
    data.forEach(r => {
      programs[r.program] = (programs[r.program] || 0) + (r.revenue_usd || 0);
    });

    const sorted = Object.entries(programs).sort((a, b) => b[1] - a[1]);
    const labels = sorted.map(s => s[0]);
    const values = sorted.map(s => Math.round(s[1]));

    return this.createOrUpdate(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Revenue (USD)',
          data: values,
          backgroundColor: labels.map((_, i) => Utils.getColor(i)),
          borderRadius: 6,
          barPercentage: 0.7
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => Utils.formatCurrency(ctx.parsed.x)
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatCurrency(v, true) }
          },
          y: { grid: { display: false } }
        }
      }
    });
  },

  // =====================
  // Section 3: Digital Presence
  // =====================

  /**
   * Line chart: Total followers over time.
   */
  followersOverTime(canvasId, timeSeries) {
    const labels = timeSeries.map(t => Utils.formatMonth(t.month));

    return this.createOrUpdate(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Total Followers',
          data: timeSeries.map(t => t.followers_count || 0),
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59,130,246,0.1)',
          fill: true,
          tension: 0.3,
          borderWidth: 2.5,
          pointRadius: 2,
          pointHoverRadius: 6
        }]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => Utils.formatNumber(ctx.parsed.y) + ' followers'
            }
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { callback: v => Utils.formatNumber(v) }
          }
        }
      }
    });
  },

  /**
   * Doughnut: Platform breakdown.
   */
  platformBreakdown(canvasId, data) {
    const totals = {
      Facebook: data.reduce((s, r) => s + (r.facebook_followers || 0), 0),
      Instagram: data.reduce((s, r) => s + (r.instagram_followers || 0), 0),
      LinkedIn: data.reduce((s, r) => s + (r.linkedin_followers || 0), 0),
      Website: data.reduce((s, r) => s + (r.website_followers || 0), 0)
    };

    return this.createOrUpdate(canvasId, {
      type: 'doughnut',
      data: {
        labels: Object.keys(totals),
        datasets: [{
          data: Object.values(totals),
          backgroundColor: ['#3B82F6', '#EC4899', '#6366F1', '#10B981'],
          borderWidth: 0,
          hoverOffset: 8
        }]
      },
      options: {
        cutout: '65%',
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: ctx => {
                const total = Object.values(totals).reduce((a, b) => a + b, 0);
                const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
                return `${ctx.label}: ${Utils.formatNumber(ctx.parsed)} (${pct}%)`;
              }
            }
          }
        }
      }
    });
  },

  /**
   * Stacked bar: Platform adoption rate.
   */
  platformAdoption(canvasId, data) {
    // Group by month, count % of startups with each platform
    const byMonth = {};
    data.forEach(r => {
      if (!byMonth[r.month]) byMonth[r.month] = { total: 0, website: 0, instagram: 0, linkedin: 0, facebook: 0 };
      byMonth[r.month].total++;
      if (r.has_website) byMonth[r.month].website++;
      if (r.has_instagram) byMonth[r.month].instagram++;
      if (r.has_linkedin) byMonth[r.month].linkedin++;
      if (r.has_facebook) byMonth[r.month].facebook++;
    });

    const months = Object.keys(byMonth).sort();
    const labels = months.map(m => Utils.formatMonth(m));

    const pct = (key) => months.map(m => {
      const d = byMonth[m];
      return d.total > 0 ? Math.round((d[key] / d.total) * 100) : 0;
    });

    return this.createOrUpdate(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Facebook', data: pct('facebook'), backgroundColor: '#3B82F6', borderRadius: 2 },
          { label: 'Instagram', data: pct('instagram'), backgroundColor: '#EC4899', borderRadius: 2 },
          { label: 'LinkedIn', data: pct('linkedin'), backgroundColor: '#6366F1', borderRadius: 2 },
          { label: 'Website', data: pct('website'), backgroundColor: '#10B981', borderRadius: 2 }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}%`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, stacked: true },
          y: {
            stacked: true,
            max: 100,
            ticks: { callback: v => v + '%' },
            title: { display: true, text: '% of startups' }
          }
        }
      }
    });
  },

  // =====================
  // Section 4: Program Comparison
  // =====================

  /**
   * Radar chart: Programs compared.
   */
  programComparison(canvasId, programsData) {
    const names = Object.keys(programsData);
    // Normalize metrics to 0-100 scale
    const metrics = ['avg_jobs', 'avg_revenue_usd', 'total_followers', 'partnership_rate'];
    const metricLabels = ['Avg Jobs', 'Avg Revenue', 'Digital Presence', 'Partnership Rate'];

    const maxVals = metrics.map(m =>
      Math.max(...names.map(n => programsData[n][m] || 0), 1)
    );

    // Pick top 5 programs by startups
    const topPrograms = names
      .sort((a, b) => (programsData[b].total_startups || 0) - (programsData[a].total_startups || 0))
      .slice(0, 5);

    const datasets = topPrograms.map((prog, i) => ({
      label: prog,
      data: metrics.map((m, j) => {
        const val = programsData[prog][m] || 0;
        return Math.round((val / maxVals[j]) * 100);
      }),
      borderColor: Utils.getColor(i),
      backgroundColor: Utils.chartColorsAlpha(0.1)[i],
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 6
    }));

    return this.createOrUpdate(canvasId, {
      type: 'radar',
      data: { labels: metricLabels, datasets },
      options: {
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.dataset.label}: ${ctx.parsed.r}/100`
            }
          }
        },
        scales: {
          r: {
            beginAtZero: true,
            max: 100,
            ticks: { display: false },
            grid: { color: 'rgba(0,0,0,0.05)' },
            pointLabels: { font: { size: 11 } }
          }
        }
      }
    });
  },

  // =====================
  // Section 5: Startup Drill-Down
  // =====================

  /**
   * Individual startup time series.
   */
  startupTimeSeries(canvasId, records) {
    const labels = records.map(r => Utils.formatMonth(r.month));

    return this.createOrUpdate(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Revenue (USD)',
            data: records.map(r => r.revenue_usd || 0),
            borderColor: '#10B981',
            backgroundColor: 'rgba(16,185,129,0.1)',
            fill: true,
            tension: 0.3,
            borderWidth: 2,
            yAxisID: 'y'
          },
          {
            label: 'Jobs',
            data: records.map(r => r.jobs_created || 0),
            borderColor: '#F97316',
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 3,
            yAxisID: 'y1'
          },
          {
            label: 'Followers',
            data: records.map(r => r.followers_count || 0),
            borderColor: '#3B82F6',
            borderWidth: 2,
            borderDash: [5, 5],
            tension: 0.3,
            pointRadius: 2,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'bottom' },
          tooltip: { mode: 'index', intersect: false }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            title: { display: true, text: 'Revenue (USD)' },
            ticks: { callback: v => Utils.formatCurrency(v, true) }
          },
          y1: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            title: { display: true, text: 'Jobs / Followers' },
            grid: { drawOnChartArea: false }
          }
        }
      }
    });
  }
};
