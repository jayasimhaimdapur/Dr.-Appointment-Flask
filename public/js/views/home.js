// The first page: pick a day, see every doctor with their free times, tap one to book it.
import { html, fill, api, queryString, today, shiftDate, isDate, clock, dayAndDate, plural } from '../lib.js';
import { slots, slotOf } from '../config.js';
import { bookPanel } from '../actions.js';
import { doctorIcon } from '../icons.js';

const TIMES_SHOWN = 8;
const DAYS_SHOWN = 7;

const upcoming = (date) => {
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return slots().filter((slot) => date > today() || (date === today() && slot > time));
};

export default async function home(main, { query, replace }) {
  // After closing time there is nothing left to book today, so start with tomorrow.
  const first = upcoming(today()).length ? today() : shiftDate(today(), 1);
  let date = isDate(query.date) && query.date >= today() ? query.date : first;
  let department = query.department || '';
  let day;

  fill(main, html`
    <section class="hero">
      <picture><source media="(max-width: 820px)" srcset="img/doctor.jpg" width="829" height="580">
        <img src="img/doctor-wide.jpg" width="2079" height="540" alt="A doctor listening to a patient’s chest with a stethoscope"></picture>
      <div class="hero-text">
        <h1>Book a doctor’s appointment</h1>
        <p>Choose a day, then tap a free time beside the doctor you need.</p>
      </div>
      <svg class="pulse" fill="none" aria-hidden="true"><path pathLength="1" d="M0 46H178l13-11 13 11h20l11 11 18-51 20 69 12-29h24l15-14 17 14H2600"/></svg>
    </section>
    <section class="finder" aria-label="Find a free time">
      <div class="days" data-days></div>
      <div class="depts" data-depts></div>
      <p class="sub" data-summary aria-live="polite"></p>
      <ul class="doctors" data-doctors></ul>
    </section>`);
  const daysBox = main.querySelector('[data-days]');
  const deptBox = main.querySelector('[data-depts]');
  const list = main.querySelector('[data-doctors]');

  const drawDays = () => {
    const days = Array.from({ length: DAYS_SHOWN }, (_, i) => shiftDate(today(), i));
    fill(daysBox, html`<div class="day-strip" role="group" aria-label="Day">${days.map((iso) => {
      const [weekday, rest] = dayAndDate(iso).split(', ');
      const [number, month] = rest.split(' ');
      return html`<button type="button" class="day" data-day="${iso}" aria-pressed="${String(iso === date)}"><span>${iso === today() ? 'Today' : weekday}</span><b>${number}</b><span>${month}</span></button>`;
    })}</div>
    <label class="other-day">Another date <input type="date" min="${today()}" value="${date}" data-date></label>`);
  };

  const draw = () => {
    const departments = [...new Map(day.doctors.map((d) => [String(d.Department_ID), d]))];
    if (!departments.some(([id]) => id === department)) department = '';
    fill(deptBox, departments.length > 1 ? html`<div class="dept-row" role="group" aria-label="Department">
      <button type="button" class="dept" data-dept="" aria-pressed="${String(!department)}">All doctors</button>
      ${departments.map(([id, d]) => html`<button type="button" class="dept" data-dept="${id}" aria-pressed="${String(id === department)}">${doctorIcon({ Department_Name: d.Department_Name })}${d.Department_Name}</button>`)}</div>` : '');

    const times = upcoming(date);
    const taken = new Set(day.appointments.filter((a) => a.Status !== 'Cancelled').map((a) => `${a.Doctor_ID} ${slotOf(a.Time)}`));
    const doctors = day.doctors.filter((d) => !department || String(d.Department_ID) === department)
      .map((d) => ({ ...d, free: times.filter((slot) => !taken.has(`${d.Doctor_ID} ${slot}`)) }));
    const open = doctors.reduce((sum, d) => sum + d.free.length, 0);
    main.querySelector('[data-summary]').textContent = day.doctors.length
      ? `${dayAndDate(date)}: ${plural(open, 'free time')} with ${plural(doctors.length, 'doctor')}` : '';

    fill(list, day.doctors.length ? doctors.map((d) => html`<li class="doctor">
      <div class="who"><span class="mark">${doctorIcon(d)}</span>
        <div><h2>${d.Name}</h2><p>${d.Specialization}</p><p class="where">${d.Department_Name}, ${d.Location}</p></div></div>
      ${d.free.length ? html`<div class="times" role="group" aria-label="Free times with ${d.Name}">
        ${d.free.slice(0, TIMES_SHOWN).map((slot) => html`<button type="button" class="time" data-time="${slot}" data-doctor="${d.Doctor_ID}">${clock(slot)}</button>`)}
        ${d.free.length > TIMES_SHOWN ? html`<button type="button" class="btn btn-link" data-time="" data-doctor="${d.Doctor_ID}">${d.free.length - TIMES_SHOWN} more<span class="visually-hidden"> times with ${d.Name}</span></button>` : ''}
      </div>` : html`<p class="none">${times.length ? 'Fully booked on this day.' : 'No times left today. Choose another day.'}</p>`}
    </li>`) : html`<li class="empty">No doctors yet. <a href="#/departments">Add a department</a>, then <a href="#/doctors">add a doctor</a>, and their free times appear here.</li>`);
  };

  const refresh = async () => { day = await api(`/appointments/day${queryString({ date })}`); draw(); };
  const remember = () => replace(`/${queryString({ date: date === first ? '' : date, department })}`);
  const choose = async (next) => {
    if (!isDate(next) || next < today()) return;
    date = next;
    drawDays();
    remember();
    await refresh();
  };
  const afterBooking = (saved) => (saved.Date === date ? refresh() : choose(saved.Date));

  daysBox.addEventListener('click', (event) => {
    const button = event.target.closest('[data-day]');
    if (button) choose(button.dataset.day).then(() => daysBox.querySelector(`[data-day="${date}"]`)?.focus());
  });
  daysBox.addEventListener('change', (event) => { if ('date' in event.target.dataset) choose(event.target.value); });
  deptBox.addEventListener('click', (event) => {
    const button = event.target.closest('[data-dept]');
    if (!button) return;
    department = button.dataset.dept;
    remember();
    draw();
    deptBox.querySelector(`[data-dept="${department}"]`)?.focus();
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-time]');
    if (button) bookPanel({ doctorId: button.dataset.doctor, date, time: button.dataset.time, done: afterBooking });
  });

  drawDays();
  await refresh();
  return { title: 'Find a doctor', refresh, afterBooking, get date() { return date; } };
}
