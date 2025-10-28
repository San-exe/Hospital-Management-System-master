const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const doctor = express.Router();

const db = require('../../../utils/db');

const JWT_SECRET = process.env.SECRET_KEY || 'Arijit'; // Use the environment variable if set

// --- LOGIN ROUTE ---
doctor.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) { /* ... validation ... */ return res.status(400).json({ message: "Email and password are required." });}

        // Assuming doctor ID column is 'id'
        const findQuery = 'SELECT id, password FROM doctors WHERE email = ?';
        console.log('Executing SQL:', findQuery, [email]);

        db.query(findQuery, [email], async (err, results) => {
            if (err) { /* ... error handling ... */ console.error("DB error doctor login:", err); return res.status(500).json({ message: "DB query error." });}
            if (results.length === 0) { /* ... not found ... */ return res.status(404).json({ message: "Account not found." });}

            const doctorRecord = results[0];
            // Using insecure compare for now, FIX THIS LATER by hashing DB passwords
            const isPasswordCorrect = (password === doctorRecord.password);
            if (!isPasswordCorrect) { /* ... wrong password ... */ return res.status(401).json({ message: "Invalid credentials." });}

            const payload = { id: doctorRecord.id, role: 'doctor' };
            const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
            console.log('Doctor login successful for email:', email);
            res.status(200).json({ message: "Login successful!", token: token });
        });
    } catch (error) { /* ... catch block ... */ console.error("Login process error:", error); res.status(500).json({ message: "Unexpected login error." }); }
});

// --- GET DOCTOR'S APPOINTMENTS (Modified to include appointment ID) ---
doctor.get('/appointments', (req, res) => {
     console.log('--- ENTERED GET /doctor/appointments route ---');
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader?.split(' ')[1];
        console.log('Extracted Token:', token);
        if (!token) { return res.status(401).json({ message: 'No token provided.' });}

        console.log('Verifying token...');
        const decoded = jwt.verify(token, JWT_SECRET);
        const doctorId = decoded.id;
        console.log('Token verified. Doctor ID:', doctorId);

        // -- MODIFIED SQL: Added a.id AS appointment_id --
        const sql = `
            SELECT
                a.id AS appointment_id, -- Select the appointment's own ID
                a.appointment_date,
                a.description,
                a.status,
                p.name AS patient_name,
                p.id AS patient_id
            FROM appointments a
            JOIN patient p ON a.patient_id = p.id
            WHERE a.doctor_id = ?
            ORDER BY a.appointment_date DESC
        `;
        // -- END MODIFICATION --
        console.log('Executing SQL:', sql, [doctorId]);

        db.query(sql, [doctorId], (err, results) => {
            if (err) { /* ... error handling ... */ console.error("DB error fetching doc appts:", err); return res.status(500).json({ message: "DB error fetching appointments." });}
            console.log('Doctor appointments fetched. Count:', results.length);
            res.status(200).json(results);
        });
    } catch (error) { /* ... catch jwt errors ... */ console.error('Appointments fetch error:', error.message); if (error.name === 'JsonWebTokenError' || error.name === 'SyntaxError') { return res.status(401).json({ message: 'Invalid token.' });} else if (error.name === 'TokenExpiredError') { return res.status(401).json({ message: 'Token expired.' });} else { return res.status(500).json({ message: 'Unexpected error.' });} }
});

// --- GET DOCTOR'S PATIENTS ---
doctor.get('/mypatients', (req, res) => {
    // ... (This route remains the same) ...
     console.log('--- ENTERED GET /doctor/mypatients route ---'); try { const authHeader = req.headers['authorization']; const token = authHeader?.split(' ')[1]; console.log('Extracted Token:', token); if (!token) { return res.status(401).json({ message: 'No token provided.' }); } console.log('Verifying token...'); const decoded = jwt.verify(token, JWT_SECRET); const doctorId = decoded.id; console.log('Token verified. Doctor ID:', doctorId); const sql = ` SELECT DISTINCT p.id AS patient_id, p.name AS patient_name, p.email AS patient_email, p.phone AS patient_phone FROM appointments a JOIN patient p ON a.patient_id = p.id WHERE a.doctor_id = ? ORDER BY p.name `; console.log('Executing SQL:', sql, [doctorId]); db.query(sql, [doctorId], (err, results) => { if (err) { console.error("DB error fetching doctor's patients:", err); return res.status(500).json({ message: `Database error: ${err.sqlMessage || err.message}` }); } console.log('Doctor patients fetched successfully. Count:', results.length); res.status(200).json(results); }); } catch (error) { /* ... catch jwt errors ... */ console.error('My Patients fetch error:', error.message); if (error.name === 'JsonWebTokenError' || error.name === 'SyntaxError') { return res.status(401).json({ message: 'Invalid token.' });} else if (error.name === 'TokenExpiredError') { return res.status(401).json({ message: 'Token expired.' });} else { return res.status(500).json({ message: 'Unexpected error.' });} }
});

// --- NEW: UPDATE APPOINTMENT STATUS ---
doctor.patch('/appointments/:appointmentId/status', (req, res) => {
    console.log(`--- ENTERED PATCH /doctor/appointments/${req.params.appointmentId}/status route ---`);
    try {
        // 1. Verify Token & Get Doctor ID
        const authHeader = req.headers['authorization'];
        const token = authHeader?.split(' ')[1];
        if (!token) { return res.status(401).json({ message: 'No token provided.' }); }

        const decoded = jwt.verify(token, JWT_SECRET);
        const doctorId = decoded.id;
        console.log('Token verified for status update. Doctor ID:', doctorId);

        // 2. Get Appointment ID from URL and New Status from Body
        const { appointmentId } = req.params;
        const { status: newStatus } = req.body; // Expecting { "status": "Confirmed" } etc.

        console.log(`Attempting to update appointment ${appointmentId} to status ${newStatus} for doctor ${doctorId}`);

        // 3. Validate New Status (Optional but Recommended)
        const allowedStatuses = ['Confirmed', 'Completed', 'Cancelled', 'Pending']; // Match your DB ENUM or allowed values
        if (!newStatus || !allowedStatuses.includes(newStatus)) {
            console.log('Invalid status provided:', newStatus);
            return res.status(400).json({ message: 'Invalid status value provided.' });
        }

        // 4. Update Database
        // We include `doctor_id = ?` in the WHERE clause to ensure a doctor can only update *their own* appointments
        const sql = `
            UPDATE appointments
            SET status = ?
            WHERE id = ? AND doctor_id = ?
        `;
        const values = [newStatus, appointmentId, doctorId];
        console.log('Executing SQL:', sql, values);

        db.query(sql, values, (err, result) => {
            if (err) {
                console.error("DB error updating appointment status:", err);
                return res.status(500).json({ message: `Database error: ${err.sqlMessage || err.message}` });
            }

            // Check if any row was actually updated
            if (result.affectedRows === 0) {
                console.log(`Update failed: Appointment ${appointmentId} not found or not assigned to doctor ${doctorId}.`);
                // Could be appointment doesn't exist, or doesn't belong to this doctor
                return res.status(404).json({ message: 'Appointment not found or you do not have permission to update it.' });
            }

            console.log(`Appointment ${appointmentId} status updated successfully to ${newStatus}.`);
            res.status(200).json({ message: `Appointment status updated to ${newStatus}` });
        });

    } catch (error) {
        console.error('Update status error:', error.message);
        if (error.name === 'JsonWebTokenError' || error.name === 'SyntaxError') {
             return res.status(401).json({ message: 'Invalid token.' });
        } else if (error.name === 'TokenExpiredError') {
             return res.status(401).json({ message: 'Token expired.' });
        } else {
            return res.status(500).json({ message: 'An unexpected error occurred while updating status.' });
        }
    }
});
// --- END NEW ROUTE ---


module.exports = doctor;

