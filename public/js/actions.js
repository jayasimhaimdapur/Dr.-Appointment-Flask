// Everything that opens a panel and changes a record. Pages call these and pass "done" to refresh.
import {
  html, fill, api, queryString, today, clock, dayAndDate, shortDate, money, phoneText, plural,
} from './lib.js';
import {
  openPanel, confirmDelete, formPanel, field, pickerField, wirePicker, onSubmit, statusTag, toast,
} from './ui.js';
import { slots, slotOf } from './config.js';
import { icon, doctorIcon } from './icons.js';

const GENDERS = ['Female', 'Male', 'Other'];
const METHODS = ['Cash', 'UPI', 'Card', 'Insurance'];
const PAYMENT_STATUSES = ['Paid', 'Pending', 'Refunded'];

const patientFields = (p = {}) => html`
  ${field({ name: 'Name', label: 'Full name', value: p.Name, attrs: { autocomplete: 'off', maxlength: 100 } })}
  <div class="pair">
    ${field({ name: 'Age', label: 'Age', type: 'number', value: p.Age ?? '', attrs: { min: 0, max: 130, inputmode: 'numeric' } })}
    ${field({ name: 'Gender', label: 'Gender', type: 'select', options: GENDERS, value: p.Gender })}
  </div>
  ${field({ name: 'Phone', label: 'Phone', type: 'tel', value: p.Phone, attrs: { autocomplete: 'off' } })}
  ${field({ name: 'Email', label: 'Email', type: 'email', value: p.Email, optional: true, attrs: { autocomplete: 'off' } })}`;

const patientPicker = {
  describe: (p) => ({ id: p.Patient_ID, title: p.Name, detail: `${p.Age}, ${p.Gender}, ${phoneText(p.Phone)}` }),
  emptyText: 'No patient found.',
};

/* ---------- Booking and rescheduling ---------- */

export async function bookPanel({ doctorId = '', date = today(), time = '', patient = null, appointment = null, done }) {
  const doctors = await api('/doctors');
  if (!doctors.length) { toast('Add a doctor before booking an appointment.'); return; }

  const departments = [...new Set(doctors.map((d) => d.Department_Name))].map((name) => ({
    label: name,
    options: doctors.filter((d) => d.Department_Name === name).map((d) => ({ value: d.Doctor_ID, label: `${d.Name}, ${d.Specialization}` })),
  }));
  const fixed = appointment ? { Patient_ID: appointment.Patient_ID, Name: appointment.Patient_Name } : patient;

  const panel = openPanel({
    title: appointment ? 'Reschedule appointment' : 'Book appointment',
    body: html`<form class="form">
      <div data-patient></div>
      ${field({ name: 'Doctor_ID', label: 'Doctor', type: 'select', options: departments, value: doctorId })}
      ${field({ name: 'Date', label: 'Date', type: 'date', value: date, attrs: appointment ? {} : { min: today() } })}
      <fieldset class="field slots" data-field="Time" aria-describedby="slot-error">
        <legend>Time</legend>
        <div data-slots></div>
        <p class="field-error" id="slot-error"></p>
      </fieldset>
      <p class="form-error" role="alert" hidden></p>
      <div class="actions"><button class="btn btn-main" type="submit">${appointment ? 'Save new time' : 'Book appointment'}</button></div>
    </form>`,
  });
  const form = panel.body.querySelector('form');
  const patientBox = form.querySelector('[data-patient]');
  const slotBox = form.querySelector('[data-slots]');
  let isNew = false;
  let chosen = time.slice(0, 5);

  const drawPatient = () => {
    if (fixed) {
      fill(patientBox, html`<p class="fixed-patient"><span>Patient</span><b>${fixed.Name}</b><input type="hidden" name="Patient_ID" value="${fixed.Patient_ID}"></p>`);
      return;
    }
    fill(patientBox, isNew
      ? html`<fieldset class="new-patient"><legend>New patient</legend>${patientFields()}
          <button class="btn btn-link" type="button" data-switch>Choose an existing patient</button></fieldset>`
      : html`${pickerField({ name: 'Patient_ID', label: 'Patient', placeholder: 'Search by name or phone' })}
          <button class="btn btn-link" type="button" data-switch>Register a new patient</button>`);
    if (!isNew) {
      wirePicker(patientBox.querySelector('.picker'), {
        ...patientPicker,
        search: async (text) => (await api(`/patients${queryString({ search: text })}`)).rows,
      });
    }
    patientBox.querySelector('[data-switch]').addEventListener('click', () => {
      isNew = !isNew;
      drawPatient();
      patientBox.querySelector('input').focus();
    });
  };

  let request = 0;
  const drawSlots = async () => {
    const doctor = form.elements.Doctor_ID.value;
    const day = form.elements.Date.value;
    if (!doctor || !day) {
      fill(slotBox, html`<p class="hint">Choose a doctor and a date to see free times.</p>`);
      return;
    }
    const ticket = (request += 1);
    try {
      const { appointments } = await api(`/appointments/day${queryString({ date: day })}`);
      if (ticket !== request) return;
      const taken = new Set(appointments
        .filter((a) => String(a.Doctor_ID) === doctor && a.Status !== 'Cancelled' && a.Appointment_ID !== appointment?.Appointment_ID)
        .flatMap((a) => [a.Time.slice(0, 5), slotOf(a.Time)]));
      const times = [...new Set([...slots(), ...(chosen ? [chosen] : [])])].sort();
      if (taken.has(chosen)) chosen = '';
      fill(slotBox, html`<div class="slot-grid">${times.map((t) => html`<label class="slot">
        <input type="radio" name="Time" value="${t}"${taken.has(t) ? html` disabled` : ''}${t === chosen ? html` checked` : ''}>
        <span>${clock(t)}${taken.has(t) ? html`<span class="visually-hidden"> (booked)</span>` : ''}</span></label>`)}</div>`);
    } catch (error) {
      if (ticket === request) fill(slotBox, html`<p class="field-error">${error.message}</p>`);
    }
  };

  drawPatient();
  drawSlots();
  form.elements.Doctor_ID.addEventListener('change', drawSlots);
  form.elements.Date.addEventListener('change', drawSlots);
  slotBox.addEventListener('change', (event) => { chosen = event.target.value; });
  (fixed ? form.elements.Doctor_ID : patientBox.querySelector('input')).focus();

  onSubmit(form, async (values) => {
    let saved;
    try {
      if (appointment) {
        saved = await api(`/appointments/${appointment.Appointment_ID}`, { method: 'PUT', body: values });
      } else {
        const { Name, Age, Gender, Phone, Email, ...slot } = values;
        saved = await api('/appointments', {
          method: 'POST',
          body: isNew ? { ...slot, New_Patient: { Name, Age, Gender, Phone, Email } } : slot,
        });
      }
    } catch (error) {
      if (error.fields?.Time) drawSlots(); // someone may have just taken the slot
      throw error;
    }
    panel.close();
    done(saved);
    slipPanel(saved, appointment ? 'Appointment moved' : 'Appointment booked');
  });
}

/* ---------- Appointment slip ---------- */

const appointmentSlip = (a) => {
  const [weekday, date] = dayAndDate(a.Date).split(', ');
  const [day, ...month] = date.split(' ');
  return html`<article class="slip">
    <header>${doctorIcon(a)}<div><b>${a.Doctor_Name}</b><span>${a.Specialization}</span></div></header>
    <div class="slip-when">
      <p class="slip-date"><span>${weekday}</span><b>${day}</b><span>${month.join(' ')}</span></p>
      <p class="slip-time"><b>${clock(a.Time)}</b><span>${a.Department_Name}, ${a.Location}</span></p>
    </div>
    <dl class="facts">
      <div><dt>Patient</dt><dd>${a.Patient_Name}</dd></div>
      <div><dt>Appointment number</dt><dd>${a.Appointment_ID}</dd></div>
    </dl>
  </article>`;
};

function slipPanel(appointment, title) {
  const panel = openPanel({
    title,
    keep: true,
    body: html`${appointmentSlip(appointment)}
      <div class="actions"><button class="btn btn-main" type="button" data-close>Done</button>
      <button class="btn" type="button" data-print>Print slip</button></div>`,
  });
  panel.body.querySelector('[data-print]').addEventListener('click', () => printSheet(appointmentSlip(appointment)));
  panel.body.querySelector('[data-close]').focus();
}

function printSheet(markup) {
  const page = document.getElementById('print-root');
  fill(page, markup);
  window.addEventListener('afterprint', () => page.replaceChildren(), { once: true });
  window.print();
}

/* ---------- One appointment ---------- */

export async function appointmentPanel(id, done) {
  const panel = openPanel({ title: 'Appointment', body: html`<p class="loading">Loading…</p>` });
  let appointment;

  const draw = async () => {
    appointment = await api(`/appointments/${id}`);
    const a = appointment;
    const others = { Scheduled: [['Completed', 'Mark completed'], ['Cancelled', 'Cancel appointment']], Completed: [['Scheduled', 'Mark as not completed']], Cancelled: [['Scheduled', 'Restore booking']] }[a.Status];
    panel.dialog.querySelector('#panel-title').textContent = a.Patient_Name;
    fill(panel.body, html`
      <p class="when">${dayAndDate(a.Date)}, ${clock(a.Time)} ${statusTag(a.Status)}</p>
      <dl class="facts">
        <div><dt>Doctor</dt><dd>${a.Doctor_Name}<br>${a.Specialization}</dd></div>
        <div><dt>Department</dt><dd>${a.Department_Name}<br>${a.Location}</dd></div>
        <div><dt>Patient phone</dt><dd><a href="tel:${a.Patient_Phone}">${phoneText(a.Patient_Phone)}</a></dd></div>
        <div><dt>Appointment number</dt><dd>${a.Appointment_ID}</dd></div>
      </dl>
      <div class="actions">
        ${others.map(([status, label], i) => html`<button class="btn ${i === 0 && a.Status === 'Scheduled' ? 'btn-main' : ''}" type="button" data-status="${status}">${label}</button>`)}
        ${a.Status !== 'Completed' ? html`<button class="btn" type="button" data-move>Reschedule</button>` : ''}
      </div>
      <section class="block">
        <div class="block-head"><h3>Payments</h3><button class="btn" type="button" data-pay>Record payment</button></div>
        ${a.payments.length
    ? html`<ul class="pay-list">${a.payments.map((p) => html`<li><b>${money(p.Amount)}</b><span>${p.Payment_Method}, ${shortDate(p.Payment_Date)}</span>${statusTag(p.Status)}<button class="btn btn-link" type="button" data-edit-pay="${p.Payment_ID}">Edit<span class="visually-hidden"> payment of ${money(p.Amount)}</span></button></li>`)}</ul>`
    : html`<p class="empty">Nothing paid yet.</p>`}
      </section>
      <div class="panel-foot">
        <a class="btn btn-link" href="#/patients/${a.Patient_ID}" data-close>Open patient record</a>
        <button class="btn btn-link" type="button" data-slip>Print slip</button>
        <button class="btn btn-link danger" type="button" data-delete>Delete appointment</button>
      </div>
      <p class="form-error" role="alert" hidden></p>`);
  };
  const changed = async () => { await draw(); done(); };
  const report = (error) => {
    const box = panel.body.querySelector('.form-error');
    if (box) { box.textContent = error.message; box.hidden = false; } else fill(panel.body, html`<p class="form-error" role="alert">${error.message}</p>`);
  };

  panel.body.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    try {
      if (button.dataset.status) {
        button.disabled = true;
        await api(`/appointments/${id}/status`, { method: 'PATCH', body: { Status: button.dataset.status } });
        await changed();
        panel.body.querySelector('[data-status]').focus();
      } else if ('move' in button.dataset) {
        panel.close();
        await bookPanel({ appointment, doctorId: appointment.Doctor_ID, date: appointment.Date, time: appointment.Time, done });
      } else if ('pay' in button.dataset) {
        paymentPanel({ appointment, done: changed });
      } else if (button.dataset.editPay) {
        paymentPanel({ appointment, payment: appointment.payments.find((p) => p.Payment_ID === Number(button.dataset.editPay)), done: changed });
      } else if ('slip' in button.dataset) {
        printSheet(appointmentSlip(appointment));
      } else if ('delete' in button.dataset) {
        const deleted = await confirmDelete({
          title: 'Delete this appointment?',
          detail: `${appointment.Patient_Name}, ${dayAndDate(appointment.Date)}, ${clock(appointment.Time)}. It is removed from the database for good.${appointment.Status === 'Scheduled' ? ' To free the slot and keep the history, cancel it instead.' : ''}`,
          action: 'Delete appointment',
          run: () => api(`/appointments/${id}`, { method: 'DELETE' }),
        });
        if (deleted) { panel.close(); toast('Appointment deleted.'); done(); }
      }
    } catch (error) {
      button.disabled = false;
      report(error);
    }
  });
  try { await draw(); } catch (error) { report(error); }
}

/* ---------- Payments ---------- */

export function paymentPanel({ appointment = null, payment = null, done }) {
  const p = payment || { Payment_Date: today(), Status: 'Paid' };
  const about = appointment || payment;
  return formPanel({
    title: payment ? 'Edit payment' : 'Record payment',
    submit: payment ? 'Save payment' : 'Record payment',
    fields: html`
      ${about
    ? html`<p class="fixed-patient"><span>For</span><b>${about.Patient_Name}</b> with ${about.Doctor_Name}, ${shortDate(about.Appointment_Date || about.Date)}</p>`
    : pickerField({ name: 'Appointment_ID', label: 'Appointment', placeholder: 'Search by patient or doctor' })}
      ${field({ name: 'Amount', label: 'Amount in rupees', value: p.Amount, attrs: { inputmode: 'decimal', autocomplete: 'off' } })}
      <div class="pair">
        ${field({ name: 'Payment_Method', label: 'Method', type: 'select', options: METHODS, value: p.Payment_Method })}
        ${field({ name: 'Status', label: 'Status', type: 'select', options: PAYMENT_STATUSES, value: p.Status })}
      </div>
      ${field({ name: 'Payment_Date', label: 'Payment date', type: 'date', value: p.Payment_Date })}`,
    ready: (form) => {
      if (about) return;
      wirePicker(form.querySelector('.picker'), {
        search: async (text) => (await api(`/appointments${queryString({ search: text })}`)).rows,
        describe: (a) => ({ id: a.Appointment_ID, title: `${a.Patient_Name}, ${shortDate(a.Date)}`, detail: `${clock(a.Time)} with ${a.Doctor_Name}, ${a.Status.toLowerCase()}` }),
        emptyText: 'No appointment found.',
      });
    },
    save: async (values) => {
      if (payment) await api(`/payments/${payment.Payment_ID}`, { method: 'PUT', body: values });
      else await api('/payments', { method: 'POST', body: appointment ? { ...values, Appointment_ID: appointment.Appointment_ID } : values });
      toast(payment ? 'Payment saved.' : 'Payment recorded.');
      await done();
    },
  });
}

export async function deletePayment(payment, done) {
  const deleted = await confirmDelete({
    title: 'Delete this payment?',
    detail: `${money(payment.Amount)} from ${payment.Patient_Name}, ${shortDate(payment.Payment_Date)}. If the money was returned, edit it and set the status to Refunded instead.`,
    action: 'Delete payment',
    run: () => api(`/payments/${payment.Payment_ID}`, { method: 'DELETE' }),
  });
  if (deleted) { toast('Payment deleted.'); done(); }
}

/* ---------- Patients, doctors, departments ---------- */

export function patientPanel({ patient = null, done }) {
  return formPanel({
    title: patient ? 'Edit patient' : 'Add patient',
    submit: patient ? 'Save patient' : 'Add patient',
    fields: patientFields(patient || {}),
    save: async (values) => {
      const saved = await api(patient ? `/patients/${patient.Patient_ID}` : '/patients', { method: patient ? 'PUT' : 'POST', body: values });
      toast(patient ? 'Patient saved.' : `${saved.Name} added.`);
      await done(saved);
    },
  });
}

export async function deletePatient(patient, done) {
  const deleted = await confirmDelete({
    title: `Delete ${patient.Name}?`,
    detail: 'The patient is removed from the database for good.',
    action: 'Delete patient',
    run: () => api(`/patients/${patient.Patient_ID}`, { method: 'DELETE' }),
  });
  if (deleted) { toast(`${patient.Name} deleted.`); done(); }
}

export async function doctorPanel({ doctor = null, done }) {
  const departments = await api('/departments');
  if (!departments.length) { toast('Add a department before adding a doctor.'); return; }
  const d = doctor || {};
  formPanel({
    title: doctor ? 'Edit doctor' : 'Add doctor',
    submit: doctor ? 'Save doctor' : 'Add doctor',
    fields: html`
      ${field({ name: 'Name', label: 'Full name', value: d.Name, attrs: { autocomplete: 'off', maxlength: 100 } })}
      ${field({ name: 'Specialization', label: 'Specialization', value: d.Specialization, attrs: { maxlength: 100 } })}
      ${field({ name: 'Department_ID', label: 'Department', type: 'select', value: d.Department_ID, options: departments.map((x) => ({ value: x.Department_ID, label: x.Department_Name })) })}
      ${field({ name: 'Phone', label: 'Phone', type: 'tel', value: d.Phone, attrs: { autocomplete: 'off' } })}
      ${field({ name: 'Email', label: 'Email', type: 'email', value: d.Email, attrs: { autocomplete: 'off' } })}`,
    save: async (values) => {
      const saved = await api(doctor ? `/doctors/${doctor.Doctor_ID}` : '/doctors', { method: doctor ? 'PUT' : 'POST', body: values });
      toast(doctor ? 'Doctor saved.' : `${saved.Name} added.`);
      await done();
    },
  });
}

export async function deleteDoctor(doctor, done) {
  const deleted = await confirmDelete({
    title: `Delete ${doctor.Name}?`,
    detail: 'The doctor is removed from the database for good.',
    action: 'Delete doctor',
    run: () => api(`/doctors/${doctor.Doctor_ID}`, { method: 'DELETE' }),
  });
  if (deleted) { toast(`${doctor.Name} deleted.`); done(); }
}

export function departmentPanel({ department = null, done }) {
  const d = department || {};
  formPanel({
    title: department ? 'Edit department' : 'Add department',
    submit: department ? 'Save department' : 'Add department',
    fields: html`
      ${field({ name: 'Department_Name', label: 'Department name', value: d.Department_Name, attrs: { maxlength: 80 } })}
      ${field({ name: 'Location', label: 'Location', value: d.Location, hint: 'Floor and room, as patients would look for it.', attrs: { maxlength: 120 } })}`,
    save: async (values) => {
      const saved = await api(department ? `/departments/${department.Department_ID}` : '/departments', { method: department ? 'PUT' : 'POST', body: values });
      toast(department ? 'Department saved.' : `${saved.Department_Name} added.`);
      await done();
    },
  });
}

export async function deleteDepartment(department, done) {
  const deleted = await confirmDelete({
    title: `Delete ${department.Department_Name}?`,
    detail: 'The department is removed from the database for good.',
    action: 'Delete department',
    run: () => api(`/departments/${department.Department_ID}`, { method: 'DELETE' }),
  });
  if (deleted) { toast(`${department.Department_Name} deleted.`); done(); }
}

/* ---------- Prescriptions ---------- */

const medicines = (rx) => rx.Medicine_List.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
export const medicineCount = (rx) => plural(medicines(rx).length, 'medicine');

export const prescriptionSheet = (rx, patient) => html`
  <article class="rx">
    <header>
      ${icon('prescription')}
      <div><b>${patient.Name}</b><span>${patient.Age} years, ${patient.Gender}</span></div>
      <div><span>${shortDate(rx.Date)}</span><span>No. ${rx.Prescription_ID}</span></div>
    </header>
    <ol>${medicines(rx).map((line) => html`<li>${line}</li>`)}</ol>
    ${rx.Notes ? html`<p class="rx-notes">${rx.Notes}</p>` : ''}
  </article>`;

export function printPrescription(rx, patient) {
  printSheet(prescriptionSheet(rx, patient));
}

export function prescriptionView(rx, patient) {
  const panel = openPanel({
    title: 'Prescription',
    body: html`${prescriptionSheet(rx, patient)}
      <div class="actions"><button class="btn btn-main" type="button" data-print>Print</button>
      <a class="btn" href="#/patients/${rx.Patient_ID}" data-close>Open patient record</a></div>`,
  });
  panel.body.querySelector('[data-print]').addEventListener('click', () => printPrescription(rx, patient));
}

export function prescriptionPanel({ prescription = null, patient = null, done }) {
  const rx = prescription || { Date: today() };
  return formPanel({
    title: prescription ? 'Edit prescription' : 'Write prescription',
    submit: 'Save prescription',
    fields: html`
      ${patient
    ? html`<p class="fixed-patient"><span>Patient</span><b>${patient.Name}</b><input type="hidden" name="Patient_ID" value="${patient.Patient_ID}"></p>`
    : pickerField({ name: 'Patient_ID', label: 'Patient', placeholder: 'Search patients without a prescription' })}
      ${field({ name: 'Date', label: 'Date', type: 'date', value: rx.Date })}
      ${field({ name: 'Medicine_List', label: 'Medicines', type: 'textarea', value: rx.Medicine_List, hint: 'One on each line, with the dose and when to take it.', attrs: { rows: 6, maxlength: 5000 } })}
      ${field({ name: 'Notes', label: 'Notes', type: 'textarea', value: rx.Notes, optional: true, attrs: { rows: 3, maxlength: 2000 } })}`,
    ready: (form) => {
      if (patient) return;
      wirePicker(form.querySelector('.picker'), {
        ...patientPicker,
        search: async (text) => (await api(`/patients${queryString({ search: text, without_prescription: 1 })}`)).rows,
        emptyText: 'No match. The patient may already have a prescription.',
      });
    },
    save: async (values) => {
      await api(prescription ? `/prescriptions/${prescription.Prescription_ID}` : '/prescriptions', { method: prescription ? 'PUT' : 'POST', body: values });
      toast('Prescription saved.');
      await done();
    },
  });
}

export async function deletePrescription(rx, name, done) {
  const deleted = await confirmDelete({
    title: 'Delete this prescription?',
    detail: `${name}, ${shortDate(rx.Date)}. It is removed from the database for good.`,
    action: 'Delete prescription',
    run: () => api(`/prescriptions/${rx.Prescription_ID}`, { method: 'DELETE' }),
  });
  if (deleted) { toast('Prescription deleted.'); done(); }
}
