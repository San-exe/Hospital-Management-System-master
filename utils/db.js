const mysql = require('mysql');

// Direct MySQL connection without .env
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '#Sanskar54',  // your MySQL root password
    database: 'hospitalmanagementsystem'
});

// Connect to MySQL
db.connect((err) => {
    if (err) {
        console.error("❌ Error connecting to MySQL:", err);
        return;
    }
    console.log("✅ MySQL connected successfully.");
});

module.exports = db;
