// The day sheet: doctors across the top, half-hours down the side.
import { html, fill, api, queryString, today, shiftDate, isDate, longDate, clock, money, plural } from '../lib.js';
import { slots, slotOf } from '../config.js';
import { bookPanel, appointmentPanel } from '../actions.js';

let pickedDoctor = null; // the one doctor shown on a phone
let department = '';

export default async function daySheet(main, { query, go }) {
  const date = isDate(query.date) ? query.date : today();
  const visit = (day) => go(`/day${day === today() ? '' : queryString({ date: day })}`);

  fill(main, html`
    <div class="page-head day-head">
      <div>
        <h1>${longDate(date)}</h1>
        <p class="sub" data-summary>&nbsp;</p>
      </div>
      <div class="tools">
        <div class="stepper">
          <button class="btn" type="button" data-step="-1">Previous day</button>
          ${date === today() ? '' : html`<button class="btn" type="button" data-today>Today</button>`}
          <button class="btn" type="button" data-step="1">Next day</button>
        </div>
        <label class="inline">Go to <input type="date" value="${date}" data-date></label>
        <label class="inline">Department <select data-department><option value="">All</option></select></label>
      </div>
    </div>
    <div data-sheet><p class="loading">Loading…</p></div>`);

  const sheet = main.querySelector('[data-sheet]');
  let day;

  const block = (a) => {
    const note = a.Status === 'Cancelled' ? 'Cancelled'
      : a.Pending > 0 ? `${money(a.Pending)} pending`
        : a.Paid > 0 ? `${money(a.Paid)} paid`
          : a.Status === 'Completed' ? 'Completed, unpaid' : 'Scheduled';
    const odd = a.Time.slice(0, 5) !== slotOf(a.Time) ? `${clock(a.Time)}, ` : '';
    return html`<button class="visit visit-${a.Status.toLowerCase()}" type="button" data-visit="${a.Appointment_ID}">
      <b>${a.Patient_Name}</b><span>${odd}${note}<span class="visually-hidden">, ${a.Status}, ${clock(a.Time)}</span></span></button>`;
  };

  const draw = () => {
    const { doctors, appointments } = day;
    const names = [...new Map(doctors.map((d) => [d.Department_ID, d.Department_Name]))];
    if (!names.some(([id]) => String(id) === department)) department = '';
    fill(main.querySelector('[data-department]'), html`<option value="">All</option>${names.map(([id, name]) => html`<option value="${id}"${String(id) === department ? html` selected` : ''}>${name}</option>`)}`);

    const shown = doctors.filter((d) => !department || String(d.Department_ID) === department);
    const visible = appointments.filter((a) => shown.some((d) => d.Doctor_ID === a.Doctor_ID));
    const count = (status) => visible.filter((a) => a.Status === status).length;
    main.querySelector('[data-summary]').textContent = visible.length
      ? `${plural(visible.length - count('Cancelled'), 'appointment')}: ${count('Completed')} completed, ${count('Scheduled')} to go. ${count('Cancelled')} cancelled.`
      : 'No appointments yet.';

    if (!doctors.length) {
      fill(sheet, html`<p class="empty">No doctors yet. <a href="#/departments">Add a department</a>, then <a href="#/doctors">add a doctor</a>, and their column appears here.</p>`);
      return;
    }
    if (!shown.some((d) => d.Doctor_ID === pickedDoctor)) {
      pickedDoctor = (shown.find((d) => visible.some((a) => a.Doctor_ID === d.Doctor_ID)) || shown[0]).Doctor_ID;
    }
    const now = new Date();
    const nowSlot = date === today() ? slotOf(`${now.getHours()}:${now.getMinutes()}`) : '';
    const bookable = date >= today();
    const picked = (d) => (d.Doctor_ID === pickedDoctor ? 'picked' : '');
    const scroller = sheet.querySelector('.sheet-scroll');
    const place = scroller && [scroller.scrollLeft, scroller.scrollTop];

    fill(sheet, html`
      <label class="doctor-pick">Doctor
        <select data-doctor>${shown.map((d) => html`<option value="${d.Doctor_ID}"${picked(d) ? html` selected` : ''}>${d.Name}, ${d.Department_Name}</option>`)}</select>
      </label>
      <div class="sheet-scroll" tabindex="0" role="region" aria-label="Appointments by doctor and time">
      <table class="sheet">
        <caption class="visually-hidden">Appointments on ${longDate(date)}</caption>
        <thead><tr><th class="corner" scope="col"><span class="visually-hidden">Time</span></th>
          ${shown.map((d) => html`<th scope="col" class="${picked(d)}"><b>${d.Name}</b><span>${d.Department_Name}</span></th>`)}</tr></thead>
        <tbody>${slots(visible.map((a) => a.Time)).map((slot) => html`<tr class="${slot.endsWith(':00') ? 'hour' : ''}">
          <th scope="row" class="${slot === nowSlot ? 'now' : ''}">${clock(slot)}${slot === nowSlot ? html`<span class="visually-hidden">, now</span>` : ''}</th>
          ${shown.map((d) => {
    const here = visible.filter((a) => a.Doctor_ID === d.Doctor_ID && slotOf(a.Time) === slot);
    const free = bookable && !here.some((a) => a.Status !== 'Cancelled');
    return html`<td class="${picked(d)}"><div class="cell">${here.map(block)}${free
      ? html`<button class="free" type="button" data-book="${slot}" data-doctor-id="${d.Doctor_ID}" aria-label="Book ${d.Name} at ${clock(slot)}"><span aria-hidden="true">Book ${clock(slot)}</span></button>` : ''}</div></td>`;
  })}</tr>`)}</tbody>
      </table></div>`);
    if (place) sheet.querySelector('.sheet-scroll').scrollTo(...place);
  };

  // Once the page is visible, bring the current time into view.
  const shown = () => {
    const now = sheet.querySelector('.now');
    if (now) { const box = sheet.querySelector('.sheet-scroll'); box.scrollTop = now.offsetTop - box.clientHeight / 2; }
  };

  const refresh = async () => { day = await api(`/appointments/day${queryString({ date })}`); draw(); };

  main.querySelector('.page-head').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.step) visit(shiftDate(date, Number(button.dataset.step)));
    else if (button && 'today' in button.dataset) visit(today());
  });
  main.querySelector('[data-date]').addEventListener('change', (event) => { if (isDate(event.target.value)) visit(event.target.value); });
  main.querySelector('[data-department]').addEventListener('change', (event) => { department = event.target.value; draw(); });
  sheet.addEventListener('change', (event) => {
    if ('doctor' in event.target.dataset) { pickedDoctor = Number(event.target.value); draw(); sheet.querySelector('[data-doctor]').focus(); }
  });
  sheet.addEventListener('click', (event) => {
    const visitButton = event.target.closest('[data-visit]');
    const free = event.target.closest('[data-book]');
    if (visitButton) appointmentPanel(Number(visitButton.dataset.visit), refresh);
    if (free) bookPanel({ doctorId: free.dataset.doctorId, date, time: free.dataset.book, done: (saved) => (saved.Date === date ? refresh() : visit(saved.Date)) });
  });

  await refresh();
  return { title: 'Day sheet', refresh, shown, date, afterBooking: (saved) => (saved.Date === date ? refresh() : visit(saved.Date)) };
}
