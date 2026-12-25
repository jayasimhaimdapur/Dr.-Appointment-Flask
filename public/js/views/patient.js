// One patient's record: details, prescription, appointments and payments.
import { html, fill, api, dayAndDate, shortDate, clock, money, phoneText } from '../lib.js';
import { table, statusTag } from '../ui.js';
import * as act from '../actions.js';

export default async function patientView(main, { id, go }) {
  let patient;

  const refresh = async () => {
    patient = await api(`/patients/${id}`);
    const p = patient;
    const rx = p.prescription;
    fill(main, html`
      <div class="page-head">
        <div><p class="back"><a href="#/patients">All patients</a></p><h1>${p.Name}</h1><p class="sub">${p.Age} years, ${p.Gender}. Patient number ${p.Patient_ID}.</p></div>
        <div class="tools">
          <button class="btn btn-main" type="button" data-do="book">Book for this patient</button>
          <button class="btn" type="button" data-do="edit">Edit details</button>
        </div>
      </div>
      <dl class="facts facts-row">
        <div><dt>Phone</dt><dd><a href="tel:${p.Phone}">${phoneText(p.Phone)}</a></dd></div>
        <div><dt>Email</dt><dd>${p.Email ? html`<a href="mailto:${p.Email}">${p.Email}</a>` : 'Not given'}</dd></div>
      </dl>
      <div class="record">
        <div>
          <section class="block">
            <h2>Appointments</h2>
            ${table({
    caption: `Appointments for ${p.Name}`,
    rows: p.appointments,
    empty: 'No appointments yet.',
    columns: [
      { head: 'Date', cell: (a) => html`<button class="btn-name" type="button" data-do="open" data-id="${a.Appointment_ID}">${dayAndDate(a.Date)}</button>` },
      { head: 'Time', cell: (a) => clock(a.Time) },
      { head: 'Doctor', cell: (a) => `${a.Doctor_Name}, ${a.Department_Name}` },
      { head: 'Status', cell: (a) => statusTag(a.Status) },
    ],
  })}
          </section>
          <section class="block">
            <h2>Payments</h2>
            ${table({
    caption: `Payments by ${p.Name}`,
    rows: p.payments,
    empty: 'No payments yet. Open an appointment to record one.',
    columns: [
      { head: 'Date', cell: (x) => shortDate(x.Payment_Date) },
      { head: 'Amount', align: 'num', cell: (x) => html`<b>${money(x.Amount)}</b>` },
      { head: 'Method', cell: (x) => x.Payment_Method },
      { head: 'Doctor', cell: (x) => x.Doctor_Name },
      { head: 'Status', cell: (x) => statusTag(x.Status) },
    ],
  })}
          </section>
        </div>
        <section class="block">
          <h2>Prescription</h2>
          ${rx ? html`${act.prescriptionSheet(rx, p)}
            <div class="actions">
              <button class="btn" type="button" data-do="print">Print</button>
              <button class="btn" type="button" data-do="edit-rx">Edit</button>
              <button class="btn btn-link danger" type="button" data-do="delete-rx">Delete</button>
            </div>`
    : html`<p class="empty">No prescription on file.</p>
            <div class="actions"><button class="btn" type="button" data-do="write-rx">Write prescription</button></div>`}
        </section>
      </div>
      <p class="record-foot"><button class="btn btn-link danger" type="button" data-do="delete">Delete patient</button></p>`);
  };

  main.addEventListener('click', (event) => {
    const button = event.target.closest('[data-do]');
    if (!button) return;
    const run = {
      book: () => act.bookPanel({ patient, done: refresh }),
      edit: () => act.patientPanel({ patient, done: refresh }),
      open: () => act.appointmentPanel(Number(button.dataset.id), refresh),
      print: () => act.printPrescription(patient.prescription, patient),
      'write-rx': () => act.prescriptionPanel({ patient, done: refresh }),
      'edit-rx': () => act.prescriptionPanel({ patient, prescription: patient.prescription, done: refresh }),
      'delete-rx': () => act.deletePrescription(patient.prescription, patient.Name, refresh),
      delete: () => act.deletePatient(patient, () => go('/patients')),
    }[button.dataset.do];
    run();
  });

  await refresh();
  return { title: patient.Name, refresh };
}
