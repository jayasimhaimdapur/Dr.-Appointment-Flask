-- Made-up records so the website has something to show.
-- Dates are relative to the day you run this. Rows that already exist are skipped.

USE doctor_appointment;

INSERT IGNORE INTO Department (Department_ID, Department_Name, Location) VALUES
  (1, 'General Medicine', 'Ground floor, room 4'),
  (2, 'Cardiology',       'Second floor, room 21'),
  (3, 'Orthopaedics',     'First floor, room 12'),
  (4, 'Paediatrics',      'Ground floor, room 7'),
  (5, 'Dermatology',      'First floor, room 15');

INSERT IGNORE INTO Doctor (Doctor_ID, Name, Specialization, Phone, Email, Department_ID) VALUES
  (1, 'Dr. Kavya Hegde',    'General physician',        '9000010001', 'kavya.hegde@example.com',    1),
  (2, 'Dr. Imran Sheikh',   'Diabetes and thyroid',     '9000010002', 'imran.sheikh@example.com',   1),
  (3, 'Dr. Leela Varghese', 'Interventional cardiology','9000010003', 'leela.varghese@example.com', 2),
  (4, 'Dr. Rohit Kulkarni', 'Knee and shoulder',        '9000010004', 'rohit.kulkarni@example.com', 3),
  (5, 'Dr. Tenzin Dolma',   'Child health',             '9000010005', 'tenzin.dolma@example.com',   4),
  (6, 'Dr. Farah Contractor','Clinical dermatology',    '9000010006', 'farah.contractor@example.com',5);

INSERT IGNORE INTO Patient (Patient_ID, Name, Age, Gender, Phone, Email) VALUES
  (1,  'Meenakshi Sundaram', 58, 'Female', '9000020001', 'meenakshi.s@example.com'),
  (2,  'Arjun Bhat',         34, 'Male',   '9000020002', 'arjun.bhat@example.com'),
  (3,  'Nafisa Khatun',      27, 'Female', '9000020003', 'nafisa.k@example.com'),
  (4,  'Gurpreet Dhillon',   46, 'Male',   '9000020004', NULL),
  (5,  'Ishaan Deshpande',    6, 'Male',   '9000020005', 'deshpande.home@example.com'),
  (6,  'Lakshmi Narasimhan', 71, 'Female', '9000020006', NULL),
  (7,  'Joseph Fernandes',   52, 'Male',   '9000020007', 'j.fernandes@example.com'),
  (8,  'Ritika Chauhan',     31, 'Female', '9000020008', 'ritika.c@example.com'),
  (9,  'Sameer Ansari',      40, 'Male',   '9000020009', 'sameer.ansari@example.com'),
  (10, 'Pema Lhamo',          4, 'Female', '9000020010', NULL),
  (11, 'Venkatesh Gowda',    63, 'Male',   '9000020011', 'venky.gowda@example.com'),
  (12, 'Alka Joshi',         49, 'Female', '9000020012', 'alka.joshi@example.com'),
  (13, 'Debashish Mondal',   37, 'Male',   '9000020013', 'd.mondal@example.com'),
  (14, 'Charu Saxena',       22, 'Female', '9000020014', 'charu.sx@example.com');

INSERT IGNORE INTO Appointment (Appointment_ID, `Date`, `Time`, `Status`, Patient_ID, Doctor_ID) VALUES
  -- earlier this week
  (1,  CURDATE() - INTERVAL 6 DAY, '10:00', 'Completed', 1,  3),
  (2,  CURDATE() - INTERVAL 6 DAY, '11:30', 'Completed', 11, 2),
  (3,  CURDATE() - INTERVAL 4 DAY, '09:30', 'Completed', 4,  4),
  (4,  CURDATE() - INTERVAL 2 DAY, '15:00', 'Completed', 8,  6),
  (5,  CURDATE() - INTERVAL 1 DAY, '10:30', 'Completed', 5,  5),
  (6,  CURDATE() - INTERVAL 1 DAY, '12:00', 'Cancelled', 9,  1),
  -- today
  (7,  CURDATE(), '09:00', 'Completed', 2,  1),
  (8,  CURDATE(), '09:30', 'Completed', 6,  3),
  (9,  CURDATE(), '09:30', 'Completed', 12, 1),
  (10, CURDATE(), '10:00', 'Completed', 10, 5),
  (11, CURDATE(), '10:30', 'Completed', 7,  4),
  (12, CURDATE(), '11:00', 'Cancelled', 13, 2),
  (13, CURDATE(), '11:00', 'Scheduled', 1,  3),
  (14, CURDATE(), '11:30', 'Scheduled', 3,  6),
  (15, CURDATE(), '12:00', 'Scheduled', 11, 2),
  (16, CURDATE(), '14:00', 'Scheduled', 9,  1),
  (17, CURDATE(), '14:30', 'Scheduled', 4,  4),
  (18, CURDATE(), '15:00', 'Scheduled', 5,  5),
  (19, CURDATE(), '15:30', 'Scheduled', 14, 6),
  (20, CURDATE(), '16:00', 'Scheduled', 8,  1),
  -- coming up
  (21, CURDATE() + INTERVAL 1 DAY, '09:30', 'Scheduled', 13, 2),
  (22, CURDATE() + INTERVAL 1 DAY, '10:00', 'Scheduled', 6,  3),
  (23, CURDATE() + INTERVAL 1 DAY, '14:00', 'Scheduled', 7,  4),
  (24, CURDATE() + INTERVAL 2 DAY, '11:00', 'Scheduled', 10, 5),
  (25, CURDATE() + INTERVAL 5 DAY, '16:30', 'Scheduled', 2,  1);

INSERT IGNORE INTO Payment (Payment_ID, Payment_Date, Amount, Payment_Method, `Status`, Appointment_ID) VALUES
  (1,  CURDATE() - INTERVAL 6 DAY, 1200.00, 'Card',      'Paid',     1),
  (2,  CURDATE() - INTERVAL 6 DAY,  800.00, 'UPI',       'Paid',     2),
  (3,  CURDATE() - INTERVAL 4 DAY,  500.00, 'Cash',      'Paid',     3),
  (4,  CURDATE() - INTERVAL 4 DAY,  400.00, 'UPI',       'Pending',  3),
  (5,  CURDATE() - INTERVAL 2 DAY,  700.00, 'UPI',       'Paid',     4),
  (6,  CURDATE() - INTERVAL 1 DAY,  600.00, 'Cash',      'Paid',     5),
  (7,  CURDATE() - INTERVAL 1 DAY,  500.00, 'UPI',       'Refunded', 6),
  (8,  CURDATE(),                   500.00, 'UPI',       'Paid',     7),
  (9,  CURDATE(),                  2400.00, 'Insurance', 'Pending',  8),
  (10, CURDATE(),                   500.00, 'Cash',      'Paid',     9),
  (11, CURDATE(),                   600.00, 'UPI',       'Paid',     10);

INSERT IGNORE INTO Prescription (Prescription_ID, `Date`, Medicine_List, Notes, Patient_ID) VALUES
  (1, CURDATE() - INTERVAL 6 DAY, 'Atorvastatin 10 mg, one at night\nAspirin 75 mg, one after lunch\nMetoprolol 25 mg, one in the morning', 'Walk 30 minutes a day. Bring the BP diary to the next visit.', 1),
  (2, CURDATE() - INTERVAL 6 DAY, 'Metformin 500 mg, twice a day after food', 'Repeat HbA1c in three months.', 11),
  (3, CURDATE() - INTERVAL 4 DAY, 'Paracetamol 650 mg, when in pain, up to three a day\nCalcium with vitamin D3, one after dinner', 'Physiotherapy twice a week. No stairs where avoidable.', 4),
  (4, CURDATE() - INTERVAL 2 DAY, 'Cetirizine 10 mg, one at night for 5 days\nCalamine lotion, on the rash twice a day', NULL, 8),
  (5, CURDATE() - INTERVAL 1 DAY, 'Paracetamol syrup 5 ml, every 6 hours if fever is above 38 C\nORS, small sips through the day', 'Come back if the fever lasts more than two days.', 5);
