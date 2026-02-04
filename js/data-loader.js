/**
 * Data loading and caching module.
 * Fetches JSON data files and provides filtered access.
 */

const DataLoader = {
  _cache: {},
  _basePath: '',

  /**
   * Initialize base path. Uses relative paths since HTML files are at root.
   */
  init() {
    this._basePath = './';
  },

  /**
   * Fetch a JSON file with caching.
   */
  async fetch(filename) {
    if (this._cache[filename]) return this._cache[filename];

    const url = this._basePath + 'data/' + filename;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const data = await res.json();
      this._cache[filename] = data;
      return data;
    } catch (err) {
      console.error(`Failed to load ${filename}:`, err);
      throw err;
    }
  },

  /**
   * Load all data files in parallel.
   */
  async loadAll() {
    this.init();
    const [monthly, aggregates, timeSeries, programs, rates] = await Promise.all([
      this.fetch('monthly_data.json'),
      this.fetch('aggregates.json'),
      this.fetch('time_series.json'),
      this.fetch('programs.json'),
      this.fetch('exchange_rates.json'),
    ]);
    return { monthly, aggregates, timeSeries, programs, rates };
  },

  /**
   * Get aggregates data.
   */
  async getAggregates() {
    return this.fetch('aggregates.json');
  },

  /**
   * Get time series data.
   */
  async getTimeSeries() {
    return this.fetch('time_series.json');
  },

  /**
   * Get programs data.
   */
  async getPrograms() {
    return this.fetch('programs.json');
  },

  /**
   * Get monthly records, optionally filtered.
   */
  async getMonthly(filters = {}) {
    const data = await this.fetch('monthly_data.json');
    return this.applyFilters(data, filters);
  },

  /**
   * Apply filters to monthly data.
   */
  applyFilters(data, filters) {
    let result = data;

    if (filters.programs && filters.programs.length > 0) {
      result = result.filter(r => filters.programs.includes(r.program));
    }

    if (filters.batches && filters.batches.length > 0) {
      result = result.filter(r => filters.batches.includes(r.batch));
    }

    if (filters.dateFrom) {
      result = result.filter(r => r.month >= filters.dateFrom);
    }

    if (filters.dateTo) {
      result = result.filter(r => r.month <= filters.dateTo);
    }

    return result;
  },

  /**
   * Aggregate filtered data into time series format.
   */
  aggregateTimeSeries(records) {
    const monthly = {};

    records.forEach(r => {
      if (!monthly[r.month]) {
        monthly[r.month] = {
          month: r.month,
          jobs_created: 0, male_employment: 0, female_employment: 0,
          revenue_usd: 0, expenses_usd: 0, assets_usd: 0,
          followers_count: 0, products_sold: 0, num_startups: 0,
          website_followers: 0, instagram_followers: 0,
          facebook_followers: 0, linkedin_followers: 0,
          by_program: {}
        };
      }

      const m = monthly[r.month];
      m.jobs_created += r.jobs_created || 0;
      m.male_employment += r.male_employment || 0;
      m.female_employment += r.female_employment || 0;
      m.revenue_usd += r.revenue_usd || 0;
      m.expenses_usd += r.expenses_usd || 0;
      m.assets_usd += r.assets_usd || 0;
      m.followers_count += r.followers_count || 0;
      m.products_sold += r.products_sold || 0;
      m.num_startups += 1;
      m.website_followers += r.website_followers || 0;
      m.instagram_followers += r.instagram_followers || 0;
      m.facebook_followers += r.facebook_followers || 0;
      m.linkedin_followers += r.linkedin_followers || 0;

      if (!m.by_program[r.program]) {
        m.by_program[r.program] = {
          jobs_created: 0, revenue_usd: 0, male_employment: 0,
          female_employment: 0, followers_count: 0, num_startups: 0
        };
      }
      const bp = m.by_program[r.program];
      bp.jobs_created += r.jobs_created || 0;
      bp.revenue_usd += r.revenue_usd || 0;
      bp.male_employment += r.male_employment || 0;
      bp.female_employment += r.female_employment || 0;
      bp.followers_count += r.followers_count || 0;
      bp.num_startups += 1;
    });

    return Object.values(monthly).sort((a, b) => a.month.localeCompare(b.month));
  },

  /**
   * Get unique values for filter dropdowns.
   */
  async getFilterOptions() {
    const data = await this.fetch('monthly_data.json');
    const programs = [...new Set(data.map(r => r.program))].sort();
    const batches = [...new Set(data.map(r => r.batch).filter(Boolean))].sort();
    const months = [...new Set(data.map(r => r.month))].sort();
    return { programs, batches, months };
  },

  /**
   * Get all unique startup IDs with their program info.
   */
  async getStartupList() {
    const data = await this.fetch('monthly_data.json');
    const startups = {};
    data.forEach(r => {
      if (!r.startup_id) return;
      if (!startups[r.startup_id]) {
        startups[r.startup_id] = {
          id: r.startup_id,
          program: r.program,
          batch: r.batch,
          months: []
        };
      }
      startups[r.startup_id].months.push(r.month);
    });
    return Object.values(startups).map(s => ({
      ...s,
      monthsActive: s.months.length,
      firstMonth: s.months.sort()[0],
      lastMonth: s.months.sort().pop()
    }));
  },

  /**
   * Get all records for a specific startup.
   */
  async getStartupData(startupId) {
    const data = await this.fetch('monthly_data.json');
    return data
      .filter(r => r.startup_id === startupId)
      .sort((a, b) => a.month.localeCompare(b.month));
  }
};
