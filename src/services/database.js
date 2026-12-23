const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

if (process.env.NODE_ENV === 'production') {
  const requiredVariables = [
    'MYSQL_HOST',
    'MYSQL_PORT',
    'MYSQL_USER',
    'MYSQL_PASSWORD',
    'MYSQL_DATABASE'
  ];
  const missingVariables = requiredVariables.filter(name => !process.env[name]);
  if (missingVariables.length) {
    throw new Error(`Faltan variables de entorno de MySQL: ${missingVariables.join(', ')}.`);
  }
}

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'mercado_liebre',
  waitForConnections: true,
  connectionLimit: 10,
  timezone: 'Z'
});

async function initializeDatabase() {
  const schemaPath = path.join(__dirname, '../data/schema.sql');
  const statements = fs.readFileSync(schemaPath, 'utf8')
    .split(';')
    .map(statement => statement.trim())
    .filter(Boolean);
  for (const statement of statements) {
    await pool.query(statement);
  }
}

async function closeDatabase() {
  await pool.end();
}

module.exports = { pool, initializeDatabase, closeDatabase };
