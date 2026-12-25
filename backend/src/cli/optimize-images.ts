import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DataSource } from 'typeorm';
import { StorageService } from '../storage/storage.service';
import sharp from 'sharp';

async function bootstrap() {
  console.log('Optimizatsiya skripti ishga tushdi...');
  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);
  const storage = app.get(StorageService);

  const tables = [
    { name: 'users', field: 'avatarUrl' },
    { name: 'books', field: 'coverUrl' },
    { name: 'banners', field: 'imageUrl' },
    { name: 'authors', field: 'photoUrl' },
    { name: 'categories', field: 'iconUrl' },
    { name: 'collections', field: 'coverUrl' },
  ];

  let totalOptimized = 0;

  for (const table of tables) {
    const rows = await dataSource.query(
      `SELECT id, "${table.field}" FROM "${table.name}" WHERE "${table.field}" IS NOT NULL AND "${table.field}" NOT LIKE '%.webp'`,
    );
    console.log(
      `[${table.name}] jadvalidan ${rows.length} ta optimizatsiya qilinmagan rasm topildi.`,
    );

    for (const row of rows) {
      try {
        const oldUrl = row[table.field];
        const oldKey = storage.keyFromUrl(oldUrl);

        if (!oldKey) {
          console.log(`⚠️ ${table.name} (${row.id}): Ommaviy R2 URL emas, o'tkazib yuborildi.`);
          continue;
        }

        const response = await fetch(oldUrl);
        if (!response.ok) {
          console.log(`❌ ${table.name} (${row.id}): Rasm yuklab olinmadi (404).`);
          continue;
        }

        const buffer = await response.arrayBuffer();

        const optimizedBuffer = await sharp(Buffer.from(buffer))
          .resize({ width: 1080, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();

        const newKey = `${table.name}/${row.id}-${Date.now()}.webp`;

        const newUrl = await storage.upload({
          key: newKey,
          body: optimizedBuffer,
          contentType: 'image/webp',
        });

        await dataSource.query(`UPDATE "${table.name}" SET "${table.field}" = $1 WHERE id = $2`, [
          newUrl,
          row.id,
        ]);

        await storage.delete(oldKey).catch(() => {});
        console.log(`✅ ${table.name} (${row.id}): Optimizatsiya qilindi va almashtirildi.`);
        totalOptimized++;
      } catch (e) {
        console.error(`❌ XATOLIK -> ${table.name} (${row.id}):`, e.message);
      }
    }
  }

  console.log(
    `\nJami ${totalOptimized} ta rasm muvaffaqiyatli WebP formatiga o'tkazildi va qisqartirildi!`,
  );
  await app.close();
}

bootstrap().catch(console.error);
