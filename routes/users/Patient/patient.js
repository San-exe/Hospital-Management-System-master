const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const router = express.Router();
const db = require('../../../utils/db');

const JWT_SECRET = process.env.SECRET_KEY || 'your-default-strong-secret-key'; // Ensure consistency

// --- LOGIN ROUTE (FIXED) ---
router.post('/login', async (req, res) => {
    console.log('--- ENTERED /patient/login route ---');
    try {
        const { email, password } = req.body;
        console.log('Login attempt with email:', email);

        if (!email || !password) {
            console.log('Login failed: Missing email or password');
            return res.status(400).json({ message: "Email and password are required." });
        }

        // --- FIX APPLIED HERE ---
        // Assuming the correct column name in the 'patient' table is 'id'.
        const findQuery = 'SELECT id, password FROM patient WHERE email = ?';
        // -----------------------
        console.log('Executing SQL:', findQuery, [email]);

        db.query(findQuery, [email], async (err, results) => {
            if (err) {
                console.error("Database error during login:", err);
                return res.status(500).json({ message: "Internal server error." });
            }
            console.log('DB Query Results:', results);

            if (results.length === 0) {
                console.log('Login failed: Patient account not found for email:', email);
                return res.status(404).json({ message: "Patient account not found." });
            }

            const patientRecord = results[0];
             // --- Use the corrected column name ---
            console.log('Comparing password for patient ID:', patientRecord.id);
            // ------------------------------------

            // --- IMPORTANT: Ensure passwords in your DB ARE HASHED ---
            const isPasswordCorrect = await bcrypt.compare(password, patientRecord.password);
            // const isPasswordCorrect = (password === patientRecord.password); // Insecure check

            if (!isPasswordCorrect) {
                console.log('Login failed: Invalid credentials for email:', email);
                return res.status(401).json({ message: "Invalid credentials." });
            }

            // --- Use the corrected column name for JWT payload ---
            const payload = { id: patientRecord.id, role: 'patient' };
            // ----------------------------------------------------
            const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
            console.log('Login successful for email:', email, 'Generated Token:', token);

            res.status(200).json({
                message: "Patient login successful!",
                token: token // Send the REAL token
            });
        });
    } catch (error) {
        console.error("Login process error:", error);
        res.status(500).json({ message: "An unexpected error occurred." });
    }
});
// --- END OF LOGIN ROUTE ---


// --- REGISTER ROUTE ---
router.post('/register', async (req, res) => {
     try {
        const { name, email, password, address, phone } = req.body;
        console.log('--- ENTERED /patient/register route ---');
        console.log('Register attempt with email:', email);

        const findQuery = 'SELECT email FROM patient WHERE email = ?';
        console.log('Executing SQL:', findQuery, [email]);

        db.query(findQuery, [email], async (err, results) => {
            if (err) {
                console.error("DB error on register check:", err);
                return res.status(500).json({ message: "Internal server error on check." });
            }
            console.log('Register check results:', results);

            if (results.length > 0) {
                 console.log('Registration failed: Email already exists:', email);
                return res.status(409).json({ message: "A patient with this email already exists." });
            }

            console.log('Hashing password...');
            const hashedPassword = await bcrypt.hash(password, 10);
            console.log('Password hashed.');

            // --- Ensure these column names match your 'patient' table ---
            // Using 'name', 'email', 'password', 'address', 'phone' based on previous context
            const createQuery = `
                INSERT INTO patient (name, email, password, address, phone)
                VALUES (?, ?, ?, ?, ?)
            `;
            const values = [name, email, hashedPassword, address, phone];
            console.log('Executing SQL:', createQuery, values);

            db.query(createQuery, values, (err, result) => {
                if (err) {
                    console.error("DB error on patient creation:", err);
                    return res.status(500).json({ message: "Could not register patient." });
                }
                console.log('Patient registered successfully for email:', email);
                res.status(201).json({ message: "Patient registered successfully!" });
            });
        });
    } catch (error) {
        console.error("Register process error:", error);
        res.status(500).json({ message: "An unexpected error occurred during registration." });
    }
});


// --- GET ALL APPOINTMENTS FOR A PATIENT ---
router.get('/appointments', (req, res) => {
    console.log('--- ENTERED GET /patient/appointments route ---');
    try {
        console.log('Authorization Header Received:', req.headers['authorization']);
        const authHeader = req.headers['authorization'];
        const token = authHeader?.split(' ')[1];
        console.log('Extracted Token:', token);

        if (!token) {
            console.log('Appointments fetch failed: No token provided.');
            return res.status(401).json({ message: 'No token provided.' });
        }

        console.log('Verifying token...');
        const decoded = jwt.verify(token, JWT_SECRET);
        const patientId = decoded.id; // Uses 'id' from JWT payload
        console.log('Token verified successfully. Patient ID:', patientId);

        // Ensure JOIN columns match table schemas
        // appointments table: patient_id, doctor_id
        // doctors table: id, name, specialization
        const sql = `
            SELECT
                a.appointment_date,
                a.description,
                a.status,
                d.name AS doctor_name,
                d.specialization AS specialisation
            FROM appointments a
            JOIN doctors d ON a.doctor_id = d.id  /* Join using doctors.id */
            WHERE a.patient_id = ? /* Filter using patient.id */
            ORDER BY a.appointment_date DESC
        `;
        console.log('Executing SQL:', sql, [patientId]);

        db.query(sql, [patientId], (err, results) => {
            if (err) {
                console.error("DB error fetching appointments:", err);
                return res.status(500).json({ message: "Internal server error." });
            }
            console.log('Appointments fetched successfully. Count:', results.length);
             // Adapt results for frontend expectations (splitting name, ensuring 'specialisation')
             const adaptedResults = results.map(appt => {
                 const nameParts = appt.doctor_name ? appt.doctor_name.split(' ') : ['Unknown', 'Doctor'];
                 return {
                     ...appt, // Keep existing fields like date, description, status
                     doctor_name: appt.doctor_name,
                     first_name: nameParts[0],
                     last_name: nameParts.slice(1).join(' ') || '',
                     specialisation: appt.specialisation // Make sure frontend uses this spelling
                 };
             });
            res.status(200).json(adaptedResults);
        });

    } catch (error) {
        console.error('Appointments fetch error:', error.message);
        if (error.name === 'JsonWebTokenError' || error.name === 'SyntaxError') {
             return res.status(401).json({ message: 'Invalid token format.' });
        } else if (error.name === 'TokenExpiredError') {
             return res.status(401).json({ message: 'Token has expired.' });
        } else {
            return res.status(500).json({ message: 'An unexpected error occurred.' });
        }
    }
});


// --- BOOK A NEW APPOINTMENT ---
router.post('/appointment', (req, res) => {
    console.log('--- ENTERED POST /patient/appointment route ---');
    try {
        console.log('Authorization Header Received:', req.headers['authorization']);
        const authHeader = req.headers['authorization'];
        const token = authHeader?.split(' ')[1];
        console.log('Extracted Token:', token);

        if (!token) {
            console.log('Appointment booking failed: No token provided.');
            return res.status(401).json({ message: 'No token provided.' });
        }

        console.log('Verifying token...');
        const decoded = jwt.verify(token, JWT_SECRET);
        const patientId = decoded.id; // Uses 'id' from JWT payload
        console.log('Token verified successfully. Patient ID:', patientId);

        const { doctor_id, appointment_date, description } = req.body;
        console.log('Booking data received:', req.body);

        if (!doctor_id || !appointment_date || !description) {
            console.log('Appointment booking failed: Missing required fields.');
            return res.status(400).json({ message: "Missing required fields." });
        }

        // Ensure column names match 'appointments' table
        // Assumes appointments table uses 'patient_id' and 'doctor_id'
        const sql = `
            INSERT INTO appointments (patient_id, doctor_id, appointment_date, description, status)
            VALUES (?, ?, ?, ?, ?)
        `;
        // Use 'Pending' or a value allowed by your ENUM/VARCHAR for status
        const values = [patientId, doctor_id, appointment_date, description, 'Pending']; 
        console.log('Executing SQL:', sql, values);

        db.query(sql, values, (err, result) => {
            if (err) {
                console.error("DB error booking appointment:", err);
                 // Send specific SQL error back for debugging if available
                return res.status(500).json({ message: `Error booking appointment: ${err.sqlMessage || err.message}` });
            }
            console.log('Appointment booked successfully. Result ID:', result.insertId);
            res.status(201).json({ message: "Appointment requested successfully!" });
        });

    } catch (error) {
        console.error('Appointment booking error:', error.message);
        if (error.name === 'JsonWebTokenError' || error.name === 'SyntaxError') {
             return res.status(401).json({ message: 'Invalid token format.' });
        } else if (error.name === 'TokenExpiredError') {
             return res.status(401).json({ message: 'Token has expired.' });
        } else {
            return res.status(500).json({ message: 'An unexpected error occurred.' });
        }
    }
});


module.exports = router;

