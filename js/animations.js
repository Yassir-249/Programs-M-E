/**
 * Animation utilities: counter animations, scroll triggers.
 */

const Animations = {
  /**
   * Animate a number counting up from 0 to target.
   * @param {HTMLElement} el - Element to update text content.
   * @param {number} target - Target number.
   * @param {object} options - { duration, prefix, suffix, decimals }
   */
  countUp(el, target, options = {}) {
    const {
      duration = 2000,
      prefix = '',
      suffix = '',
      decimals = 0
    } = options;

    const start = 0;
    const startTime = performance.now();

    const easeOutQuart = t => 1 - Math.pow(1 - t, 4);

    const update = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutQuart(progress);
      const current = start + (target - start) * easedProgress;

      el.textContent = prefix + Utils.formatNumber(current, decimals) + suffix;

      if (progress < 1) {
        requestAnimationFrame(update);
      }
    };

    requestAnimationFrame(update);
  },

  /**
   * Animate a currency value counting up.
   */
  countUpCurrency(el, target, options = {}) {
    const {
      duration = 2000,
      compact = true
    } = options;

    const startTime = performance.now();
    const easeOutQuart = t => 1 - Math.pow(1 - t, 4);

    const update = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutQuart(progress);
      const current = target * easedProgress;

      el.textContent = Utils.formatCurrency(current, compact);

      if (progress < 1) {
        requestAnimationFrame(update);
      }
    };

    requestAnimationFrame(update);
  },

  /**
   * Set up Intersection Observer for triggering animations when elements enter viewport.
   */
  setupScrollTriggers() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;

          // Trigger count-up animations
          if (el.dataset.countTarget) {
            const target = parseFloat(el.dataset.countTarget);
            const prefix = el.dataset.countPrefix || '';
            const suffix = el.dataset.countSuffix || '';
            const decimals = parseInt(el.dataset.countDecimals || '0');

            if (el.dataset.countType === 'currency') {
              this.countUpCurrency(el, target, { compact: true });
            } else {
              this.countUp(el, target, { prefix, suffix, decimals });
            }
            observer.unobserve(el);
          }

          // Trigger fade-in animations
          if (el.dataset.animate) {
            el.classList.add('animated');
            observer.unobserve(el);
          }
        }
      });
    }, {
      threshold: 0.2,
      rootMargin: '0px 0px -50px 0px'
    });

    // Observe all animatable elements
    document.querySelectorAll('[data-count-target], [data-animate]').forEach(el => {
      observer.observe(el);
    });

    return observer;
  },

  /**
   * Initialize AOS-like fade animations using CSS classes.
   */
  initFadeAnimations() {
    const style = document.createElement('style');
    style.textContent = `
      [data-animate] {
        opacity: 0;
        transform: translateY(20px);
        transition: opacity 0.6s ease, transform 0.6s ease;
      }
      [data-animate="fade-left"] {
        transform: translateX(-20px);
      }
      [data-animate="fade-right"] {
        transform: translateX(20px);
      }
      [data-animate="scale"] {
        transform: scale(0.95);
      }
      [data-animate].animated {
        opacity: 1;
        transform: translateY(0) translateX(0) scale(1);
      }
    `;
    document.head.appendChild(style);
  }
};
