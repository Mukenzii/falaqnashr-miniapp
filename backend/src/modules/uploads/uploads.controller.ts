import { Body, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { UploadsService } from './uploads.service';
import { UploadResponseDto } from './dto/upload-response.dto';
import { MAX_UPLOAD_BYTES, UPLOAD_FOLDER_NAMES } from './upload-folder';

@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @ApiOperation({
    summary: 'Admin rasmini yuklash',
    description:
      "Nishon, avatar, daraja, sovg'a va shu kabi rasmlar. Javobdagi URL doimiy " +
      'va ochiq — hujjatga faqat shu URL yoziladi.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        folder: { type: 'string', enum: UPLOAD_FOLDER_NAMES },
      },
      required: ['file'],
    },
  })
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  @ResponseMessage('common.ok')
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body('folder') folder?: string,
  ): Promise<UploadResponseDto> {
    return this.uploadsService.upload(file, folder);
  }
}
