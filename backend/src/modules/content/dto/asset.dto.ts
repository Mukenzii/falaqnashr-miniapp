import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LocalizedText, LocalizedTextDto } from '@common/localization';
import { AssetKind } from '../asset-kind.enum';
import { AssetStatus } from '../asset-status.enum';
import { EncryptedAsset } from '../encrypted-asset.entity';
import { AssetConversionInfo } from '../docx/conversion.types';

/** Asset holati (admin javobi) — maxfiy kalitlar chiqarilmaydi. */
export class AssetDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: AssetKind })
  kind: AssetKind;

  @ApiProperty({ enum: AssetStatus })
  status: AssetStatus;

  @ApiProperty({ description: 'Bob/qism tartibi (audio); bitta faylда 0', example: 0 })
  order: number;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true, description: 'Bob nomi (audio)' })
  title: LocalizedText | null;

  @ApiPropertyOptional({ nullable: true, description: 'Bob davomiyligi, sekund (audio)' })
  durationSeconds: number | null;

  @ApiPropertyOptional()
  mime: string | null;

  @ApiPropertyOptional({ description: 'Fayl hajmi, bayt' })
  sizeBytes: number | null;

  @ApiProperty({ description: 'Preview pullik qilinganmi (free → paid)' })
  previewLocked: boolean;

  @ApiPropertyOptional({ description: "Xato sababi (status FAILED bo'lsa)" })
  processingError: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "Word (DOC/DOCX) dan avtomat EPUB'ga o'girilgan bo'lsa — natija: asl MIME/hajm, " +
      'boblar soni, tanilmagan Word uslublari (unrecognisedStyles), ogohlantirishlar.',
    example: {
      sourceMime: 'application/msword',
      sourceSizeBytes: 426496,
      chapters: 29,
      images: 0,
      unrecognisedStyles: ['Footnote Characters'],
      warnings: [],
      convertedAt: '2026-09-24T03:17:00.000Z',
    },
  })
  conversion: AssetConversionInfo | null;

  static from(asset: EncryptedAsset): AssetDto {
    const dto = new AssetDto();
    dto.id = asset.id;
    dto.kind = asset.kind;
    dto.status = asset.status;
    dto.order = asset.order;
    dto.title = asset.title;
    dto.durationSeconds = asset.durationSeconds;
    dto.mime = asset.mime;
    dto.sizeBytes = asset.sizeBytes === null ? null : Number(asset.sizeBytes);
    dto.previewLocked = asset.previewLocked;
    dto.processingError = asset.processingError;
    dto.conversion = asset.conversion ?? null;
    return dto;
  }
}

/** Presigned yuklash javobi. */
export class UploadUrlDto {
  @ApiProperty({ description: 'Yangi/yangilangan asset id' })
  assetId: string;

  @ApiProperty({ description: "Faylni shu URL'ga PUT qiling (qisqa muddatli)" })
  uploadUrl: string;

  @ApiProperty({ description: 'URL amal qilish muddati, sekund' })
  expiresIn: number;
}

/** Bepul preview delivery javobi (ilova kalit bilan ochib o'ynaydi). */
export class PreviewDeliveryDto {
  @ApiProperty({ description: 'Shifrlangan preview faylga signed GET URL' })
  url: string;

  @ApiProperty({ description: 'AES-256-CTR kalit (DEK), base64' })
  key: string;

  @ApiProperty({ description: 'Kontent IV, hex' })
  iv: string;

  @ApiProperty({ example: 'aes-256-ctr' })
  algo: string;

  @ApiPropertyOptional({
    description: 'Asl fayl MIME turi (deshifrlangach) — masalan audio/mpeg, application/pdf',
    example: 'application/pdf',
  })
  mime: string | null;

  @ApiProperty({ description: 'URL amal qilish muddati, sekund' })
  expiresIn: number;
}
