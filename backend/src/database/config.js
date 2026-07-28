require('dotenv').config();

const base = {
  username: process.env.DB_USER || 'nexus',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'nexus_identity',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  dialect: 'mysql',
  define: { underscored: true, timestamps: true },
};

module.exports = {
  development: base,
  test: { ...base, database: `${base.database}_test` },
  production: base,
};
