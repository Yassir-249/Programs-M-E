/**
 * Utility helpers for formatting and display.
 */

const Utils = {
  /**
   * Format a number with commas and optional decimal places.
   */
  formatNumber(num, decimals = 0) {
    if (num == null || isNaN(num)) return '0';
    return Number(num).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  },

  /**
   * Format as USD currency.
   */
  formatCurrency(num, compact = false) {
    if (num == null || isNaN(num)) return '$0';
    const n = Number(num);
    if (compact) {
      if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(1) + 'M';
      if (n >= 1_000) return '$' + (n / 1_000).toFixed(1) + 'K';
      return '$' + n.toFixed(0);
    }
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  },

  /**
   * Format a YYYY-MM-01 date to display format.
   */
  formatMonth(dateStr) {
    if (!dateStr) return '';
    const [year, month] = dateStr.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[parseInt(month) - 1] + ' ' + year;
  },

  /**
   * Chart.js color palette for programs.
   */
  chartColors: [
    '#F97316', '#3B82F6', '#10B981', '#8B5CF6',
    '#EC4899', '#14B8A6', '#F59E0B', '#6366F1',
    '#EF4444', '#06B6D4'
  ],

  chartColorsAlpha(alpha = 0.2) {
    return this.chartColors.map(c => {
      const r = parseInt(c.slice(1,3), 16);
      const g = parseInt(c.slice(3,5), 16);
      const b = parseInt(c.slice(5,7), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    });
  },

  /**
   * Get color for a program by index.
   */
  getColor(index) {
    return this.chartColors[index % this.chartColors.length];
  },

  /**
   * Debounce function calls.
   */
  debounce(fn, ms = 250) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  },

  /**
   * Parse URL hash into filter state.
   */
  parseHash() {
    const hash = window.location.hash.slice(1);
    if (!hash) return {};
    const params = new URLSearchParams(hash);
    const state = {};
    for (const [key, val] of params) {
      if (val.includes(',')) {
        state[key] = val.split(',');
      } else {
        state[key] = val;
      }
    }
    return state;
  },

  /**
   * Update URL hash from filter state.
   */
  updateHash(state) {
    const params = new URLSearchParams();
    for (const [key, val] of Object.entries(state)) {
      if (val && (Array.isArray(val) ? val.length > 0 : val !== '')) {
        params.set(key, Array.isArray(val) ? val.join(',') : val);
      }
    }
    const hash = params.toString();
    window.location.hash = hash || '';
  }
};
