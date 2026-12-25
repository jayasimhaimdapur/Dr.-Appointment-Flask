// In-memory store seeded from database/sample_data.sql for running without an external MySQL server.
// Supports the exact queries, constraints (unique keys, foreign keys), LIKE filters, sorting, paging, and transactions.

function pad(n) {
  return String(n).padStart(2, '0');
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shiftDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function normalizeTime(value) {
  if (!value) return value;
  const s = String(value).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
  return s;
}

function normalizeSql(sql) {
  return String(sql || '').replace(/\s+/g, ' ').trim();
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function sqlError(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

function sameText(a, b) {
  return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
}

function compareText(a, b) {
  return String(a ?? '').localeCompare(String(b ?? ''), 'en', { sensitivity: 'base' });
}

function likeToRegex(pattern) {
  const s = String(pattern ?? '');
  let out = '^';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length) {
      out += s[i + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    } else if (ch === '%') {
      out += '[\\s\\S]*';
    } else if (ch === '_') {
      out += '[\\s\\S]';
    } else {
      out += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  out += '$';
  return new RegExp(out, 'i');
}

function likeMatch(value, pattern) {
  if (value === null || value === undefined) return false;
  return likeToRegex(pattern).test(String(value));
}

function createSeedState() {
  return {
    nextId: {
      Department: 6,
      Doctor: 7,
      Patient: 15,
      Appointment: 26,
      Payment: 12,
      Prescription: 6,
    },
    Department: [
      { Department_ID: 1, Department_Name: 'General Medicine', Location: 'Ground floor, room 4' },
      { Department_ID: 2, Department_Name: 'Cardiology', Location: 'Second floor, room 21' },
      { Department_ID: 3, Department_Name: 'Orthopaedics', Location: 'First floor, room 12' },
      { Department_ID: 4, Department_Name: 'Paediatrics', Location: 'Ground floor, room 7' },
      { Department_ID: 5, Department_Name: 'Dermatology', Location: 'First floor, room 15' },
    ],
    Doctor: [
      { Doctor_ID: 1, Name: 'Dr. Kavya Hegde', Specialization: 'General physician', Phone: '9000010001', Email: 'kavya.hegde@example.com', Department_ID: 1 },
      { Doctor_ID: 2, Name: 'Dr. Imran Sheikh', Specialization: 'Diabetes and thyroid', Phone: '9000010002', Email: 'imran.sheikh@example.com', Department_ID: 1 },
      { Doctor_ID: 3, Name: 'Dr. Leela Varghese', Specialization: 'Interventional cardiology', Phone: '9000010003', Email: 'leela.varghese@example.com', Department_ID: 2 },
      { Doctor_ID: 4, Name: 'Dr. Rohit Kulkarni', Specialization: 'Knee and shoulder', Phone: '9000010004', Email: 'rohit.kulkarni@example.com', Department_ID: 3 },
      { Doctor_ID: 5, Name: 'Dr. Tenzin Dolma', Specialization: 'Child health', Phone: '9000010005', Email: 'tenzin.dolma@example.com', Department_ID: 4 },
      { Doctor_ID: 6, Name: 'Dr. Farah Contractor', Specialization: 'Clinical dermatology', Phone: '9000010006', Email: 'farah.contractor@example.com', Department_ID: 5 },
    ],
    Patient: [
      { Patient_ID: 1, Name: 'Meenakshi Sundaram', Age: 58, Gender: 'Female', Phone: '9000020001', Email: 'meenakshi.s@example.com' },
      { Patient_ID: 2, Name: 'Arjun Bhat', Age: 34, Gender: 'Male', Phone: '9000020002', Email: 'arjun.bhat@example.com' },
      { Patient_ID: 3, Name: 'Nafisa Khatun', Age: 27, Gender: 'Female', Phone: '9000020003', Email: 'nafisa.k@example.com' },
      { Patient_ID: 4, Name: 'Gurpreet Dhillon', Age: 46, Gender: 'Male', Phone: '9000020004', Email: null },
      { Patient_ID: 5, Name: 'Ishaan Deshpande', Age: 6, Gender: 'Male', Phone: '9000020005', Email: 'deshpande.home@example.com' },
      { Patient_ID: 6, Name: 'Lakshmi Narasimhan', Age: 71, Gender: 'Female', Phone: '9000020006', Email: null },
      { Patient_ID: 7, Name: 'Joseph Fernandes', Age: 52, Gender: 'Male', Phone: '9000020007', Email: 'j.fernandes@example.com' },
      { Patient_ID: 8, Name: 'Ritika Chauhan', Age: 31, Gender: 'Female', Phone: '9000020008', Email: 'ritika.c@example.com' },
      { Patient_ID: 9, Name: 'Sameer Ansari', Age: 40, Gender: 'Male', Phone: '9000020009', Email: 'sameer.ansari@example.com' },
      { Patient_ID: 10, Name: 'Pema Lhamo', Age: 4, Gender: 'Female', Phone: '9000020010', Email: null },
      { Patient_ID: 11, Name: 'Venkatesh Gowda', Age: 63, Gender: 'Male', Phone: '9000020011', Email: 'venky.gowda@example.com' },
      { Patient_ID: 12, Name: 'Alka Joshi', Age: 49, Gender: 'Female', Phone: '9000020012', Email: 'alka.joshi@example.com' },
      { Patient_ID: 13, Name: 'Debashish Mondal', Age: 37, Gender: 'Male', Phone: '9000020013', Email: 'd.mondal@example.com' },
      { Patient_ID: 14, Name: 'Charu Saxena', Age: 22, Gender: 'Female', Phone: '9000020014', Email: 'charu.sx@example.com' },
    ],
    Appointment: [
      { Appointment_ID: 1, Date: shiftDate(-6), Time: '10:00:00', Status: 'Completed', Patient_ID: 1, Doctor_ID: 3 },
      { Appointment_ID: 2, Date: shiftDate(-6), Time: '11:30:00', Status: 'Completed', Patient_ID: 11, Doctor_ID: 2 },
      { Appointment_ID: 3, Date: shiftDate(-4), Time: '09:30:00', Status: 'Completed', Patient_ID: 4, Doctor_ID: 4 },
      { Appointment_ID: 4, Date: shiftDate(-2), Time: '15:00:00', Status: 'Completed', Patient_ID: 8, Doctor_ID: 6 },
      { Appointment_ID: 5, Date: shiftDate(-1), Time: '10:30:00', Status: 'Completed', Patient_ID: 5, Doctor_ID: 5 },
      { Appointment_ID: 6, Date: shiftDate(-1), Time: '12:00:00', Status: 'Cancelled', Patient_ID: 9, Doctor_ID: 1 },
      { Appointment_ID: 7, Date: todayIso(), Time: '09:00:00', Status: 'Completed', Patient_ID: 2, Doctor_ID: 1 },
      { Appointment_ID: 8, Date: todayIso(), Time: '09:30:00', Status: 'Completed', Patient_ID: 6, Doctor_ID: 3 },
      { Appointment_ID: 9, Date: todayIso(), Time: '09:30:00', Status: 'Completed', Patient_ID: 12, Doctor_ID: 1 },
      { Appointment_ID: 10, Date: todayIso(), Time: '10:00:00', Status: 'Completed', Patient_ID: 10, Doctor_ID: 5 },
      { Appointment_ID: 11, Date: todayIso(), Time: '10:30:00', Status: 'Completed', Patient_ID: 7, Doctor_ID: 4 },
      { Appointment_ID: 12, Date: todayIso(), Time: '11:00:00', Status: 'Cancelled', Patient_ID: 13, Doctor_ID: 2 },
      { Appointment_ID: 13, Date: todayIso(), Time: '11:00:00', Status: 'Scheduled', Patient_ID: 1, Doctor_ID: 3 },
      { Appointment_ID: 14, Date: todayIso(), Time: '11:30:00', Status: 'Scheduled', Patient_ID: 3, Doctor_ID: 6 },
      { Appointment_ID: 15, Date: todayIso(), Time: '12:00:00', Status: 'Scheduled', Patient_ID: 11, Doctor_ID: 2 },
      { Appointment_ID: 16, Date: todayIso(), Time: '14:00:00', Status: 'Scheduled', Patient_ID: 9, Doctor_ID: 1 },
      { Appointment_ID: 17, Date: todayIso(), Time: '14:30:00', Status: 'Scheduled', Patient_ID: 4, Doctor_ID: 4 },
      { Appointment_ID: 18, Date: todayIso(), Time: '15:00:00', Status: 'Scheduled', Patient_ID: 5, Doctor_ID: 5 },
      { Appointment_ID: 19, Date: todayIso(), Time: '15:30:00', Status: 'Scheduled', Patient_ID: 14, Doctor_ID: 6 },
      { Appointment_ID: 20, Date: todayIso(), Time: '16:00:00', Status: 'Scheduled', Patient_ID: 8, Doctor_ID: 1 },
      { Appointment_ID: 21, Date: shiftDate(1), Time: '09:30:00', Status: 'Scheduled', Patient_ID: 13, Doctor_ID: 2 },
      { Appointment_ID: 22, Date: shiftDate(1), Time: '10:00:00', Status: 'Scheduled', Patient_ID: 6, Doctor_ID: 3 },
      { Appointment_ID: 23, Date: shiftDate(1), Time: '14:00:00', Status: 'Scheduled', Patient_ID: 7, Doctor_ID: 4 },
      { Appointment_ID: 24, Date: shiftDate(2), Time: '11:00:00', Status: 'Scheduled', Patient_ID: 10, Doctor_ID: 5 },
      { Appointment_ID: 25, Date: shiftDate(5), Time: '16:30:00', Status: 'Scheduled', Patient_ID: 2, Doctor_ID: 1 },
    ],
    Payment: [
      { Payment_ID: 1, Payment_Date: shiftDate(-6), Amount: 1200, Payment_Method: 'Card', Status: 'Paid', Appointment_ID: 1 },
      { Payment_ID: 2, Payment_Date: shiftDate(-6), Amount: 800, Payment_Method: 'UPI', Status: 'Paid', Appointment_ID: 2 },
      { Payment_ID: 3, Payment_Date: shiftDate(-4), Amount: 500, Payment_Method: 'Cash', Status: 'Paid', Appointment_ID: 3 },
      { Payment_ID: 4, Payment_Date: shiftDate(-4), Amount: 400, Payment_Method: 'UPI', Status: 'Pending', Appointment_ID: 3 },
      { Payment_ID: 5, Payment_Date: shiftDate(-2), Amount: 700, Payment_Method: 'UPI', Status: 'Paid', Appointment_ID: 4 },
      { Payment_ID: 6, Payment_Date: shiftDate(-1), Amount: 600, Payment_Method: 'Cash', Status: 'Paid', Appointment_ID: 5 },
      { Payment_ID: 7, Payment_Date: shiftDate(-1), Amount: 500, Payment_Method: 'UPI', Status: 'Refunded', Appointment_ID: 6 },
      { Payment_ID: 8, Payment_Date: todayIso(), Amount: 500, Payment_Method: 'UPI', Status: 'Paid', Appointment_ID: 7 },
      { Payment_ID: 9, Payment_Date: todayIso(), Amount: 2400, Payment_Method: 'Insurance', Status: 'Pending', Appointment_ID: 8 },
      { Payment_ID: 10, Payment_Date: todayIso(), Amount: 500, Payment_Method: 'Cash', Status: 'Paid', Appointment_ID: 9 },
      { Payment_ID: 11, Payment_Date: todayIso(), Amount: 600, Payment_Method: 'UPI', Status: 'Paid', Appointment_ID: 10 },
    ],
    Prescription: [
      { Prescription_ID: 1, Date: shiftDate(-6), Medicine_List: 'Atorvastatin 10 mg, one at night\nAspirin 75 mg, one after lunch\nMetoprolol 25 mg, one in the morning', Notes: 'Walk 30 minutes a day. Bring the BP diary to the next visit.', Patient_ID: 1 },
      { Prescription_ID: 2, Date: shiftDate(-6), Medicine_List: 'Metformin 500 mg, twice a day after food', Notes: 'Repeat HbA1c in three months.', Patient_ID: 11 },
      { Prescription_ID: 3, Date: shiftDate(-4), Medicine_List: 'Paracetamol 650 mg, when in pain, up to three a day\nCalcium with vitamin D3, one after dinner', Notes: 'Physiotherapy twice a week. No stairs where avoidable.', Patient_ID: 4 },
      { Prescription_ID: 4, Date: shiftDate(-2), Medicine_List: 'Cetirizine 10 mg, one at night for 5 days\nCalamine lotion, on the rash twice a day', Notes: null, Patient_ID: 8 },
      { Prescription_ID: 5, Date: shiftDate(-1), Medicine_List: 'Paracetamol syrup 5 ml, every 6 hours if fever is above 38 C\nORS, small sips through the day', Notes: 'Come back if the fever lasts more than two days.', Patient_ID: 5 },
    ],
  };
}

let state = createSeedState();

function deptById(id) {
  return state.Department.find((x) => x.Department_ID === Number(id));
}
function doctorById(id) {
  return state.Doctor.find((x) => x.Doctor_ID === Number(id));
}
function patientById(id) {
  return state.Patient.find((x) => x.Patient_ID === Number(id));
}
function apptById(id) {
  return state.Appointment.find((x) => x.Appointment_ID === Number(id));
}

function enrichedAppointment(a) {
  const p = patientById(a.Patient_ID);
  const d = doctorById(a.Doctor_ID);
  const dep = d && deptById(d.Department_ID);
  const pays = state.Payment.filter((pay) => pay.Appointment_ID === a.Appointment_ID);
  const Paid = pays.filter((pay) => pay.Status === 'Paid').reduce((s, pay) => s + Number(pay.Amount), 0);
  const Pending = pays.filter((pay) => pay.Status === 'Pending').reduce((s, pay) => s + Number(pay.Amount), 0);
  return {
    Appointment_ID: a.Appointment_ID,
    Date: a.Date,
    Time: a.Time,
    Status: a.Status,
    Patient_ID: p.Patient_ID,
    Patient_Name: p.Name,
    Patient_Phone: p.Phone,
    Doctor_ID: d.Doctor_ID,
    Doctor_Name: d.Name,
    Specialization: d.Specialization,
    Department_Name: dep.Department_Name,
    Location: dep.Location,
    Paid,
    Pending,
  };
}

function filterPatients(sql, values) {
  let i = 0;
  const nameLike = values[i++];
  const emailLike = values[i++];
  const phoneLike = values[i++];
  const withoutRx = sql.includes('rx.Prescription_ID IS NULL');

  const rows = state.Patient.filter((p) => {
    const matches = likeMatch(p.Name, nameLike) || likeMatch(p.Email, emailLike) || likeMatch(p.Phone, phoneLike);
    if (!matches) return false;
    if (withoutRx && state.Prescription.some((rx) => rx.Patient_ID === p.Patient_ID)) return false;
    return true;
  });
  return { rows, nextIdx: i };
}

function filterAppointments(sql, values) {
  let i = 0;
  const whereIdx = sql.indexOf('WHERE ');
  const wherePart = whereIdx >= 0 ? sql.slice(whereIdx) : '';

  if (wherePart.includes('a.Date = ?')) {
    const dateVal = values[i++];
    const rows = state.Appointment.filter((a) => a.Date === dateVal).map(enrichedAppointment);
    return { rows, nextIdx: i, isDay: true };
  }

  const pLike = values[i++];
  const dLike = values[i++];
  const statusVal = wherePart.includes('a.Status = ?') ? values[i++] : null;
  const fromVal = wherePart.includes('a.Date >= ?') ? values[i++] : null;
  const toVal = wherePart.includes('a.Date <= ?') ? values[i++] : null;

  const rows = state.Appointment.map(enrichedAppointment).filter((a) => {
    if (!likeMatch(a.Patient_Name, pLike) && !likeMatch(a.Doctor_Name, dLike)) return false;
    if (statusVal && a.Status !== statusVal) return false;
    if (fromVal && a.Date < fromVal) return false;
    if (toVal && a.Date > toVal) return false;
    return true;
  });
  return { rows, nextIdx: i, isDay: false };
}

function filterPayments(sql, values) {
  let i = 0;
  const pLike = values[i++];
  const statusVal = sql.includes('pay.Status = ?') ? values[i++] : null;
  const methodVal = sql.includes('pay.Payment_Method = ?') ? values[i++] : null;

  const rows = state.Payment.map((pay) => {
    const a = apptById(pay.Appointment_ID);
    const p = patientById(a.Patient_ID);
    const d = doctorById(a.Doctor_ID);
    return {
      ...pay,
      Amount: Number(pay.Amount),
      Appointment_Date: a.Date,
      Appointment_Time: a.Time,
      Patient_ID: p.Patient_ID,
      Patient_Name: p.Name,
      Doctor_Name: d.Name,
    };
  }).filter((row) => {
    if (!likeMatch(row.Patient_Name, pLike)) return false;
    if (statusVal && row.Status !== statusVal) return false;
    if (methodVal && row.Payment_Method !== methodVal) return false;
    return true;
  });
  return { rows, nextIdx: i };
}

function filterPrescriptions(values) {
  const [nameLike, medLike] = values;
  return state.Prescription.map((rx) => {
    const p = patientById(rx.Patient_ID);
    return {
      ...rx,
      Patient_Name: p.Name,
      Age: p.Age,
      Gender: p.Gender,
      Phone: p.Phone,
    };
  }).filter((row) => likeMatch(row.Patient_Name, nameLike) || likeMatch(row.Medicine_List, medLike));
}

async function query(rawSql, values = []) {
  const sql = normalizeSql(rawSql);

  // Health checks
  if (sql === 'SELECT VERSION() AS version') {
    return [{ version: '8.0.0-in-memory' }];
  }
  if (sql.startsWith('SELECT 1 FROM Department, Doctor, Patient, Appointment, Payment, Prescription')) {
    return [{ 1: 1 }];
  }

  // ---- DEPARTMENT ----
  if (sql.startsWith('SELECT dep.*, COUNT(d.Doctor_ID) AS Doctor_Count FROM Department dep')) {
    return state.Department
      .map((dep) => ({
        ...dep,
        Doctor_Count: state.Doctor.filter((d) => d.Department_ID === dep.Department_ID).length,
      }))
      .sort((a, b) => compareText(a.Department_Name, b.Department_Name));
  }
  if (sql === 'INSERT INTO Department SET ?') {
    const data = values[0];
    if (state.Department.some((d) => sameText(d.Department_Name, data.Department_Name))) {
      throw sqlError('ER_DUP_ENTRY', 'Duplicate department name');
    }
    const id = state.nextId.Department++;
    state.Department.push({ Department_ID: id, ...data });
    return { insertId: id, affectedRows: 1 };
  }
  if (sql === 'UPDATE Department SET ? WHERE Department_ID = ?') {
    const [data, id] = values;
    const row = deptById(id);
    if (!row) return { affectedRows: 0 };
    if (state.Department.some((d) => d.Department_ID !== Number(id) && sameText(d.Department_Name, data.Department_Name))) {
      throw sqlError('ER_DUP_ENTRY', 'Duplicate department name');
    }
    Object.assign(row, data);
    return { affectedRows: 1 };
  }
  if (sql === 'DELETE FROM Department WHERE Department_ID = ?') {
    const id = Number(values[0]);
    const idx = state.Department.findIndex((d) => d.Department_ID === id);
    if (idx === -1) return { affectedRows: 0 };
    if (state.Doctor.some((d) => d.Department_ID === id)) {
      throw sqlError('ER_ROW_IS_REFERENCED_2', 'Department has doctors');
    }
    state.Department.splice(idx, 1);
    return { affectedRows: 1 };
  }

  // ---- DOCTOR ----
  if (sql.startsWith('SELECT d.*, dep.Department_Name, dep.Location FROM Doctor d JOIN Department dep')) {
    const [nameLike, specLike, deptId] = values;
    const filterDept = sql.includes('d.Department_ID = ?');
    return state.Doctor
      .filter((d) => (likeMatch(d.Name, nameLike) || likeMatch(d.Specialization, specLike))
        && (!filterDept || d.Department_ID === Number(deptId)))
      .map((d) => {
        const dep = deptById(d.Department_ID);
        return { ...d, Department_Name: dep.Department_Name, Location: dep.Location };
      })
      .sort((a, b) => compareText(a.Department_Name, b.Department_Name) || compareText(a.Name, b.Name));
  }
  if (sql.startsWith('SELECT d.Doctor_ID, d.Name, d.Specialization, d.Department_ID, dep.Department_Name, dep.Location FROM Doctor d')) {
    return state.Doctor
      .map((d) => {
        const dep = deptById(d.Department_ID);
        return {
          Doctor_ID: d.Doctor_ID,
          Name: d.Name,
          Specialization: d.Specialization,
          Department_ID: d.Department_ID,
          Department_Name: dep.Department_Name,
          Location: dep.Location,
        };
      })
      .sort((a, b) => compareText(a.Department_Name, b.Department_Name) || compareText(a.Name, b.Name));
  }
  if (sql.startsWith('SELECT Name FROM Doctor WHERE Doctor_ID = ?')) {
    const d = doctorById(values[0]);
    return d ? [{ Name: d.Name }] : [];
  }
  if (sql === 'INSERT INTO Doctor SET ?') {
    const data = values[0];
    if (!deptById(data.Department_ID)) throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing department');
    if (state.Doctor.some((d) => sameText(d.Email, data.Email))) {
      throw sqlError('ER_DUP_ENTRY', 'Duplicate doctor email');
    }
    const id = state.nextId.Doctor++;
    state.Doctor.push({ Doctor_ID: id, ...data, Department_ID: Number(data.Department_ID) });
    return { insertId: id, affectedRows: 1 };
  }
  if (sql === 'UPDATE Doctor SET ? WHERE Doctor_ID = ?') {
    const [data, id] = values;
    const row = doctorById(id);
    if (!row) return { affectedRows: 0 };
    if (!deptById(data.Department_ID)) throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing department');
    if (state.Doctor.some((d) => d.Doctor_ID !== Number(id) && sameText(d.Email, data.Email))) {
      throw sqlError('ER_DUP_ENTRY', 'Duplicate doctor email');
    }
    Object.assign(row, data, { Department_ID: Number(data.Department_ID) });
    return { affectedRows: 1 };
  }
  if (sql === 'DELETE FROM Doctor WHERE Doctor_ID = ?') {
    const id = Number(values[0]);
    const idx = state.Doctor.findIndex((d) => d.Doctor_ID === id);
    if (idx === -1) return { affectedRows: 0 };
    if (state.Appointment.some((a) => a.Doctor_ID === id)) {
      throw sqlError('ER_ROW_IS_REFERENCED_2', 'Doctor has appointments');
    }
    state.Doctor.splice(idx, 1);
    return { affectedRows: 1 };
  }

  // ---- PATIENT ----
  if (sql.startsWith('SELECT COUNT(*) AS total FROM Patient p')) {
    const { rows } = filterPatients(sql, values);
    return [{ total: rows.length }];
  }
  if (sql.startsWith('SELECT p.*, rx.Prescription_ID,')) {
    const { rows, nextIdx } = filterPatients(sql, values);
    const limit = Number(values[nextIdx]);
    const offset = Number(values[nextIdx + 1]);
    return rows
      .sort((a, b) => compareText(a.Name, b.Name) || a.Patient_ID - b.Patient_ID)
      .slice(offset, offset + limit)
      .map((p) => {
        const rx = state.Prescription.find((x) => x.Patient_ID === p.Patient_ID);
        return {
          ...p,
          Prescription_ID: rx ? rx.Prescription_ID : null,
          Appointment_Count: state.Appointment.filter((a) => a.Patient_ID === p.Patient_ID).length,
        };
      });
  }
  if (sql === 'SELECT * FROM Patient WHERE Patient_ID = ?') {
    const p = patientById(values[0]);
    return p ? [{ ...p }] : [];
  }
  if (sql.startsWith('SELECT Name FROM Patient WHERE Patient_ID = ?')) {
    const p = patientById(values[0]);
    return p ? [{ Name: p.Name }] : [];
  }
  if (sql === 'INSERT INTO Patient SET ?') {
    const data = values[0];
    const id = state.nextId.Patient++;
    state.Patient.push({ Patient_ID: id, ...data, Age: Number(data.Age) });
    return { insertId: id, affectedRows: 1 };
  }
  if (sql === 'UPDATE Patient SET ? WHERE Patient_ID = ?') {
    const [data, id] = values;
    const row = patientById(id);
    if (!row) return { affectedRows: 0 };
    Object.assign(row, data, { Age: Number(data.Age) });
    return { affectedRows: 1 };
  }
  if (sql === 'DELETE FROM Patient WHERE Patient_ID = ?') {
    const id = Number(values[0]);
    const idx = state.Patient.findIndex((p) => p.Patient_ID === id);
    if (idx === -1) return { affectedRows: 0 };
    if (state.Appointment.some((a) => a.Patient_ID === id) || state.Prescription.some((rx) => rx.Patient_ID === id)) {
      throw sqlError('ER_ROW_IS_REFERENCED_2', 'Patient has appointments or prescription');
    }
    state.Patient.splice(idx, 1);
    return { affectedRows: 1 };
  }

  // ---- APPOINTMENT ----
  if (sql.startsWith('SELECT a.*, d.Name AS Doctor_Name, d.Specialization, dep.Department_Name FROM Appointment a')) {
    const id = Number(values[0]);
    return state.Appointment
      .filter((a) => a.Patient_ID === id)
      .map((a) => {
        const d = doctorById(a.Doctor_ID);
        const dep = deptById(d.Department_ID);
        return { ...a, Doctor_Name: d.Name, Specialization: d.Specialization, Department_Name: dep.Department_Name };
      })
      .sort((a, b) => b.Date.localeCompare(a.Date) || b.Time.localeCompare(a.Time));
  }
  if (sql.startsWith('SELECT COUNT(*) AS total FROM Appointment a')) {
    const { rows } = filterAppointments(sql, values);
    return [{ total: rows.length }];
  }
  if (sql.startsWith('SELECT a.Appointment_ID, a.Date, a.Time, a.Status,')) {
    if (sql.includes('WHERE a.Appointment_ID = ?')) {
      const a = apptById(values[0]);
      return a ? [enrichedAppointment(a)] : [];
    }
    const { rows, nextIdx, isDay } = filterAppointments(sql, values);
    if (isDay) {
      return rows.sort((a, b) => a.Time.localeCompare(b.Time) || a.Appointment_ID - b.Appointment_ID);
    }
    const limit = Number(values[nextIdx]);
    const offset = Number(values[nextIdx + 1]);
    return rows
      .sort((a, b) => b.Date.localeCompare(a.Date) || b.Time.localeCompare(a.Time) || b.Appointment_ID - a.Appointment_ID)
      .slice(offset, offset + limit);
  }
  if (sql.startsWith("SELECT 1 FROM Appointment WHERE Doctor_ID = ? AND Date = ? AND Time = ? AND Status <> 'Cancelled'")) {
    const [doctorId, date, time, ignoreId] = values;
    const norm = normalizeTime(time);
    const hit = state.Appointment.find(
      (a) => a.Doctor_ID === Number(doctorId)
        && a.Date === date
        && a.Time === norm
        && a.Status !== 'Cancelled'
        && a.Appointment_ID !== Number(ignoreId),
    );
    return hit ? [{ 1: 1 }] : [];
  }
  if (sql.startsWith('SELECT d.Name FROM Appointment a JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID WHERE a.Patient_ID = ?')) {
    const [patientId, date, time, ignoreId] = values;
    const norm = normalizeTime(time);
    const hit = state.Appointment.find(
      (a) => a.Patient_ID === Number(patientId)
        && a.Date === date
        && a.Time === norm
        && a.Status !== 'Cancelled'
        && a.Appointment_ID !== Number(ignoreId),
    );
    return hit ? [{ Name: doctorById(hit.Doctor_ID).Name }] : [];
  }
  if (sql === 'SELECT Patient_ID, Status FROM Appointment WHERE Appointment_ID = ?') {
    const a = apptById(values[0]);
    return a ? [{ Patient_ID: a.Patient_ID, Status: a.Status }] : [];
  }
  if (sql === 'SELECT * FROM Appointment WHERE Appointment_ID = ?') {
    const a = apptById(values[0]);
    return a ? [{ ...a }] : [];
  }
  if (sql === 'INSERT INTO Appointment SET ?') {
    const data = values[0];
    if (!patientById(data.Patient_ID) || !doctorById(data.Doctor_ID)) {
      throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing patient or doctor');
    }
    const id = state.nextId.Appointment++;
    state.Appointment.push({
      Appointment_ID: id,
      Date: data.Date,
      Time: normalizeTime(data.Time),
      Status: data.Status || 'Scheduled',
      Patient_ID: Number(data.Patient_ID),
      Doctor_ID: Number(data.Doctor_ID),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (sql === 'UPDATE Appointment SET ? WHERE Appointment_ID = ?') {
    const [data, id] = values;
    const row = apptById(id);
    if (!row) return { affectedRows: 0 };
    if (data.Doctor_ID !== undefined && !doctorById(data.Doctor_ID)) {
      throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing doctor');
    }
    if (data.Patient_ID !== undefined && !patientById(data.Patient_ID)) {
      throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing patient');
    }
    Object.assign(row, data);
    if (data.Time !== undefined) row.Time = normalizeTime(data.Time);
    if (data.Doctor_ID !== undefined) row.Doctor_ID = Number(data.Doctor_ID);
    if (data.Patient_ID !== undefined) row.Patient_ID = Number(data.Patient_ID);
    return { affectedRows: 1 };
  }
  if (sql === 'UPDATE Appointment SET Status = ? WHERE Appointment_ID = ?') {
    const [status, id] = values;
    const row = apptById(id);
    if (!row) return { affectedRows: 0 };
    row.Status = status;
    return { affectedRows: 1 };
  }
  if (sql === 'DELETE FROM Appointment WHERE Appointment_ID = ?') {
    const id = Number(values[0]);
    const idx = state.Appointment.findIndex((a) => a.Appointment_ID === id);
    if (idx === -1) return { affectedRows: 0 };
    if (state.Payment.some((pay) => pay.Appointment_ID === id)) {
      throw sqlError('ER_ROW_IS_REFERENCED_2', 'Appointment has payments');
    }
    state.Appointment.splice(idx, 1);
    return { affectedRows: 1 };
  }

  // ---- PAYMENT ----
  if (sql === 'SELECT * FROM Payment WHERE Appointment_ID = ? ORDER BY Payment_Date, Payment_ID') {
    const id = Number(values[0]);
    return state.Payment
      .filter((pay) => pay.Appointment_ID === id)
      .map((pay) => ({ ...pay, Amount: Number(pay.Amount) }))
      .sort((a, b) => a.Payment_Date.localeCompare(b.Payment_Date) || a.Payment_ID - b.Payment_ID);
  }
  if (sql.startsWith('SELECT pay.*, a.Date AS Appointment_Date, d.Name AS Doctor_Name FROM Payment pay')) {
    const id = Number(values[0]);
    return state.Payment
      .map((pay) => {
        const a = apptById(pay.Appointment_ID);
        const d = doctorById(a.Doctor_ID);
        return { ...pay, Amount: Number(pay.Amount), Appointment_Date: a.Date, Doctor_Name: d.Name, _patientId: a.Patient_ID };
      })
      .filter((row) => row._patientId === id)
      .sort((a, b) => b.Payment_Date.localeCompare(a.Payment_Date) || b.Payment_ID - a.Payment_ID)
      .map(({ _patientId, ...rest }) => rest);
  }
  if (sql.startsWith('SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN pay.Status =')) {
    const { rows } = filterPayments(sql, values);
    return [{
      total: rows.length,
      paid: rows.filter((r) => r.Status === 'Paid').reduce((s, r) => s + Number(r.Amount), 0),
      pending: rows.filter((r) => r.Status === 'Pending').reduce((s, r) => s + Number(r.Amount), 0),
    }];
  }
  if (sql.startsWith('SELECT pay.*, a.Date AS Appointment_Date, a.Time AS Appointment_Time,')) {
    const { rows, nextIdx } = filterPayments(sql, values);
    const limit = Number(values[nextIdx]);
    const offset = Number(values[nextIdx + 1]);
    return rows
      .sort((a, b) => b.Payment_Date.localeCompare(a.Payment_Date) || b.Payment_ID - a.Payment_ID)
      .slice(offset, offset + limit);
  }
  if (sql === 'INSERT INTO Payment SET ?') {
    const data = values[0];
    if (!apptById(data.Appointment_ID)) throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing appointment');
    const id = state.nextId.Payment++;
    state.Payment.push({
      Payment_ID: id,
      ...data,
      Amount: Number(data.Amount),
      Appointment_ID: Number(data.Appointment_ID),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (sql === 'UPDATE Payment SET ? WHERE Payment_ID = ?') {
    const [data, id] = values;
    const row = state.Payment.find((p) => p.Payment_ID === Number(id));
    if (!row) return { affectedRows: 0 };
    Object.assign(row, data, { Amount: Number(data.Amount) });
    return { affectedRows: 1 };
  }
  if (sql === 'DELETE FROM Payment WHERE Payment_ID = ?') {
    const id = Number(values[0]);
    const idx = state.Payment.findIndex((p) => p.Payment_ID === id);
    if (idx === -1) return { affectedRows: 0 };
    state.Payment.splice(idx, 1);
    return { affectedRows: 1 };
  }

  // ---- PRESCRIPTION ----
  if (sql === 'SELECT * FROM Prescription WHERE Patient_ID = ?') {
    const rx = state.Prescription.find((x) => x.Patient_ID === Number(values[0]));
    return rx ? [{ ...rx }] : [];
  }
  if (sql.startsWith('SELECT COUNT(*) AS total FROM Prescription rx')) {
    return [{ total: filterPrescriptions(values).length }];
  }
  if (sql.startsWith('SELECT rx.*, p.Name AS Patient_Name, p.Age, p.Gender, p.Phone FROM Prescription rx')) {
    const rows = filterPrescriptions(values.slice(0, 2));
    const limit = Number(values[2]);
    const offset = Number(values[3]);
    return rows
      .sort((a, b) => b.Date.localeCompare(a.Date) || b.Prescription_ID - a.Prescription_ID)
      .slice(offset, offset + limit);
  }
  if (sql === 'INSERT INTO Prescription SET ?') {
    const data = values[0];
    if (!patientById(data.Patient_ID)) throw sqlError('ER_NO_REFERENCED_ROW_2', 'Missing patient');
    if (state.Prescription.some((rx) => rx.Patient_ID === Number(data.Patient_ID))) {
      throw sqlError('ER_DUP_ENTRY', 'Patient already has a prescription');
    }
    const id = state.nextId.Prescription++;
    state.Prescription.push({
      Prescription_ID: id,
      ...data,
      Patient_ID: Number(data.Patient_ID),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (sql === 'UPDATE Prescription SET ? WHERE Prescription_ID = ?') {
    const [data, id] = values;
    const row = state.Prescription.find((rx) => rx.Prescription_ID === Number(id));
    if (!row) return { affectedRows: 0 };
    Object.assign(row, data);
    return { affectedRows: 1 };
  }
  if (sql === 'DELETE FROM Prescription WHERE Prescription_ID = ?') {
    const id = Number(values[0]);
    const idx = state.Prescription.findIndex((rx) => rx.Prescription_ID === id);
    if (idx === -1) return { affectedRows: 0 };
    state.Prescription.splice(idx, 1);
    return { affectedRows: 1 };
  }

  throw new Error(`Unsupported query in in-memory mode: ${sql}`);
}

async function transaction(work) {
  const snapshot = clone(state);
  try {
    return await work(query);
  } catch (error) {
    state = snapshot;
    throw error;
  }
}

module.exports = { query, transaction };
