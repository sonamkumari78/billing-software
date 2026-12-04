const { Sequelize } = require('sequelize');
require('dotenv').config();

// Create the connection using values from .env
const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    dialect: 'mysql',   // uses mysql2 inside
    logging: false,     // don't print every SQL query
        dialectOptions:
      process.env.DB_SSL === 'true'
        ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } // TiDB Cloud (secure TLS)
        : { allowPublicKeyRetrieval: true },                            // local MySQL 8 on this laptop
  }
);

module.exports = sequelize;
