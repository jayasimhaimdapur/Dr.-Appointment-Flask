-- Doctor Appointment Management System
-- Tables, keys and relationships taken from the ER diagram.
-- Safe to run more than once: nothing is dropped.

CREATE DATABASE IF NOT EXISTS doctor_appointment
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE doctor_appointment;

-- Department (PK Department_ID)
CREATE TABLE IF NOT EXISTS Department (
  Department_ID   INT          NOT NULL AUTO_INCREMENT,
  Department_Name VARCHAR(80)  NOT NULL,
  Location        VARCHAR(120) NOT NULL,
  PRIMARY KEY (Department_ID),
  UNIQUE KEY uq_department_name (Department_Name)
) ENGINE = InnoDB;

-- Doctor (PK Doctor_ID, FK Department_ID)
-- Belongs_To: a doctor sits in one department, a department has many doctors.
CREATE TABLE IF NOT EXISTS Doctor (
  Doctor_ID      INT          NOT NULL AUTO_INCREMENT,
  Name           VARCHAR(100) NOT NULL,
  Specialization VARCHAR(100) NOT NULL,
  Phone          VARCHAR(20)  NOT NULL,
  Email          VARCHAR(120) NOT NULL,
  Department_ID  INT          NOT NULL,
  PRIMARY KEY (Doctor_ID),
  UNIQUE KEY uq_doctor_email (Email),
  CONSTRAINT fk_doctor_department
    FOREIGN KEY (Department_ID) REFERENCES Department (Department_ID)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE = InnoDB;

-- Patient (PK Patient_ID)
CREATE TABLE IF NOT EXISTS Patient (
  Patient_ID INT              NOT NULL AUTO_INCREMENT,
  Name       VARCHAR(100)     NOT NULL,
  Age        TINYINT UNSIGNED NOT NULL,
  Gender     ENUM('Male', 'Female', 'Other') NOT NULL,
  Phone      VARCHAR(20)      NOT NULL,
  Email      VARCHAR(120)     NULL,
  PRIMARY KEY (Patient_ID),
  KEY ix_patient_name (Name),
  CONSTRAINT ck_patient_age CHECK (Age <= 130)
) ENGINE = InnoDB;

-- Appointment (PK Appointment_ID, FK Patient_ID, FK Doctor_ID)
-- Books:       one patient books many appointments.
-- Assigned_To: many appointments are assigned to one doctor.
CREATE TABLE IF NOT EXISTS Appointment (
  Appointment_ID INT  NOT NULL AUTO_INCREMENT,
  `Date`         DATE NOT NULL,
  `Time`         TIME NOT NULL,
  `Status`       ENUM('Scheduled', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
  Patient_ID     INT  NOT NULL,
  Doctor_ID      INT  NOT NULL,
  PRIMARY KEY (Appointment_ID),
  KEY ix_appointment_date (`Date`, `Time`),
  KEY ix_appointment_doctor_slot (Doctor_ID, `Date`, `Time`),
  CONSTRAINT fk_appointment_patient
    FOREIGN KEY (Patient_ID) REFERENCES Patient (Patient_ID)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_appointment_doctor
    FOREIGN KEY (Doctor_ID) REFERENCES Doctor (Doctor_ID)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE = InnoDB;

-- Payment (PK Payment_ID, FK Appointment_ID)
-- Generates: one appointment can have many payments.
CREATE TABLE IF NOT EXISTS Payment (
  Payment_ID     INT            NOT NULL AUTO_INCREMENT,
  Payment_Date   DATE           NOT NULL,
  Amount         DECIMAL(10, 2) NOT NULL,
  Payment_Method ENUM('Cash', 'UPI', 'Card', 'Insurance') NOT NULL,
  `Status`       ENUM('Paid', 'Pending', 'Refunded') NOT NULL DEFAULT 'Paid',
  Appointment_ID INT            NOT NULL,
  PRIMARY KEY (Payment_ID),
  KEY ix_payment_date (Payment_Date),
  CONSTRAINT ck_payment_amount CHECK (Amount > 0),
  CONSTRAINT fk_payment_appointment
    FOREIGN KEY (Appointment_ID) REFERENCES Appointment (Appointment_ID)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE = InnoDB;

-- Prescription (PK Prescription_ID, FK Patient_ID)
-- Has: 1 to 0..1, so a patient has at most one prescription.
-- The UNIQUE key on Patient_ID is what enforces the "0..1".
CREATE TABLE IF NOT EXISTS Prescription (
  Prescription_ID INT  NOT NULL AUTO_INCREMENT,
  `Date`          DATE NOT NULL,
  Medicine_List   TEXT NOT NULL,
  Notes           TEXT NULL,
  Patient_ID      INT  NOT NULL,
  PRIMARY KEY (Prescription_ID),
  UNIQUE KEY uq_prescription_patient (Patient_ID),
  CONSTRAINT fk_prescription_patient
    FOREIGN KEY (Patient_ID) REFERENCES Patient (Patient_ID)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE = InnoDB;
