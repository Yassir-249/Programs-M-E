/**
 * Landing page orchestrator.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Mobile nav toggle
  const navBtn = document.querySelector('.nav__mobile-btn');
  const navLinks = document.querySelector('.nav__links');
  if (navBtn && navLinks) {
    navBtn.addEventListener('click', () => {
      navLinks.classList.toggle('nav__links--open');
    });
  }

  // Init fade animations
  Animations.initFadeAnimations();

  try {
    // Load data
    DataLoader.init();
    const [aggregates, programs] = await Promise.all([
      DataLoader.getAggregates(),
      DataLoader.getPrograms()
    ]);

    // Populate KPI values
    populateKPIs(aggregates);

    // Populate program cards
    populateProgramCards(programs);

    // Setup scroll-triggered animations
    Animations.setupScrollTriggers();

  } catch (err) {
    console.error('Failed to load data:', err);
  }
});

function populateKPIs(agg) {
  const kpis = [
    { id: 'kpi-startups', value: agg.total_startups, type: 'number' },
    { id: 'kpi-jobs', value: agg.total_jobs_created, type: 'number' },
    { id: 'kpi-female', value: agg.total_female_employment, type: 'number' },
    { id: 'kpi-revenue', value: agg.total_revenue_usd, type: 'currency' },
    { id: 'kpi-programs', value: agg.programs_active, type: 'number' },
    { id: 'kpi-reach', value: agg.social_media_reach, type: 'number' }
  ];

  kpis.forEach(kpi => {
    const el = document.getElementById(kpi.id);
    if (!el) return;

    el.dataset.countTarget = kpi.value;
    el.dataset.countType = kpi.type;

    // Set initial value
    if (kpi.type === 'currency') {
      el.textContent = '$0';
    } else {
      el.textContent = '0';
    }
  });

  // Also set hero stats
  const heroStartups = document.getElementById('hero-startups');
  const heroPrograms = document.getElementById('hero-programs');
  const heroYears = document.getElementById('hero-years');

  if (heroStartups) heroStartups.textContent = agg.total_startups + '+';
  if (heroPrograms) heroPrograms.textContent = agg.programs_active;
  if (heroYears) {
    const startYear = parseInt(agg.date_range.start.slice(0, 4));
    const endYear = parseInt(agg.date_range.end.slice(0, 4));
    heroYears.textContent = (endYear - startYear + 1) + '+';
  }
}

function populateProgramCards(programs) {
  const container = document.getElementById('programs-grid');
  if (!container) return;

  const programDescriptions = {
    'Orange Corners Khartoum': 'Supporting young entrepreneurs in Khartoum through incubation, mentoring, and access to networks. A partnership with the Netherlands to foster innovation in Sudan.',
    'SANAD Incubation Program': 'Empowering startups through structured incubation with mentorship, business development support, and connections to funding opportunities.',
    'Orange Corners Sudan': 'Expanding the Orange Corners model across Sudan, providing incubation and acceleration support to early-stage entrepreneurs nationwide.',
    'Orange Corners Darfur': 'Bringing entrepreneurship support to Darfur, focusing on local economic development and youth empowerment in conflict-affected areas.',
    'OCIF Candidate (Post-Incubation Program)': 'Post-incubation investment facilitation for Orange Corners graduates, connecting startups with funding and growth opportunities.',
    'Orange Corners Alumni (Darfur & Khartoum)': 'Continued support network for Orange Corners graduates, providing ongoing mentorship and peer learning.',
    'SANAD Khartoum': 'Khartoum-focused track of the SANAD program, providing targeted support for startups in the capital.',
    'OCIF Candidate (Post OC Program)': 'Investment-readiness program for post-OC startups preparing for external funding.',
    '249Startups Alumni': 'Alumni network providing ongoing support and community for graduates of 249Startups programs.'
  };

  const icons = ['#F97316', '#3B82F6', '#10B981', '#8B5CF6', '#EC4899', '#14B8A6', '#F59E0B', '#6366F1', '#EF4444'];

  // Sort programs by number of startups
  const sorted = Object.values(programs).sort((a, b) => b.total_startups - a.total_startups);

  // Show top programs with meaningful data
  const topPrograms = sorted.filter(p => p.total_startups > 0).slice(0, 6);

  container.innerHTML = topPrograms.map((prog, i) => `
    <div class="program-card" data-animate="fade-up">
      <div class="program-card__header">
        <div class="program-card__icon" style="background:${icons[i]}20; color:${icons[i]}">
          ${getEmojiForProgram(prog.name)}
        </div>
        <div>
          <div class="program-card__name">${prog.name}</div>
          <div class="program-card__batch">${prog.batches.length > 0 ? prog.batches.join(', ') : prog.date_range.start.slice(0,4) + ' - ' + prog.date_range.end.slice(0,4)}</div>
        </div>
      </div>
      <p class="program-card__desc">${programDescriptions[prog.name] || 'Supporting Sudan\'s entrepreneurial ecosystem through structured programs and mentorship.'}</p>
      <div class="program-card__stats">
        <div class="program-card__stat">
          <div class="program-card__stat-value">${prog.total_startups}</div>
          <div class="program-card__stat-label">Startups</div>
        </div>
        <div class="program-card__stat">
          <div class="program-card__stat-value">${prog.total_jobs}</div>
          <div class="program-card__stat-label">Jobs</div>
        </div>
        <div class="program-card__stat">
          <div class="program-card__stat-value">${Utils.formatCurrency(prog.total_revenue_usd, true)}</div>
          <div class="program-card__stat-label">Revenue</div>
        </div>
      </div>
    </div>
  `).join('');
}

function getEmojiForProgram(name) {
  if (name.includes('Orange Corners')) return '&#x1F34A;';
  if (name.includes('SANAD')) return '&#x1F91D;';
  if (name.includes('OCIF')) return '&#x1F4B0;';
  if (name.includes('Alumni')) return '&#x1F393;';
  if (name.includes('Rhino')) return '&#x1F98F;';
  if (name.includes('SME')) return '&#x1F680;';
  if (name.includes('Ghaith')) return '&#x1F331;';
  return '&#x2B50;';
}
