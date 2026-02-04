/**
 * Dashboard page orchestrator.
 * Initializes filters, loads data, renders all chart sections.
 */

let _allData = [];
let _programsData = {};

document.addEventListener('DOMContentLoaded', async () => {
  // Mobile nav toggle
  const navBtn = document.querySelector('.nav__mobile-btn');
  const navLinks = document.querySelector('.nav__links');
  if (navBtn && navLinks) {
    navBtn.addEventListener('click', () => {
      navLinks.classList.toggle('nav__links--open');
    });
  }

  // Mobile filter toggle
  const filterToggle = document.querySelector('.filter-bar__toggle');
  const filterFields = document.querySelector('.filter-bar__fields');
  if (filterToggle && filterFields) {
    filterToggle.addEventListener('click', () => {
      filterFields.classList.toggle('filter-bar__fields--open');
    });
  }

  Charts.setDefaults();

  try {
    DataLoader.init();
    const { monthly, programs } = await DataLoader.loadAll();
    _allData = monthly;
    _programsData = programs;

    // Initialize filters
    await Filters.init();

    // Initial render with all data
    renderAllSections(_allData);

    // Listen for filter changes
    Filters.onChange((filterState) => {
      const filtered = DataLoader.applyFilters(_allData, filterState);
      renderAllSections(filtered);
    });

    // Initialize drill-down
    initDrillDown();

    // Apply any initial filters from URL hash
    const hashState = Filters.getState();
    if (hashState.programs.length || hashState.batches.length || hashState.dateFrom || hashState.dateTo) {
      const filtered = DataLoader.applyFilters(_allData, hashState);
      renderAllSections(filtered);
    }

  } catch (err) {
    console.error('Dashboard init failed:', err);
    document.querySelector('.dashboard').innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">&#x26A0;</div>
        <div class="empty-state__text">Failed to load dashboard data</div>
        <div class="empty-state__hint">${err.message}</div>
      </div>
    `;
  }
});

function renderAllSections(data) {
  if (!data || data.length === 0) {
    showNoData();
    return;
  }

  const timeSeries = DataLoader.aggregateTimeSeries(data);

  // Update summary stats
  updateSummaryStats(data);

  // Section 1: Jobs & Employment
  Charts.jobsOverTime('chart-jobs-time', timeSeries);
  Charts.genderBreakdown('chart-gender', data);
  Charts.employmentByAge('chart-age', data);
  Charts.jobsByProgram('chart-jobs-program', data);

  // Section 2: Financial Performance
  Charts.revenueTrend('chart-revenue-trend', timeSeries);
  Charts.revenueVsExpenses('chart-rev-vs-exp', timeSeries);
  Charts.assetsGrowth('chart-assets', timeSeries);
  Charts.revenueByProgram('chart-revenue-program', data);

  // Section 3: Digital Presence
  Charts.followersOverTime('chart-followers-time', timeSeries);
  Charts.platformBreakdown('chart-platform', data);
  Charts.platformAdoption('chart-platform-adoption', data);

  // Section 4: Program Comparison
  Charts.programComparison('chart-radar', _programsData);
  renderProgramTable(data);
}

function updateSummaryStats(data) {
  const statsEl = document.getElementById('dashboard-stats');
  if (!statsEl) return;

  const startups = new Set(data.filter(r => r.startup_id).map(r => r.startup_id)).size;
  const jobs = data.reduce((s, r) => s + (r.jobs_created || 0), 0);
  const revenue = data.reduce((s, r) => s + (r.revenue_usd || 0), 0);
  const months = new Set(data.map(r => r.month)).size;

  statsEl.innerHTML = `
    <div class="kpi-card kpi-card--sm">
      <div class="kpi-card__value">${Utils.formatNumber(startups)}</div>
      <div class="kpi-card__label">Startups</div>
    </div>
    <div class="kpi-card kpi-card--sm">
      <div class="kpi-card__value">${Utils.formatNumber(jobs)}</div>
      <div class="kpi-card__label">Jobs Created</div>
    </div>
    <div class="kpi-card kpi-card--sm">
      <div class="kpi-card__value">${Utils.formatCurrency(revenue, true)}</div>
      <div class="kpi-card__label">Total Revenue</div>
    </div>
    <div class="kpi-card kpi-card--sm">
      <div class="kpi-card__value">${months}</div>
      <div class="kpi-card__label">Months of Data</div>
    </div>
  `;
}

function renderProgramTable(data) {
  const container = document.getElementById('program-table');
  if (!container) return;

  const programs = {};
  data.forEach(r => {
    if (!programs[r.program]) {
      programs[r.program] = {
        startups: new Set(), jobs: 0, revenue: 0, followers: 0, records: 0
      };
    }
    if (r.startup_id) programs[r.program].startups.add(r.startup_id);
    programs[r.program].jobs += r.jobs_created || 0;
    programs[r.program].revenue += r.revenue_usd || 0;
    programs[r.program].followers += r.followers_count || 0;
    programs[r.program].records++;
  });

  const sorted = Object.entries(programs)
    .map(([name, d]) => ({ name, startups: d.startups.size, jobs: d.jobs, revenue: d.revenue, followers: d.followers, records: d.records }))
    .sort((a, b) => b.startups - a.startups);

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Program</th>
          <th class="num">Startups</th>
          <th class="num">Jobs</th>
          <th class="num">Revenue (USD)</th>
          <th class="num">Followers</th>
          <th class="num">Records</th>
        </tr>
      </thead>
      <tbody>
        ${sorted.map(p => `
          <tr>
            <td>${p.name}</td>
            <td class="num">${Utils.formatNumber(p.startups)}</td>
            <td class="num">${Utils.formatNumber(p.jobs)}</td>
            <td class="num">${Utils.formatCurrency(p.revenue, true)}</td>
            <td class="num">${Utils.formatNumber(p.followers)}</td>
            <td class="num">${Utils.formatNumber(p.records)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  // Sortable columns
  container.querySelectorAll('th').forEach((th, colIdx) => {
    th.addEventListener('click', () => {
      const tbody = container.querySelector('tbody');
      const rows = [...tbody.querySelectorAll('tr')];
      const isNum = th.classList.contains('num');

      const sortDir = th.dataset.sort === 'asc' ? 'desc' : 'asc';
      container.querySelectorAll('th').forEach(h => delete h.dataset.sort);
      th.dataset.sort = sortDir;

      rows.sort((a, b) => {
        const aVal = a.children[colIdx].textContent.trim();
        const bVal = b.children[colIdx].textContent.trim();

        if (isNum) {
          const aNum = parseFloat(aVal.replace(/[$,KM%]/g, '')) || 0;
          const bNum = parseFloat(bVal.replace(/[$,KM%]/g, '')) || 0;
          return sortDir === 'asc' ? aNum - bNum : bNum - aNum;
        }
        return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      });

      rows.forEach(r => tbody.appendChild(r));
    });
  });
}

function showNoData() {
  document.querySelectorAll('.chart-card__body').forEach(el => {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">&#x1F50D;</div>
        <div class="empty-state__text">No data matches filters</div>
        <div class="empty-state__hint">Try adjusting your filter criteria</div>
      </div>
    `;
  });
}

// =====================
// Startup Drill-Down
// =====================

async function initDrillDown() {
  const searchInput = document.getElementById('startup-search');
  const suggestionsEl = document.getElementById('startup-suggestions');
  const profileEl = document.getElementById('startup-profile');

  if (!searchInput || !suggestionsEl) return;

  const startups = await DataLoader.getStartupList();

  const showSuggestions = Utils.debounce((query) => {
    if (!query || query.length < 2) {
      suggestionsEl.classList.remove('drilldown__suggestions--open');
      return;
    }

    const matches = startups
      .filter(s => s.id.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 15);

    if (matches.length === 0) {
      suggestionsEl.classList.remove('drilldown__suggestions--open');
      return;
    }

    suggestionsEl.innerHTML = matches.map(s => `
      <div class="drilldown__suggestion" data-id="${s.id}">
        <div class="drilldown__suggestion-id">${s.id}</div>
        <div class="drilldown__suggestion-info">${s.program} &middot; ${s.monthsActive} months</div>
      </div>
    `).join('');

    suggestionsEl.classList.add('drilldown__suggestions--open');
  }, 200);

  searchInput.addEventListener('input', () => showSuggestions(searchInput.value));

  searchInput.addEventListener('focus', () => {
    if (searchInput.value.length >= 2) showSuggestions(searchInput.value);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.drilldown__search')) {
      suggestionsEl.classList.remove('drilldown__suggestions--open');
    }
  });

  suggestionsEl.addEventListener('click', async (e) => {
    const suggestion = e.target.closest('.drilldown__suggestion');
    if (!suggestion) return;

    const id = suggestion.dataset.id;
    searchInput.value = id;
    suggestionsEl.classList.remove('drilldown__suggestions--open');

    await renderStartupProfile(id, profileEl);
  });
}

async function renderStartupProfile(startupId, profileEl) {
  if (!profileEl) return;

  const records = await DataLoader.getStartupData(startupId);
  if (records.length === 0) {
    profileEl.innerHTML = '<div class="empty-state"><div class="empty-state__text">No data found for this startup</div></div>';
    return;
  }

  const first = records[0];
  const last = records[records.length - 1];
  const totalRevenue = records.reduce((s, r) => s + (r.revenue_usd || 0), 0);
  const totalJobs = records.reduce((s, r) => s + (r.jobs_created || 0), 0);

  profileEl.innerHTML = `
    <div class="drilldown__profile">
      <div class="drilldown__profile-card">
        <div class="drilldown__profile-id">${startupId}</div>
        <div class="drilldown__profile-meta">
          <div class="drilldown__meta-item">
            <span class="drilldown__meta-label">Program</span>
            <span class="drilldown__meta-value">${first.program}</span>
          </div>
          <div class="drilldown__meta-item">
            <span class="drilldown__meta-label">Batch</span>
            <span class="drilldown__meta-value">${first.batch || 'N/A'}</span>
          </div>
          <div class="drilldown__meta-item">
            <span class="drilldown__meta-label">Months Active</span>
            <span class="drilldown__meta-value">${records.length}</span>
          </div>
          <div class="drilldown__meta-item">
            <span class="drilldown__meta-label">Period</span>
            <span class="drilldown__meta-value">${Utils.formatMonth(first.month)} - ${Utils.formatMonth(last.month)}</span>
          </div>
          <div class="drilldown__meta-item">
            <span class="drilldown__meta-label">Total Revenue</span>
            <span class="drilldown__meta-value">${Utils.formatCurrency(totalRevenue)}</span>
          </div>
          <div class="drilldown__meta-item">
            <span class="drilldown__meta-label">Total Jobs</span>
            <span class="drilldown__meta-value">${Utils.formatNumber(totalJobs)}</span>
          </div>
        </div>
      </div>
      <div class="drilldown__charts">
        <div class="chart-card">
          <div class="chart-card__header">
            <div>
              <div class="chart-card__title">Performance Over Time</div>
              <div class="chart-card__subtitle">Revenue, jobs, and followers</div>
            </div>
          </div>
          <div class="chart-card__body" style="height:350px;">
            <canvas id="chart-startup-detail"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;

  Charts.startupTimeSeries('chart-startup-detail', records);
}
