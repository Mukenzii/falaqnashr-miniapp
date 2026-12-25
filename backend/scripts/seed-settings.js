require('dotenv').config();
const { Client } = require('pg');

const client = new Client({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function seed() {
  await client.connect();
  try {
    // 1. Create table if not exists (in case synchronize is false)
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        "key" character varying(50) NOT NULL PRIMARY KEY,
        "value" jsonb NOT NULL
      )
    `);

    // 2. Insert default contacts
    const value = {
      phones: ['+998 99 011 66 06', '+998 94 194 91 31'],
      socials: [
        {
          name: {
            uz: "Telegram orqali bog'lanish",
            "uz-Cyrl": "Телеграм орқали боғланиш",
            ru: "Связаться через Telegram",
            en: "Contact via Telegram"
          },
          link: 'https://t.me/falaq'
        },
        {
          name: {
            uz: "Instagram",
            "uz-Cyrl": "Инстаграм",
            ru: "Instagram",
            en: "Instagram"
          },
          link: 'https://instagram.com/falaq'
        }
      ]
    };
    
    // Always upsert to keep it up to date for this new format
    await client.query(`
      INSERT INTO settings ("key", "value") 
      VALUES ($1, $2) 
      ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"
    `, ['contacts', JSON.stringify(value)]);
    console.log('Contacts seeded successfully!');
  } catch (e) {
    console.error('Seed error:', e);
  } finally {
    await client.end();
  }
}

seed();
