const router = require('express').Router();
const { query, transaction } = require('../db');
const { HttpError } = require('../errors');
const { validate, reference, date, time, oneOf, isDate, idParam, paging, like } = require('../validate');
const { rules: patientRules } = require('./patients');

const STATUSES = ['Scheduled', 'Completed', 'Cancelled'];

const SELECT = `
  SELECT a.Appointment_ID, a.Date, a.Time, a.Status,
    p.Patient_ID, p.Name AS Patient_Name, p.Phone AS Patient_Phone,
    d.Doctor_ID, d.Name AS Doctor_Name, d.Specialization, dep.Department_Name, dep.Location,
    COALESCE((SELECT SUM(pay.Amount) FROM Payment pay
      WHERE pay.Appointment_ID = a.Appointment_ID AND pay.Status = 'Paid'), 0) AS Paid,
    COALESCE((SELECT SUM(pay.Amount) FROM Payment pay
      WHERE pay.Appointment_ID = a.Appointment_ID AND pay.Status = 'Pending'), 0) AS Pending`;
const FROM = `
  FROM Appointment a
  JOIN Patient p ON p.Patient_ID = a.Patient_ID
  JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
  JOIN Department dep ON dep.Department_ID = d.Department_ID`;

// The day sheet: every doctor, and every appointment on one date.
router.get('/day', async (req, res) => {
  if (!isDate(String(req.query.date))) throw new HttpError(400, 'Choose a date.');
  const [doctors, appointments] = await Promise.all([
    query(`
      SELECT d.Doctor_ID, d.Name, d.Specialization, d.Department_ID, dep.Department_Name, dep.Location
      FROM Doctor d JOIN Department dep ON dep.Department_ID = d.Department_ID
      ORDER BY dep.Department_Name, d.Name`),
    query(`${SELECT} ${FROM} WHERE a.Date = ? ORDER BY a.Time, a.Appointment_ID`, [req.query.date]),
  ]);
  res.json({ doctors, appointments });
});

router.get('/', async (req, res) => {
  const { page, pageSize, offset } = paging(req);
  const where = ['(p.Name LIKE ? OR d.Name LIKE ?)'];
  const values = [like(req.query.search), like(req.query.search)];
  if (STATUSES.includes(req.query.status)) { where.push('a.Status = ?'); values.push(req.query.status); }
  if (isDate(String(req.query.from))) { where.push('a.Date >= ?'); values.push(req.query.from); }
  if (isDate(String(req.query.to))) { where.push('a.Date <= ?'); values.push(req.query.to); }

  const filter = `WHERE ${where.join(' AND ')}`;
  const [{ total }] = await query(`SELECT COUNT(*) AS total ${FROM} ${filter}`, values);
  const rows = await query(
    `${SELECT} ${FROM} ${filter} ORDER BY a.Date DESC, a.Time DESC, a.Appointment_ID DESC LIMIT ? OFFSET ?`,
    [...values, pageSize, offset],
  );
  res.json({ rows, total, page, pageSize });
});

router.get('/:id', async (req, res) => {
  const id = idParam(req);
  const [appointment] = await query(`${SELECT} ${FROM} WHERE a.Appointment_ID = ?`, [id]);
  if (!appointment) throw new HttpError(404, 'That appointment no longer exists.');
  const payments = await query('SELECT * FROM Payment WHERE Appointment_ID = ? ORDER BY Payment_Date, Payment_ID', [id]);
  res.json({ ...appointment, payments });
});

// Stops double booking. Locking the doctor's row first makes two people booking
// the same slot at the same moment take turns, so only one of them gets it.
async function claimSlot(run, { Doctor_ID, Patient_ID, Date, Time }, ignoreId = 0) {
  const [doctor] = await run('SELECT Name FROM Doctor WHERE Doctor_ID = ? FOR UPDATE', [Doctor_ID]);
  if (!doctor) throw new HttpError(409, 'Check the highlighted fields.', { Doctor_ID: 'This doctor no longer exists.' });

  const [taken] = await run(`
    SELECT 1 FROM Appointment
    WHERE Doctor_ID = ? AND Date = ? AND Time = ? AND Status <> 'Cancelled' AND Appointment_ID <> ?`,
  [Doctor_ID, Date, Time, ignoreId]);
  if (taken) throw new HttpError(409, 'Check the highlighted fields.', { Time: `${doctor.Name} is already booked at this time.` });

  if (!Patient_ID) return;
  const [patient] = await run('SELECT Name FROM Patient WHERE Patient_ID = ? FOR UPDATE', [Patient_ID]);
  if (!patient) throw new HttpError(409, 'Check the highlighted fields.', { Patient_ID: 'This patient no longer exists.' });
  const [clash] = await run(`
    SELECT d.Name FROM Appointment a JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
    WHERE a.Patient_ID = ? AND a.Date = ? AND a.Time = ? AND a.Status <> 'Cancelled' AND a.Appointment_ID <> ?`,
  [Patient_ID, Date, Time, ignoreId]);
  if (clash) throw new HttpError(409, 'Check the highlighted fields.', { Time: `${patient.Name} is with ${clash.Name} at this time.` });
}

const slotRules = { Doctor_ID: reference('doctor'), Date: date(), Time: time() };

// Books for an existing patient (Patient_ID), or registers a new one (New_Patient) in the same step.
router.post('/', async (req, res) => {
  const newPatient = req.body && req.body.New_Patient;
  const data = validate(
    newPatient ? { ...req.body, ...newPatient } : req.body,
    newPatient ? { ...patientRules, ...slotRules } : { Patient_ID: reference('patient'), ...slotRules },
  );
  const slot = { Doctor_ID: data.Doctor_ID, Date: data.Date, Time: data.Time };

  const id = await transaction(async (run) => {
    await claimSlot(run, { ...slot, Patient_ID: data.Patient_ID });
    let patientId = data.Patient_ID;
    if (newPatient) {
      const { Name, Age, Gender, Phone, Email } = data;
      patientId = (await run('INSERT INTO Patient SET ?', [{ Name, Age, Gender, Phone, Email }])).insertId;
    }
    return (await run('INSERT INTO Appointment SET ?', [{ ...slot, Patient_ID: patientId, Status: 'Scheduled' }])).insertId;
  });
  const [appointment] = await query(`${SELECT} ${FROM} WHERE a.Appointment_ID = ?`, [id]);
  res.status(201).json(appointment);
});

// Reschedule: another doctor, date or time.
router.put('/:id', async (req, res) => {
  const id = idParam(req);
  const slot = validate(req.body, slotRules);
  await transaction(async (run) => {
    const [current] = await run('SELECT Patient_ID, Status FROM Appointment WHERE Appointment_ID = ?', [id]);
    if (!current) throw new HttpError(404, 'That appointment no longer exists.');
    if (current.Status !== 'Cancelled') await claimSlot(run, { ...slot, Patient_ID: current.Patient_ID }, id);
    await run('UPDATE Appointment SET ? WHERE Appointment_ID = ?', [slot, id]);
  });
  const [appointment] = await query(`${SELECT} ${FROM} WHERE a.Appointment_ID = ?`, [id]);
  res.json(appointment);
});

router.patch('/:id/status', async (req, res) => {
  const id = idParam(req);
  const { Status } = validate(req.body, { Status: oneOf('status', STATUSES) });
  await transaction(async (run) => {
    const [current] = await run('SELECT * FROM Appointment WHERE Appointment_ID = ?', [id]);
    if (!current) throw new HttpError(404, 'That appointment no longer exists.');
    if (current.Status === 'Cancelled' && Status !== 'Cancelled') {
      await claimSlot(run, current, id).catch((error) => {
        throw error.fields ? new HttpError(409, `${Object.values(error.fields)[0]} Reschedule it first.`) : error;
      });
    }
    await run('UPDATE Appointment SET Status = ? WHERE Appointment_ID = ?', [Status, id]);
  });
  res.json({ Appointment_ID: id, Status });
});

router.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM Appointment WHERE Appointment_ID = ?', [idParam(req)]).catch((error) => {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'Payments are recorded against this appointment. Cancel it instead, or delete the payments first.');
    }
    throw error;
  });
  if (!result.affectedRows) throw new HttpError(404, 'That appointment no longer exists.');
  res.status(204).end();
});

module.exports = router;
