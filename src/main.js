import './base.css';
import './styles.css';

const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

const header = $('[data-header]');
const menuToggle = $('.menu-toggle');
const siteNav = $('#site-nav');

const setMenuState = (isOpen) => {
  header.classList.toggle('menu-open', isOpen);
  document.body.classList.toggle('is-menu-open', isOpen);
  menuToggle.setAttribute('aria-expanded', String(isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
};

menuToggle?.addEventListener('click', () => {
  setMenuState(!header.classList.contains('menu-open'));
});

$$('#site-nav a').forEach((link) => {
  link.addEventListener('click', () => setMenuState(false));
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && header.classList.contains('menu-open')) {
    setMenuState(false);
    menuToggle.focus();
  }
});

const updateHeader = () => {
  header.classList.toggle('is-scrolled', window.scrollY > 32);
};

updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

const revealItems = $$('.reveal');
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });

  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add('is-visible'));
}

// Portfolio filters
const filterButtons = $$('.filter-button');
const projectCards = $$('.project-card');

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const filter = button.dataset.filter;

    filterButtons.forEach((item) => {
      const isActive = item === button;
      item.classList.toggle('is-active', isActive);
      item.setAttribute('aria-pressed', String(isActive));
    });

    projectCards.forEach((card, index) => {
      const shouldShow = filter === 'all' || card.dataset.category === filter;
      card.classList.toggle('is-hidden', !shouldShow);
      if (shouldShow) {
        card.style.animationDelay = `${index * 55}ms`;
      }
    });
  });
});

// Before / after slider
const comparison = $('[data-comparison]');
const comparisonRange = $('.comparison__range', comparison);

const updateComparison = (value) => {
  comparison.style.setProperty('--comparison-position', `${value}%`);
};

comparisonRange?.addEventListener('input', (event) => updateComparison(event.target.value));

// Demonstration renovation calculator
const calculator = $('#cost-calculator');
const calcArea = $('#calc-area');
const calcSpace = $('#calc-space');
const calcType = $('#calc-type');
const calcResult = $('#calc-result');
const calcRange = $('#calc-range');

const rates = {
  apartment: {
    cosmetic: [17000, 24000],
    capital: [43000, 59000],
    design: [68000, 92000],
  },
  house: {
    cosmetic: [22000, 32000],
    capital: [52000, 72000],
    design: [76000, 105000],
  },
  commercial: {
    cosmetic: [28000, 40000],
    capital: [62000, 90000],
    design: [85000, 125000],
  },
};

const formatMoney = (value) => new Intl.NumberFormat('ru-RU').format(Math.round(value));
const formatMillions = (value) => `${(value / 1000000).toFixed(1).replace('.', ',')} млн ₽`;

const updateCalculation = () => {
  if (!calculator) return;

  const area = Math.min(2000, Math.max(15, Number(calcArea.value) || 15));
  const [lowRate, highRate] = rates[calcSpace.value][calcType.value];
  const low = area * lowRate;
  const high = area * highRate;

  calcResult.textContent = `от ${formatMoney(low)} ₽`;
  calcRange.textContent = `Диапазон: ${formatMillions(low)}–${formatMillions(high)}`;
};

[calcArea, calcSpace, calcType].forEach((control) => {
  control?.addEventListener('input', updateCalculation);
  control?.addEventListener('change', updateCalculation);
});

updateCalculation();

$('[data-scroll-contact]')?.addEventListener('click', () => {
  $('#contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// FAQ accordion
const faqItems = $$('.faq-item');

const closeFaqItem = (item) => {
  const button = $('button', item);
  const answer = $('.faq-answer', item);
  item.classList.remove('is-open');
  button.setAttribute('aria-expanded', 'false');
  answer.classList.remove('is-visible');
  window.setTimeout(() => {
    if (!item.classList.contains('is-open')) answer.hidden = true;
  }, 330);
};

const openFaqItem = (item) => {
  const button = $('button', item);
  const answer = $('.faq-answer', item);
  answer.hidden = false;
  item.classList.add('is-open');
  button.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => answer.classList.add('is-visible'));
};

faqItems.forEach((item) => {
  const button = $('button', item);
  const answer = $('.faq-answer', item);

  if (item.classList.contains('is-open')) {
    answer.hidden = false;
    answer.classList.add('is-visible');
  } else {
    answer.hidden = true;
  }

  button.addEventListener('click', () => {
    const shouldOpen = !item.classList.contains('is-open');
    faqItems.filter((faqItem) => faqItem !== item && faqItem.classList.contains('is-open')).forEach(closeFaqItem);
    if (shouldOpen) openFaqItem(item);
    else closeFaqItem(item);
  });
});

// Demo contact form
const contactForm = $('#contact-form');
const formMessage = $('#form-message');

contactForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  contactForm.reset();
  formMessage.hidden = false;
  formMessage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
