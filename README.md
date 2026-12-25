# Doctor Appointment Management System

A website for the six tables in the ER diagram: Patient, Doctor, Department, Appointment, Payment and Prescription. It runs on Node.js and stores everything in your MySQL server, the same one you open in MySQL Workbench.

## Start it on your computer

You need MySQL Server running, and Node.js 18 or newer from https://nodejs.org (choose LTS).

Open Command Prompt in this folder and run these, one at a time:

```
npm install
npm run setup
npm start
```

`npm run setup` asks for the hostname, port, username and password of your Workbench connection. To see them, right-click the connection on the Workbench home screen and choose Edit Connection. For a normal local install, press Enter for the first three and type your MySQL password. The script then creates the `doctor_appointment` database and its tables, and offers to add sample data.

Then open http://localhost:3000.

## Use your own data

When `npm run setup` offers sample data, type `n`. The website starts empty. Add departments first, then doctors, and their free times appear on the first page. Patients can be registered while booking.

To remove sample data you already added, run this in Workbench, then run `npm run setup` again and type `n`. It deletes everything in this database:

```sql
DROP DATABASE doctor_appointment;
```

## See the data in Workbench

Open your connection, click the refresh icon beside Schemas, and expand `doctor_appointment`. Book something on the website, then run:

```sql
SELECT * FROM doctor_appointment.Appointment ORDER BY Appointment_ID DESC;
```

The new row is there. It works the other way too: change a row in Workbench, click Apply, and reload the website.

To draw the diagram from the real tables, choose Database, then Reverse Engineer.

## Create the tables by hand instead

In Workbench, open and run `database/schema.sql`, then `database/sample_data.sql`. Copy `.env.example` to `.env`, put your password in it, and run `npm start`.

## If it does not connect

The website shows the reason and the fix. The usual ones:

| Message | Fix |
| --- | --- |
| Nothing is answering at 127.0.0.1:3306 | Start the MySQL server. On Windows: Services, MySQL80, Start. |
| MySQL refused the password | Run `npm run setup` again with the password you use in Workbench. |
| The database does not exist yet | Run `npm run setup`. |
| Port 3000 is already in use | Add `PORT=3001` to `.env`, then open http://localhost:3001. |
| PowerShell says running scripts is disabled | Use Command Prompt instead of PowerShell. |

## How the diagram became tables

| Relationship | In the database |
| --- | --- |
| Patient Books Appointment, 1 to M | `Appointment.Patient_ID` |
| Appointment Assigned_To Doctor, M to 1 | `Appointment.Doctor_ID` |
| Appointment Generates Payment, 1 to M | `Payment.Appointment_ID` |
| Patient Has Prescription, 1 to 0..1 | `Prescription.Patient_ID`, with a UNIQUE key |
| Doctor Belongs_To Department | `Doctor.Department_ID` |

**Belongs_To:** the drawing puts the M beside Department, but the Foreign Key Summary puts `Department_ID` in Doctor. Those disagree. The database follows the summary: one department has many doctors.

**Has:** 0..1 means a patient can have only one prescription. To allow several, run this in Workbench:

```sql
ALTER TABLE doctor_appointment.Prescription
  ADD KEY ix_prescription_patient (Patient_ID),
  DROP KEY uq_prescription_patient;
```

The patient page shows a single prescription, so it would need a small change as well.

## Rules the website enforces

- A doctor cannot have two active appointments at the same time, and neither can a patient. Cancelling frees the slot.
- Patients, doctors and appointments that other records depend on cannot be deleted.

## Files

| Path | What it does |
| --- | --- |
| `database/` | The tables and the sample data |
| `src/db.js` | The connection to MySQL |
| `src/routes/` | The SQL, one file for each table |
| `public/` | The website pages, styles and scripts |
| `public/js/config.js` | Clinic hours and slot length |
| `public/css/style.css` | Colours and layout. The theme colours are at the top. |
| `public/img/` | The photo on the first page, in a desktop and a phone size. It is computer generated, not a real doctor. |

There is no login, so the site only opens on your own computer. Add one before putting it online.
