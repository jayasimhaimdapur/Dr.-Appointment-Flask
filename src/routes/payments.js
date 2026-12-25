const router = require('express').Router();
const { query } = require('../db');
const { HttpError } = require('../errors');
const { validate, reference, amount, date, oneOf, idParam, paging, like } = require('../validate');

const STATUSES = ['Paid', 'Pending', 'Refunded'];
const METHODS = ['Cash', 'UPI', 'Card', 'Insurance'];
const rules = {
  Amount: amount(),
  Payment_Method: oneOf('payment method', METHODS),
  Status: oneOf('status', STATUSES),
  Payment_Date: date(),
};

const FROM = `
  FROM Payment pay
  JOIN Appointment a ON a.Appointment_ID = pay.Appointment_ID
  JOIN Patient p ON p.Patient_ID = a.Patient_ID
  JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID`;

router.get('/', async (req, res) => {
  const { page, pageSize, offset } = paging(req);
  const where = ['p.Name LIKE ?'];
  const values = [like(req.query.search)];
  if (STATUSES.includes(req.query.status)) { where.push('pay.Status = ?'); values.push(req.query.status); }
  if (METHODS.includes(req.query.method)) { where.push('pay.Payment_Method = ?'); values.push(req.query.method); }

  const filter = `WHERE ${where.join(' AND ')}`;
  const [totals] = await query(`
    SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN pay.Status = 'Paid' THEN pay.Amount END), 0) AS paid,
      COALESCE(SUM(CASE WHEN pay.Status = 'Pending' THEN pay.Amount END), 0) AS pending
    ${FROM} ${filter}`, values);
  const rows = await query(`
    SELECT pay.*, a.Date AS Appointment_Date, a.Time AS Appointment_Time,
      p.Patient_ID, p.Name AS Patient_Name, d.Name AS Doctor_Name
    ${FROM} ${filter}
    ORDER BY pay.Payment_Date DESC, pay.Payment_ID DESC LIMIT ? OFFSET ?`, [...values, pageSize, offset]);
  res.json({ rows, ...totals, page, pageSize });
});

router.post('/', async (req, res) => {
  const data = validate(req.body, { Appointment_ID: reference('appointment'), ...rules });
  const result = await query('INSERT INTO Payment SET ?', [data]);
  res.status(201).json({ Payment_ID: result.insertId, ...data });
});

router.put('/:id', async (req, res) => {
  const id = idParam(req);
  const data = validate(req.body, rules);
  const result = await query('UPDATE Payment SET ? WHERE Payment_ID = ?', [data, id]);
  if (!result.affectedRows) throw new HttpError(404, 'That payment no longer exists.');
  res.json({ Payment_ID: id, ...data });
});

router.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM Payment WHERE Payment_ID = ?', [idParam(req)]);
  if (!result.affectedRows) throw new HttpError(404, 'That payment no longer exists.');
  res.status(204).end();
});

module.exports = router;
