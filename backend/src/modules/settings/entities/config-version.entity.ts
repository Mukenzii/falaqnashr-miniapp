import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * `GET /app-config` uchun yagona versiya hisoblagichi (D7).
 * Jadvalda doimo bitta qator bo'ladi (`id = 1`) — hisoblagich global.
 */
@Entity('app_config_version')
export class ConfigVersion {
  @PrimaryColumn({ type: 'smallint' })
  id: number;

  @Column({ type: 'integer', default: 0 })
  version: number;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}

/** Hisoblagich qatorining doimiy identifikatori. */
export const CONFIG_VERSION_ROW_ID = 1;
