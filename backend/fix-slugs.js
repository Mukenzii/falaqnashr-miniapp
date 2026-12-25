const { DataSource } = require('typeorm');
const path = require('path');

// Assuming dist is used
const AppDataSource = new DataSource({
  type: "postgres",
  host: "localhost",
  port: 5432,
  username: "postgres",
  password: process.env.PGPASSWORD,
  database: "falaq",
  entities: [],
});

async function run() {
  await AppDataSource.initialize();
  const books = await AppDataSource.query(`SELECT id, title FROM books WHERE slug IS NULL`);
  console.log(`Found ${books.length} books without slug`);
  
  for (const book of books) {
    const rawTitle = book.title.uz || book.title['uz-Cyrl'] || book.title.ru || book.title.en || 'book';
    let baseSlug = rawTitle
      .toLowerCase()
      .replace(/o'|g'/g, (m) => (m === "o'" ? 'o' : 'g'))
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    
    if (!baseSlug) baseSlug = 'book';

    let slug = baseSlug;
    let suffix = 1;
    while (true) {
      const existing = await AppDataSource.query(`SELECT id FROM books WHERE slug = $1`, [slug]);
      if (existing.length === 0) break;
      slug = `${baseSlug}-${suffix}`;
      suffix++;
    }
    
    await AppDataSource.query(`UPDATE books SET slug = $1 WHERE id = $2`, [slug, book.id]);
    console.log(`Updated ${book.id} -> ${slug}`);
  }
  await AppDataSource.destroy();
}
run();
