const router = require('express').Router();
const { query } = require('../db');
const { HttpError } = require('../errors');
const { validate, reference, date, text, idParam, paging, like } = require('../validate');

const rules = {
  Date: date(),
  Medicine_List: text('medicines, one on each line', { max: 5000 }),
  Notes: text('notes', { max: 2000, optional: true }),
};

router.get('/', async (req, res) => {
  const { page, pageSize, offset } = paging(req);
  const values = [like(req.query.search), like(req.query.search)];
  const from = `
    FROM Prescription rx JOIN Patient p ON p.Patient_ID = rx.Patient_ID
    WHERE p.Name LIKE ? OR rx.Medicine_List LIKE ?`;
  const [{ total }] = await query(`SELECT COUNT(*) AS total ${from}`, values);
  const rows = await query(`
    SELECT rx.*, p.Name AS Patient_Name, p.Age, p.Gender, p.Phone ${from}
    ORDER BY rx.Date DESC, rx.Prescription_ID DESC LIMIT ? OFFSET ?`, [...values, pageSize, offset]);
  res.json({ rows, total, page, pageSize });
});

router.post('/', async (req, res) => {
  const data = validate(req.body, { Patient_ID: reference('patient'), ...rules });
  const result = await query('INSERT INTO Prescription SET ?', [data]).catch((error) => {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'Check the highlighted fields.', { Patient_ID: 'This patient already has a prescription. Edit that one instead.' });
    }
    throw error;
  });
  res.status(201).json({ Prescription_ID: result.insertId, ...data });
});

router.put('/:id', async (req, res) => {
  const id = idParam(req);
  const data = validate(req.body, rules);
  const result = await query('UPDATE Prescription SET ? WHERE Prescription_ID = ?', [data, id]);
  if (!result.affectedRows) throw new HttpError(404, 'That prescription no longer exists.');
  res.json({ Prescription_ID: id, ...data });
});

router.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM Prescription WHERE Prescription_ID = ?', [idParam(req)]);
  if (!result.affectedRows) throw new HttpError(404, 'That prescription no longer exists.');
  res.status(204).end();
});

module.exports = router;
