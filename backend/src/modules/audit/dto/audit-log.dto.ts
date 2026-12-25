import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@common/enums';
import { AuditLog } from '../audit-log.entity';

/** Amalni bajargan admin — moderation.md §6.1 dagi to'rt maydon. */
export class AuditActorDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional() fullName: string | null;
  @ApiPropertyOptional() email: string | null;
  @ApiProperty({ enum: Role }) role: Role;
}

/**
 * Audit yozuvining tashqi ko'rinishi.
 *
 * Aktor `User` entity'si xom holda qaytarilmaydi: jurnalni o'qish uchun
 * telefon raqami, `googleId`/`appleId` va qolgan profil maydonlari kerak emas.
 */
export class AuditLogDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional({ type: AuditActorDto, nullable: true })
  actor: AuditActorDto | null;
  @ApiProperty() action: string;
  @ApiProperty() entityType: string;
  @ApiProperty() entityId: string;
  @ApiPropertyOptional() entityLabel: string | null;
  @ApiPropertyOptional() before: any;
  @ApiPropertyOptional() after: any;
  @ApiPropertyOptional() reason: string | null;
  @ApiPropertyOptional() ip: string | null;
  @ApiPropertyOptional() userAgent: string | null;
  @ApiProperty() createdAt: Date;

  static from(log: AuditLog): AuditLogDto {
    return {
      id: log.id,
      actor: log.actor
        ? {
            id: log.actor.id,
            fullName: log.actor.fullName,
            email: log.actor.email,
            role: log.actor.role,
          }
        : null,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      entityLabel: log.entityLabel,
      before: log.before,
      after: log.after,
      reason: log.reason,
      ip: log.ip,
      userAgent: log.userAgent,
      createdAt: log.createdAt,
    };
  }
}
