// Appointments, patients, doctors, departments, payments and prescriptions as searchable lists.
import {
  html, fill, api, queryString, debounce, dayAndDate, shortDate, clock, money, phoneText, plural,
} from '../lib.js';
import { table, pager, statusTag } from '../ui.js';
import * as act from '../actions.js';

// Shared frame: heading, one "add" button, filters kept in the address bar, results, page buttons.
function listView({ title, add, filters, load, onClick }) {
  return async (main, { query, path, replace }) => {
    const state = { ...query };
    fill(main, html`
      <div class="page-head">
        <div><h1>${title}</h1><p class="sub" data-summary>&nbsp;</p></div>
        ${add ? html`<button class="btn btn-main" type="button" data-add>${add.label}</button>` : ''}
      </div>
      ${filters ? html`<div class="filters" role="search">${filters(state)}</div>` : ''}
      <div data-results><p class="loading">Loading…</p></div>`);
    const results = main.querySelector('[data-results]');
    const summary = main.querySelector('[data-summary]');
    let request = 0;
    let rows = [];

    const refresh = async () => {
      const ticket = (request += 1);
      const page = await load(state);
      if (ticket !== request) return;
      rows = page.rows;
      if (!rows.length && Number(state.page) > 1) { state.page = 1; await refresh(); return; }
      summary.textContent = page.summary;
      fill(results, html`${page.body}${page.paging ? pager(page.paging) : ''}`);
    };
    const update = async () => {
      replace(`${path}${queryString(state)}`);
      try { await refresh(); } catch (error) { fill(results, html`<p class="form-error" role="alert">${error.message}</p>`); }
    };
    const typed = debounce(update, 220);

    main.querySelector('.filters')?.addEventListener('input', (event) => {
      state[event.target.name] = event.target.value;
      state.page = '';
      if (event.target.type === 'search') typed(); else update();
    });
    main.querySelector('[data-add]')?.addEventListener('click', () => add.run(refresh));
    results.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.page) {
        state.page = button.dataset.page;
        update().then(() => main.scrollIntoView());
        return;
      }
      onClick?.(button.dataset, (key, id) => rows.find((row) => row[key] === Number(id)), refresh);
    });
    await refresh();
    return { title, refresh };
  };
}

const search = (state, label) => html`<label class="grow">${label}<input type="search" name="search" value="${state.search}" autocomplete="off"></label>`;
const choose = (state, name, label, options) => html`<label>${label}<select name="${name}"><option value="">All</option>${options.map((o) => {
  const { value, text } = typeof o === 'object' ? o : { value: o, text: o };
  return html`<option value="${value}"${String(value) === state[name] ? html` selected` : ''}>${text}</option>`;
})}</select></label>`;
const rowButtons = (id, name) => html`
  <button class="btn btn-link" type="button" data-edit="${id}">Edit<span class="visually-hidden"> ${name}</span></button>
  <button class="btn btn-link danger" type="button" data-delete="${id}">Delete<span class="visually-hidden"> ${name}</span></button>`;
const filtered = (state) => ['search', 'status', 'method', 'department', 'from', 'to'].some((key) => state[key]);
const blank = (state, what) => (filtered(state) ? 'Nothing matches. Try a wider search.' : what);

export const appointments = listView({
  title: 'Appointments',
  filters: (s) => html`${search(s, 'Patient or doctor')}
    ${choose(s, 'status', 'Status', ['Scheduled', 'Completed', 'Cancelled'])}
    <label>From<input type="date" name="from" value="${s.from}"></label>
    <label>To<input type="date" name="to" value="${s.to}"></label>`,
  load: async (s) => {
    const data = await api(`/appointments${queryString(s)}`);
    return {
      rows: data.rows,
      paging: data,
      summary: plural(data.total, 'appointment'),
      body: table({
        caption: 'Appointments',
        rows: data.rows,
        empty: blank(s, 'No appointments yet. Use Book appointment to add the first one.'),
        columns: [
          { head: 'Patient', cell: (a) => html`<button class="btn-name" type="button" data-open="${a.Appointment_ID}">${a.Patient_Name}</button>` },
          { head: 'Date', cell: (a) => dayAndDate(a.Date) },
          { head: 'Time', cell: (a) => clock(a.Time) },
          { head: 'Doctor', cell: (a) => a.Doctor_Name },
          { head: 'Department', cell: (a) => a.Department_Name },
          { head: 'Status', cell: (a) => statusTag(a.Status) },
          { head: 'Paid', align: 'num', cell: (a) => money(a.Paid) },
        ],
      }),
    };
  },
  onClick: ({ open }, row, refresh) => { if (open) act.appointmentPanel(Number(open), refresh); },
});

export const patients = listView({
  title: 'Patients',
  add: { label: 'Add patient', run: (refresh) => act.patientPanel({ done: refresh }) },
  filters: (s) => search(s, 'Name, phone or email'),
  load: async (s) => {
    const data = await api(`/patients${queryString(s)}`);
    return {
      rows: data.rows,
      paging: data,
      summary: plural(data.total, 'patient'),
      body: table({
        caption: 'Patients',
        rows: data.rows,
        empty: blank(s, 'No patients yet. Add one here, or while booking an appointment.'),
        columns: [
          { head: 'Name', cell: (p) => html`<a class="btn-name" href="#/patients/${p.Patient_ID}">${p.Name}</a>` },
          { head: 'Age', cell: (p) => p.Age },
          { head: 'Gender', cell: (p) => p.Gender },
          { head: 'Phone', cell: (p) => html`<span class="nowrap">${phoneText(p.Phone)}</span>` },
          { head: 'Email', cell: (p) => p.Email || 'Not given' },
          { head: 'Appointments', align: 'num', cell: (p) => p.Appointment_Count },
          { cell: (p) => rowButtons(p.Patient_ID, p.Name) },
        ],
      }),
    };
  },
  onClick: (data, row, refresh) => {
    if (data.edit) act.patientPanel({ patient: row('Patient_ID', data.edit), done: refresh });
    if (data.delete) act.deletePatient(row('Patient_ID', data.delete), refresh);
  },
});

export const doctors = listView({
  title: 'Doctors',
  add: { label: 'Add doctor', run: (refresh) => act.doctorPanel({ done: refresh }) },
  filters: (s) => search(s, 'Name or specialization'),
  load: async (s) => {
    const rows = await api(`/doctors${queryString(s)}`);
    return {
      rows,
      summary: `${plural(rows.length, 'doctor')} in ${plural(new Set(rows.map((d) => d.Department_ID)).size, 'department')}`,
      body: table({
        caption: 'Doctors',
        rows,
        empty: blank(s, 'No doctors yet. Add a department first, then the doctors in it.'),
        columns: [
          { head: 'Name', cell: (d) => html`<b>${d.Name}</b>` },
          { head: 'Specialization', cell: (d) => d.Specialization },
          { head: 'Department', cell: (d) => d.Department_Name },
          { head: 'Phone', cell: (d) => html`<span class="nowrap">${phoneText(d.Phone)}</span>` },
          { head: 'Email', cell: (d) => d.Email },
          { cell: (d) => rowButtons(d.Doctor_ID, d.Name) },
        ],
      }),
    };
  },
  onClick: (data, row, refresh) => {
    if (data.edit) act.doctorPanel({ doctor: row('Doctor_ID', data.edit), done: refresh });
    if (data.delete) act.deleteDoctor(row('Doctor_ID', data.delete), refresh);
  },
});

export const departments = listView({
  title: 'Departments',
  add: { label: 'Add department', run: (refresh) => act.departmentPanel({ done: refresh }) },
  load: async () => {
    const rows = await api('/departments');
    return {
      rows,
      summary: plural(rows.length, 'department'),
      body: table({
        caption: 'Departments',
        rows,
        empty: 'No departments yet. Add one so doctors have somewhere to belong.',
        columns: [
          { head: 'Department', cell: (d) => html`<b>${d.Department_Name}</b>` },
          { head: 'Location', cell: (d) => d.Location },
          { head: 'Doctors', align: 'num', cell: (d) => d.Doctor_Count },
          { cell: (d) => rowButtons(d.Department_ID, d.Department_Name) },
        ],
      }),
    };
  },
  onClick: (data, row, refresh) => {
    if (data.edit) act.departmentPanel({ department: row('Department_ID', data.edit), done: refresh });
    if (data.delete) act.deleteDepartment(row('Department_ID', data.delete), refresh);
  },
});

export const payments = listView({
  title: 'Payments',
  add: { label: 'Record payment', run: (refresh) => act.paymentPanel({ done: refresh }) },
  filters: (s) => html`${search(s, 'Patient')}
    ${choose(s, 'status', 'Status', ['Paid', 'Pending', 'Refunded'])}
    ${choose(s, 'method', 'Method', ['Cash', 'UPI', 'Card', 'Insurance'])}`,
  load: async (s) => {
    const data = await api(`/payments${queryString(s)}`);
    return {
      rows: data.rows,
      paging: data,
      summary: `${money(data.paid)} received, ${money(data.pending)} pending`,
      body: table({
        caption: 'Payments',
        rows: data.rows,
        empty: blank(s, 'No payments yet. Record one here, or from an appointment.'),
        columns: [
          { head: 'Patient', cell: (p) => html`<a class="btn-name" href="#/patients/${p.Patient_ID}">${p.Patient_Name}</a>` },
          { head: 'Date', cell: (p) => shortDate(p.Payment_Date) },
          { head: 'Amount', align: 'num', cell: (p) => html`<b>${money(p.Amount)}</b>` },
          { head: 'Method', cell: (p) => p.Payment_Method },
          { head: 'Status', cell: (p) => statusTag(p.Status) },
          { head: 'Appointment', cell: (p) => `${shortDate(p.Appointment_Date)} with ${p.Doctor_Name}` },
          { cell: (p) => rowButtons(p.Payment_ID, `payment from ${p.Patient_Name}`) },
        ],
      }),
    };
  },
  onClick: (data, row, refresh) => {
    if (data.edit) act.paymentPanel({ payment: row('Payment_ID', data.edit), done: refresh });
    if (data.delete) act.deletePayment(row('Payment_ID', data.delete), refresh);
  },
});

export const prescriptions = listView({
  title: 'Prescriptions',
  add: { label: 'Write prescription', run: (refresh) => act.prescriptionPanel({ done: refresh }) },
  filters: (s) => search(s, 'Patient or medicine'),
  load: async (s) => {
    const data = await api(`/prescriptions${queryString(s)}`);
    return {
      rows: data.rows,
      paging: data,
      summary: plural(data.total, 'prescription'),
      body: table({
        caption: 'Prescriptions',
        rows: data.rows,
        empty: blank(s, 'No prescriptions yet. Write the first one.'),
        columns: [
          { head: 'Patient', cell: (rx) => html`<button class="btn-name" type="button" data-open="${rx.Prescription_ID}">${rx.Patient_Name}</button>` },
          { head: 'Date', cell: (rx) => shortDate(rx.Date) },
          { head: 'Medicines', cell: (rx) => html`<span class="clamp">${rx.Medicine_List}</span>` },
          { cell: (rx) => rowButtons(rx.Prescription_ID, `prescription for ${rx.Patient_Name}`) },
        ],
      }),
    };
  },
  onClick: (data, row, refresh) => {
    const rx = row('Prescription_ID', data.open || data.edit || data.delete);
    if (!rx) return;
    const patient = { Patient_ID: rx.Patient_ID, Name: rx.Patient_Name, Age: rx.Age, Gender: rx.Gender };
    if (data.open) act.prescriptionView(rx, patient);
    if (data.edit) act.prescriptionPanel({ prescription: rx, patient, done: refresh });
    if (data.delete) act.deletePrescription(rx, rx.Patient_Name, refresh);
  },
});
