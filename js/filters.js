/**
 * Filter state management and event system for the dashboard.
 */

const Filters = {
  _state: {
    programs: [],
    batches: [],
    dateFrom: '',
    dateTo: ''
  },
  _listeners: [],
  _options: { programs: [], batches: [], months: [] },

  /**
   * Initialize filters: populate dropdowns, restore from URL hash.
   */
  async init() {
    this._options = await DataLoader.getFilterOptions();

    this._buildMultiSelect('program-filter', this._options.programs, 'programs', 'All Programs');
    this._buildMultiSelect('batch-filter', this._options.batches, 'batches', 'All Batches');
    this._buildDateInputs();
    this._setupReset();

    // Restore from URL hash
    const hash = Utils.parseHash();
    if (hash.programs) {
      this._state.programs = Array.isArray(hash.programs) ? hash.programs : [hash.programs];
    }
    if (hash.batches) {
      this._state.batches = Array.isArray(hash.batches) ? hash.batches : [hash.batches];
    }
    if (hash.from) this._state.dateFrom = hash.from;
    if (hash.to) this._state.dateTo = hash.to;

    // Sync UI with restored state
    this._syncUI();
    this._updateActiveCount();
  },

  /**
   * Build a multi-select dropdown.
   */
  _buildMultiSelect(containerId, options, stateKey, placeholder) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.classList.add('multi-select');
    container.innerHTML = `
      <div class="multi-select__trigger">
        <span class="multi-select__trigger-text">${placeholder}</span>
        <span class="multi-select__count" style="display:none">0</span>
      </div>
      <div class="multi-select__dropdown">
        ${options.map(opt => `
          <label class="multi-select__option">
            <input type="checkbox" value="${opt}">
            <span>${opt}</span>
          </label>
        `).join('')}
      </div>
    `;

    const trigger = container.querySelector('.multi-select__trigger');
    const dropdown = container.querySelector('.multi-select__dropdown');
    const triggerText = container.querySelector('.multi-select__trigger-text');
    const countBadge = container.querySelector('.multi-select__count');

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      // Close other dropdowns
      document.querySelectorAll('.multi-select__dropdown--open').forEach(d => {
        if (d !== dropdown) d.classList.remove('multi-select__dropdown--open');
      });
      dropdown.classList.toggle('multi-select__dropdown--open');
    });

    dropdown.addEventListener('change', () => {
      const checked = [...dropdown.querySelectorAll('input:checked')].map(i => i.value);
      this._state[stateKey] = checked;

      if (checked.length === 0) {
        triggerText.textContent = placeholder;
        countBadge.style.display = 'none';
      } else if (checked.length === 1) {
        triggerText.textContent = checked[0];
        countBadge.style.display = 'none';
      } else {
        triggerText.textContent = checked[0];
        countBadge.textContent = checked.length;
        countBadge.style.display = 'inline';
      }

      this._emitChange();
    });

    // Close on outside click
    document.addEventListener('click', () => {
      dropdown.classList.remove('multi-select__dropdown--open');
    });

    dropdown.addEventListener('click', e => e.stopPropagation());
  },

  /**
   * Build date range inputs.
   */
  _buildDateInputs() {
    const fromInput = document.getElementById('date-from');
    const toInput = document.getElementById('date-to');
    if (!fromInput || !toInput) return;

    fromInput.addEventListener('change', () => {
      this._state.dateFrom = fromInput.value ? fromInput.value + '-01' : '';
      this._emitChange();
    });

    toInput.addEventListener('change', () => {
      this._state.dateTo = toInput.value ? toInput.value + '-01' : '';
      this._emitChange();
    });
  },

  /**
   * Setup reset button.
   */
  _setupReset() {
    const btn = document.getElementById('filter-reset');
    if (!btn) return;

    btn.addEventListener('click', () => {
      this._state = { programs: [], batches: [], dateFrom: '', dateTo: '' };
      this._syncUI();
      this._emitChange();
    });
  },

  /**
   * Sync UI elements with current state.
   */
  _syncUI() {
    // Multi-selects
    ['program-filter', 'batch-filter'].forEach(id => {
      const container = document.getElementById(id);
      if (!container) return;
      const stateKey = id === 'program-filter' ? 'programs' : 'batches';
      const placeholder = id === 'program-filter' ? 'All Programs' : 'All Batches';

      container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.checked = this._state[stateKey].includes(cb.value);
      });

      const triggerText = container.querySelector('.multi-select__trigger-text');
      const countBadge = container.querySelector('.multi-select__count');
      const count = this._state[stateKey].length;

      if (count === 0) {
        triggerText.textContent = placeholder;
        countBadge.style.display = 'none';
      } else if (count === 1) {
        triggerText.textContent = this._state[stateKey][0];
        countBadge.style.display = 'none';
      } else {
        triggerText.textContent = this._state[stateKey][0];
        countBadge.textContent = count;
        countBadge.style.display = 'inline';
      }
    });

    // Date inputs
    const fromInput = document.getElementById('date-from');
    const toInput = document.getElementById('date-to');
    if (fromInput) fromInput.value = this._state.dateFrom ? this._state.dateFrom.slice(0, 7) : '';
    if (toInput) toInput.value = this._state.dateTo ? this._state.dateTo.slice(0, 7) : '';
  },

  /**
   * Update the active filters count display.
   */
  _updateActiveCount() {
    const el = document.getElementById('filter-active-count');
    if (!el) return;
    let count = 0;
    if (this._state.programs.length) count++;
    if (this._state.batches.length) count++;
    if (this._state.dateFrom) count++;
    if (this._state.dateTo) count++;

    el.textContent = count > 0 ? `${count} filter${count > 1 ? 's' : ''} active` : '';
    el.style.display = count > 0 ? 'block' : 'none';
  },

  /**
   * Register a callback for filter changes.
   */
  onChange(callback) {
    this._listeners.push(callback);
  },

  /**
   * Emit filter change event.
   */
  _emitChange() {
    this._updateActiveCount();

    // Update URL hash
    Utils.updateHash({
      programs: this._state.programs,
      batches: this._state.batches,
      from: this._state.dateFrom,
      to: this._state.dateTo
    });

    // Notify listeners
    const state = this.getState();
    this._listeners.forEach(fn => fn(state));
  },

  /**
   * Get current filter state.
   */
  getState() {
    return { ...this._state };
  }
};
