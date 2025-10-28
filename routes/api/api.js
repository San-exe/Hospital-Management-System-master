const express = require('express');
const router = express.Router(); // Changed 'api' to 'router' for consistency
const db = require('../../utils/db'); // Adjust path if needed

// --- UPDATED DOCTORS ROUTE ---
router.get('/doctors', (req, res) => {
    // --- FIX APPLIED HERE (Using correct column names from screenshot) ---
    // Select 'id', 'name', and 'specialization'
    // Alias 'id' as 'doctor_id' for frontend compatibility
    // Alias 'specialization' as 'specialisation' for frontend compatibility
    const sql = "SELECT id as doctor_id, name, specialization as specialisation FROM doctors";
    // --- END FIX ---

    console.log("Executing SQL:", sql); // Log the query

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Error fetching doctors list:", err);
            // Send a proper error response
            return res.status(500).json({ message: "Error fetching doctor list from database." });
        }
        console.log("Doctors list fetched successfully:", results.length, "doctors found.");
        
        // --- ADAPT RESULTS FOR FRONTEND ---
        // The frontend expects doctor_id, first_name, last_name. We need to adapt the results.
        const adaptedResults = results.map(doctor => {
            // Split the single 'name' field into first/last if possible
            const nameParts = doctor.name ? doctor.name.split(' ') : ['Unknown', 'Doctor'];
            const firstName = nameParts[0];
            const lastName = nameParts.slice(1).join(' '); // Handle names with multiple parts
            
            return {
                doctor_id: doctor.doctor_id, // Use the aliased ID
                first_name: firstName,
                last_name: lastName || '', // Ensure last_name exists
                // Use the aliased specialization
                specialisation: doctor.specialisation 
            };
        });
        // ---------------------------------

        // Send the adapted results as JSON
        res.status(200).json(adaptedResults); 
    });
});

// --- PATIENTS ROUTE (with error handling & assuming 'id' and split name) ---
router.get('/patients', (req, res) => {
    // Assuming patient ID is 'id' and name needs splitting, adjust if your 'patient' table is different
    const sql = "SELECT id as patient_id, name, email, address, phone_no FROM patient"; 
     console.log("Executing SQL:", sql);

    db.query(sql, (err, results) => {
        if (err) {
             console.error("Error fetching patients list:", err);
             return res.status(500).json({ message: "Error fetching patient list from database." });
        }
         console.log("Patients list fetched successfully:", results.length, "patients found.");
         
         // Adapt patient names too if needed
         const adaptedPatients = results.map(patient => {
             const nameParts = patient.name ? patient.name.split(' ') : ['Unknown', 'Patient'];
             const firstName = nameParts[0];
             const lastName = nameParts.slice(1).join(' ');
             return {
                 patient_id: patient.patient_id,
                 first_name: firstName,
                 last_name: lastName || '',
                 email: patient.email,
                 address: patient.address,
                 phone_no: patient.phone_no
             };
         });

        res.status(200).json(adaptedPatients); // Send adapted results
    });
});


module.exports = router; // Export the router

