const { Sequelize } = require('sequelize');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });

console.log("DB CONFIG:", { host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, name: process.env.DB_NAME });

const sequelize = new Sequelize(
  process.env.DB_NAME || 'travel_management', 
  process.env.DB_USER || 'root', 
  process.env.DB_PASS || process.env.DB_PASSWORD || '', 
  {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    dialect: 'mysql',
    logging: false,
    pool: {
      max: 10,
      min: 1,
      acquire: 30000,
      idle: 30000
    },
    dialectOptions: (process.env.DB_SSL === 'true' || (process.env.DB_HOST && process.env.DB_HOST !== '127.0.0.1' && process.env.DB_HOST !== 'localhost')) ? {
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true' ? true : false
      }
    } : {
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000
    }
  }
);

module.exports = sequelize;