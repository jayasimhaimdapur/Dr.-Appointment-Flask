const router = require('express').Router();
const { query } = require('../db');
const { HttpError } = require('../errors');
const { validate, text, phone, email, integer, oneOf, idParam, paging, like } = require('../validate');

const rules = {
  Name: text('patient’s name', { max: 100 }),
  Age: integer('age', 0, 130),
  Gender: oneOf('gender', ['Male', 'Female', 'Other']),
  Phone: phone(),
  Email: email({ optional: true }),
};

router.get('/', async (req, res) => {
  const { page, pageSize, offset } = paging(req);
  const search = String(req.query.search || '').trim();
  const digits = search.replace(/[\s()-]/g, '');
  let where = '(p.Name LIKE ? OR p.Email LIKE ? OR p.Phone LIKE ?)';
  const values = [like(search), like(search), like(digits)];
  if (req.query.without_prescription) where += ' AND rx.Prescription_ID IS NULL';

  const from = `FROM Patient p LEFT JOIN Prescription rx ON rx.Patient_ID = p.Patient_ID WHERE ${where}`;
  const [{ total }] = await query(`SELECT COUNT(*) AS total ${from}`, values);
  const rows = await query(`
    SELECT p.*, rx.Prescription_ID,
      (SELECT COUNT(*) FROM Appointment a WHERE a.Patient_ID = p.Patient_ID) AS Appointment_Count
    ${from}
    ORDER BY p.Name, p.Patient_ID
    LIMIT ? OFFSET ?`, [...values, pageSize, offset]);
  res.json({ rows, total, page, pageSize });
});

// Everything the diagram links to one patient: appointments, payments, prescription.
router.get('/:id', async (req, res) => {
  const id = idParam(req);
  const [patient] = await query('SELECT * FROM Patient WHERE Patient_ID = ?', [id]);
  if (!patient) throw new HttpError(404, 'That patient no longer exists.');
  const [appointments, payments, [prescription]] = await Promise.all([
    query(`
      SELECT a.*, d.Name AS Doctor_Name, d.Specialization, dep.Department_Name
      FROM Appointment a
      JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
      JOIN Department dep ON dep.Department_ID = d.Department_ID
      WHERE a.Patient_ID = ?
      ORDER BY a.Date DESC, a.Time DESC`, [id]),
    query(`
      SELECT pay.*, a.Date AS Appointment_Date, d.Name AS Doctor_Name
      FROM Payment pay
      JOIN Appointment a ON a.Appointment_ID = pay.Appointment_ID
      JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
      WHERE a.Patient_ID = ?
      ORDER BY pay.Payment_Date DESC, pay.Payment_ID DESC`, [id]),
    query('SELECT * FROM Prescription WHERE Patient_ID = ?', [id]),
  ]);
  res.json({ ...patient, appointments, payments, prescription: prescription || null });
});

router.post('/', async (req, res) => {
  const data = validate(req.body, rules);
  const result = await query('INSERT INTO Patient SET ?', [data]);
  res.status(201).json({ Patient_ID: result.insertId, ...data });
});

router.put('/:id', async (req, res) => {
  const id = idParam(req);
  const data = validate(req.body, rules);
  const result = await query('UPDATE Patient SET ? WHERE Patient_ID = ?', [data, id]);
  if (!result.affectedRows) throw new HttpError(404, 'That patient no longer exists.');
  res.json({ Patient_ID: id, ...data });
});

router.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM Patient WHERE Patient_ID = ?', [idParam(req)]).catch((error) => {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'This patient has appointments or a prescription on record. Delete those first.');
    }
    throw error;
  });
  if (!result.affectedRows) throw new HttpError(404, 'That patient no longer exists.');
  res.status(204).end();
});

module.exports = router;
module.exports.rules = rules;
