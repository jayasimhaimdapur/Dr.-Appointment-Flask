const router = require('express').Router();
const { query } = require('../db');
const { HttpError } = require('../errors');
const { validate, text, phone, email, reference, idParam, like } = require('../validate');

const rules = {
  Name: text('doctor’s name', { max: 100 }),
  Specialization: text('specialization', { max: 100 }),
  Department_ID: reference('department'),
  Phone: phone(),
  Email: email(),
};

const explainDuplicate = (error) => {
  if (error.code === 'ER_DUP_ENTRY') {
    throw new HttpError(409, 'Check the highlighted fields.', { Email: 'Another doctor already uses this email.' });
  }
  throw error;
};

router.get('/', async (req, res) => {
  const where = ['(d.Name LIKE ? OR d.Specialization LIKE ?)'];
  const values = [like(req.query.search), like(req.query.search)];
  if (Number(req.query.department)) {
    where.push('d.Department_ID = ?');
    values.push(Number(req.query.department));
  }
  res.json(await query(`
    SELECT d.*, dep.Department_Name, dep.Location
    FROM Doctor d
    JOIN Department dep ON dep.Department_ID = d.Department_ID
    WHERE ${where.join(' AND ')}
    ORDER BY dep.Department_Name, d.Name`, values));
});

router.post('/', async (req, res) => {
  const data = validate(req.body, rules);
  const result = await query('INSERT INTO Doctor SET ?', [data]).catch(explainDuplicate);
  res.status(201).json({ Doctor_ID: result.insertId, ...data });
});

router.put('/:id', async (req, res) => {
  const id = idParam(req);
  const data = validate(req.body, rules);
  const result = await query('UPDATE Doctor SET ? WHERE Doctor_ID = ?', [data, id]).catch(explainDuplicate);
  if (!result.affectedRows) throw new HttpError(404, 'That doctor no longer exists.');
  res.json({ Doctor_ID: id, ...data });
});

router.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM Doctor WHERE Doctor_ID = ?', [idParam(req)]).catch((error) => {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'This doctor has appointments on record, so the entry has to stay.');
    }
    throw error;
  });
  if (!result.affectedRows) throw new HttpError(404, 'That doctor no longer exists.');
  res.status(204).end();
});

module.exports = router;
