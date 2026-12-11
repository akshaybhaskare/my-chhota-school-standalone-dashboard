const programs = [
  { name: 'Pre-Nursery', description: 'Stories, songs and sensory play.' },
  { name: 'Nursery', description: 'Early language, number sense and creative play.' },
  { name: 'LKG', description: 'Early reading, counting and learning with friends.' },
  { name: 'UKG', description: 'Building confidence for the move to primary school.' },
  { name: 'Day Care', description: 'Care routines, quiet play and flexible enquiries.' }
];
const statuses = ['New', 'Contacted', 'Visit scheduled', 'Admitted'];
const sampleRows = [
  ['Aditi Patil', 'Nursery', 'New'],
  ['Rahul Joshi', 'LKG', 'Visit scheduled'],
  ['Pooja Pawar', 'Pre-Nursery', 'Contacted'],
  ['Meera Shinde', 'Day Care', 'New'],
  ['Nikhil Jadhav', 'UKG', 'Admitted'],
  ['Riya Desai', 'Nursery', 'Contacted'],
  ['Neha Kulkarni', 'LKG', 'Visit scheduled'],
  ['Amol More', 'Nursery', 'Admitted'],
  ['Sneha Salunkhe', 'Day Care', 'Contacted'],
  ['Varun Kulkarni', 'Pre-Nursery', 'New'],
  ['Rashmi Patil', 'Nursery', 'New'],
  ['Kiran Desai', 'UKG', 'Admitted']
];

const enquiryKey = 'my-chhota-school.demo.enquiries.v1';
const announcementKey = 'my-chhota-school.demo.announcement.v1';
const defaultAnnouncement = 'Plan a visit to our Kharabwadi campus';
const pageLabels = { overview: 'Overview', enquiries: 'Enquiries', programs: 'Programs', content: 'Website Content' };
const get = selector => document.querySelector(selector);

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function create(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function makeSamples() {
  const now = Date.now();
  return sampleRows.map(([parent, program, status], index) => ({
    id: 'sample-' + index,
    parent,
    program,
    status,
    phone: '',
    notes: '',
    received: new Date(now - index * 86400000).toISOString()
  }));
}

const stored = load(enquiryKey, null);
let enquiries = Array.isArray(stored) ? stored : makeSamples();
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const sidebar = get('#sidebar');
const overlay = get('.overlay');
const menuButton = get('.menu-button');
const search = get('#search');
const filter = get('#filter');
const dialog = get('#enquiry-dialog');
const form = get('#enquiry-form');
const announcement = get('#announcement-form');
const toast = get('#toast');
let activeId;
let activeTrigger;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

function setMenu(open) {
  sidebar.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  overlay.hidden = !open;
}

menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') === 'false';
  setMenu(open);
  if (open) sidebar.querySelector('nav a[aria-current="page"]')?.focus();
});
overlay.addEventListener('click', () => {
  setMenu(false);
  menuButton.focus();
});
const desktop = window.matchMedia('(min-width: 761px)');
desktop.addEventListener('change', () => setMenu(false));

function renderRoute() {
  const route = location.hash.slice(1);
  const view = Object.hasOwn(pageLabels, route) ? route : 'overview';
  document.querySelectorAll('[data-view]').forEach(section => { section.hidden = section.id !== view; });
  sidebar.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  get('#page-label').textContent = pageLabels[view];
  setMenu(false);
}

window.addEventListener('hashchange', () => {
  renderRoute();
  window.scrollTo(0, 0);
  get('#main').focus({ preventScroll: true });
  drawTrend();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true' && !dialog.open) {
    setMenu(false);
    menuButton.focus();
  }
});

function badge(status) {
  return create('span', status, 'badge badge-' + status.toLowerCase().replaceAll(' ', '-'));
}

function filteredRows() {
  const term = search.value.trim().toLowerCase();
  return enquiries.filter(entry => (
    (!filter.value || entry.status === filter.value) &&
    [entry.parent, entry.phone, entry.program].some(text => text.toLowerCase().includes(term))
  ));
}

function renderTable(target, entries) {
  const rows = entries.map(entry => {
    const row = create('tr');
    const parent = create('td');
    parent.append(create('strong', entry.parent));
    if (entry.phone) parent.append(create('small', entry.phone));
    const status = create('td');
    status.append(badge(entry.status));
    const actions = create('td');
    const edit = create('button', 'Edit', 'button secondary row-button');
    edit.type = 'button';
    edit.setAttribute('aria-label', 'Edit enquiry for ' + entry.parent);
    edit.addEventListener('click', () => openEnquiry(entry, edit));
    actions.append(edit);
    row.append(parent, create('td', entry.program), create('td', dateFormat.format(new Date(entry.received))), status, actions);
    return row;
  });

  if (!rows.length) {
    const row = create('tr');
    const empty = create('td', 'No enquiries match your filters.');
    empty.colSpan = 5;
    row.append(empty);
    rows.push(row);
  }
  target.replaceChildren(...rows);
}

function renderEnquiries() {
  const visible = filteredRows();
  renderTable(get('#enquiry-rows'), visible);
  get('#result-count').textContent = visible.length + (visible.length === 1 ? ' enquiry' : ' enquiries');
}

function renderSummary() {
  const statusCounts = Object.fromEntries(statuses.map(status => [status, 0]));
  const programCounts = Object.fromEntries(programs.map(program => [program.name, 0]));
  enquiries.forEach(entry => {
    statusCounts[entry.status] += 1;
    programCounts[entry.program] += 1;
  });
  get('#metric-total').textContent = enquiries.length;
  get('#metric-follow').textContent = statusCounts.New + statusCounts.Contacted;
  get('#metric-visits').textContent = statusCounts['Visit scheduled'];
  get('#metric-admitted').textContent = statusCounts.Admitted;

  const peak = Math.max(1, ...Object.values(programCounts));
  get('#program-chart').replaceChildren(...programs.map(program => {
    const row = create('div', undefined, 'chart-row');
    const track = create('span', undefined, 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    const bar = create('span', undefined, 'bar-fill');
    bar.style.width = (programCounts[program.name] / peak * 100) + '%';
    track.append(bar);
    row.append(create('span', program.name), track, create('b', programCounts[program.name]));
    return row;
  }));

  get('#pipeline').replaceChildren(...statuses.map(status => {
    const row = create('div', undefined, 'pipeline-row');
    row.append(badge(status), create('strong', statusCounts[status]));
    return row;
  }));

  get('#program-cards').replaceChildren(...programs.map(program => {
    const card = create('article', undefined, 'program-card');
    const count = programCounts[program.name];
    const view = create('button', 'View enquiries', 'button secondary');
    view.type = 'button';
    view.addEventListener('click', () => {
      search.value = program.name;
      filter.value = '';
      renderEnquiries();
      location.hash = 'enquiries';
    });
    card.append(create('span', count + (count === 1 ? ' enquiry' : ' enquiries'), 'badge'), create('h2', program.name), create('p', program.description), view);
    return card;
  }));

  renderTable(get('#recent-rows'), enquiries.slice(0, 5));
  drawTrend();
}

function render() {
  renderSummary();
  renderEnquiries();
}

function setOptions(select, values) {
  select.replaceChildren(...values.map(value => {
    const option = create('option', value);
    option.value = value;
    return option;
  }));
}

setOptions(form.elements.program, programs.map(program => program.name));
setOptions(form.elements.status, statuses);

function openEnquiry(entry, trigger) {
  activeId = entry?.id;
  activeTrigger = trigger;
  form.reset();
  form.elements.parent.setCustomValidity('');
  form.elements.phone.setCustomValidity('');
  get('#dialog-title').textContent = entry ? 'Edit enquiry' : 'Add enquiry';
  if (entry) {
    ['parent', 'phone', 'program', 'status', 'notes'].forEach(key => { form.elements[key].value = entry[key]; });
  }
  dialog.showModal();
  form.elements.parent.focus();
}

document.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click', () => openEnquiry(null, button)));
get('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (activeTrigger?.isConnected) activeTrigger.focus();
  else get('#main').focus({ preventScroll: true });
});
form.addEventListener('input', () => {
  form.elements.parent.setCustomValidity('');
  form.elements.phone.setCustomValidity('');
});

form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = form.elements;
  const parent = fields.parent.value.trim();
  const phone = fields.phone.value.trim();
  if (!parent) {
    fields.parent.setCustomValidity('Enter the parent or guardian name.');
    fields.parent.reportValidity();
    return;
  }
  if (phone && (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) {
    fields.phone.setCustomValidity('Enter a valid contact number.');
    fields.phone.reportValidity();
    return;
  }

  const draft = { parent, phone, program: fields.program.value, status: fields.status.value, notes: fields.notes.value.trim() };
  if (activeId) {
    enquiries = enquiries.map(entry => entry.id === activeId ? { ...entry, ...draft } : entry);
  } else {
    enquiries = [{
      ...draft,
      id: 'enquiry-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      received: new Date().toISOString()
    }, ...enquiries];
  }
  const persisted = store(enquiryKey, enquiries);
  render();
  dialog.close();
  showToast(persisted ? 'Enquiry saved.' : 'Enquiry updated for this session.');
});

search.addEventListener('input', renderEnquiries);
filter.addEventListener('change', renderEnquiries);

function csvCell(value) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

get('#export').addEventListener('click', () => {
  const entries = filteredRows();
  if (!entries.length) {
    showToast('No enquiries to export.');
    return;
  }
  const rows = [['Parent', 'Phone', 'Program', 'Date received', 'Status', 'Notes']];
  entries.forEach(entry => rows.push([entry.parent, entry.phone, entry.program, entry.received.slice(0, 10), entry.status, entry.notes]));
  const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const download = create('a');
  download.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  download.download = 'chhota-school-enquiries.csv';
  document.body.append(download);
  download.click();
  setTimeout(() => {
    URL.revokeObjectURL(download.href);
    download.remove();
  }, 1000);
  showToast('Enquiries exported.');
});

const field = announcement.elements.announcement;
const preview = get('#preview-text');
field.value = load(announcementKey, defaultAnnouncement);
preview.textContent = field.value;

field.addEventListener('input', () => {
  field.setCustomValidity('');
  preview.textContent = field.value.trim() || defaultAnnouncement;
});

announcement.addEventListener('submit', event => {
  event.preventDefault();
  const message = field.value.trim();
  if (!message) {
    field.setCustomValidity('Enter an announcement.');
    field.reportValidity();
    return;
  }
  const persisted = store(announcementKey, message);
  field.value = message;
  preview.textContent = message;
  showToast(persisted ? 'Announcement draft saved.' : 'Announcement updated for this session.');
});



const chart = get('#trend-chart');
const chartDates = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const localDay = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');

function drawTrend() {
  const width = chart.clientWidth;
  if (width < 1) return;
  const ctx = chart.getContext('2d');
  if (!ctx) return;
  const height = chart.clientHeight || 172;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  chart.width = Math.round(width * scale);
  chart.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  const today = new Date();
  const days = Array.from({ length: 14 }, (_, index) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13 + index));
  const counts = new Map(days.map(day => [localDay(day), 0]));
  enquiries.forEach(entry => {
    const day = localDay(new Date(entry.received));
    if (counts.has(day)) counts.set(day, counts.get(day) + 1);
  });
  const values = [...counts.values()];
  const maximum = Math.max(2, ...values);
  const left = 26;
  const right = Math.max(left + 1, width - 7);
  const top = 14;
  const bottom = height - 11;
  const style = getComputedStyle(document.documentElement);
  ctx.font = '11px system-ui';
  ctx.fillStyle = style.getPropertyValue('--muted');
  ctx.strokeStyle = style.getPropertyValue('--line');
  ctx.setLineDash([3, 3]);
  [0, Math.floor(maximum / 2), maximum].forEach(value => {
    const y = bottom - (bottom - top) * value / maximum;
    ctx.fillText(String(value), 2, y + 4);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  const points = values.map((value, index) => [left + (right - left) * index / 13, bottom - (bottom - top) * value / maximum]);
  function trace() {
    ctx.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }
  trace();
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, '#9e71d664');
  gradient.addColorStop(1, '#9e71d607');
  ctx.fillStyle = gradient;
  ctx.fill();
  trace();
  ctx.strokeStyle = style.getPropertyValue('--accent');
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  get('#trend-labels').replaceChildren(...[0, 6, 13].map(index => create('span', chartDates.format(days[index]))));
  get('#trend-summary').textContent = days.map((day, index) => chartDates.format(day) + ': ' + values[index]).join('; ');
}

const themeButton = get('#theme-toggle');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  drawTrend();
}

setTheme(load('my-chhota-school.demo.dark', false) === true);
themeButton.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  setTheme(dark);
  store('my-chhota-school.demo.dark', dark);
});

function openSearch() {
  if (location.hash !== '#enquiries') {
    location.hash = 'enquiries';
    window.addEventListener('hashchange', () => search.focus(), { once: true });
  } else search.focus();
}
get('#quick-search').addEventListener('click', openSearch);
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !dialog.open) {
    event.preventDefault();
    openSearch();
  }
});

if ('ResizeObserver' in window) new ResizeObserver(drawTrend).observe(chart);
else window.addEventListener('resize', drawTrend);
renderRoute();
render();
