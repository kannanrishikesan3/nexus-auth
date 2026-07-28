import { Sequelize } from 'sequelize';
import { env } from './env';

export const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'mysql',
  logging: env.nodeEnv === 'development' ? console.debug : false,
  define: {
    // underscored:true alone maps camelCase attributes (createdAt) to snake_case columns
    // (created_at). Passing createdAt/updatedAt as strings here — a mistake worth flagging —
    // does something different: it renames the JS-side ATTRIBUTE itself to that string, which
    // left every model's `.createdAt`/`.updatedAt` undefined at runtime. Don't reintroduce those.
    underscored: true,
    timestamps: true,
  },
  pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
});
