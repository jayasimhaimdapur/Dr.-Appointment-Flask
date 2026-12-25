const router = require('express').Router();
const { query } = require('../db');
const { HttpError } = require('../errors');
const { validate, text, idParam } = require('../validate');

const rules = {
  Department_Name: text('department name', { max: 80 }),
  Location: text('location', { max: 120 }),
};

const explainDuplicate = (error) => {
  if (error.code === 'ER_DUP_ENTRY') {
    throw new HttpError(409, 'Check the highlighted fields.', { Department_Name: 'A department with this name already exists.' });
  }
  throw error;
};

router.get('/', async (req, res) => {
  res.json(await query(`
    SELECT dep.*, COUNT(d.Doctor_ID) AS Doctor_Count
    FROM Department dep
    LEFT JOIN Doctor d ON d.Department_ID = dep.Department_ID
    GROUP BY dep.Department_ID
    ORDER BY dep.Department_Name`));
});

router.post('/', async (req, res) => {
  const data = validate(req.body, rules);
  const result = await query('INSERT INTO Department SET ?', [data]).catch(explainDuplicate);
  res.status(201).json({ Department_ID: result.insertId, ...data });
});

router.put('/:id', async (req, res) => {
  const id = idParam(req);
  const data = validate(req.body, rules);
  const result = await query('UPDATE Department SET ? WHERE Department_ID = ?', [data, id]).catch(explainDuplicate);
  if (!result.affectedRows) throw new HttpError(404, 'That department no longer exists.');
  res.json({ Department_ID: id, ...data });
});

router.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM Department WHERE Department_ID = ?', [idParam(req)]).catch((error) => {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'Doctors still belong to this department. Move them to another department first.');
    }
    throw error;
  });
  if (!result.affectedRows) throw new HttpError(404, 'That department no longer exists.');
  res.status(204).end();
});

module.exports = router;
