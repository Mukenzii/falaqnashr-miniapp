import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { MAX_IMAGE_BYTES } from '@storage';
import { CollectionsService } from './collections.service';
import { CreateCollectionDto } from './dto/create-collection.dto';
import { UpdateCollectionDto } from './dto/update-collection.dto';
import { CollectionDto } from './dto/collection.dto';

@ApiTags('collections')
@Controller('collections')
export class CollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  @ApiOperation({ summary: "Kolleksiyalar ro'yxati (ommaviy, qidiruv bilan)" })
  @ApiOkPaginated(CollectionDto)
  @Public()
  @Get()
  list(@Query() pagination: PaginationDto) {
    return this.collectionsService.findPublicCollections(pagination);
  }

  @ApiOperation({ summary: 'Bitta kolleksiya' })
  @ApiOkData(CollectionDto)
  @Public()
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.collectionsService.findById(id);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Kolleksiya qo'shish (admin)" })
  @ApiOkData(CollectionDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateCollectionDto) {
    return this.collectionsService.create(dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kolleksiyani yangilash (admin)' })
  @ApiOkData(CollectionDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCollectionDto) {
    return this.collectionsService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kolleksiya muqovasini yuklash (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(CollectionDto, { description: 'Muqova yuklangan kolleksiya' })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/cover')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  uploadCover(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.collectionsService.setCover(id, file);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Kolleksiyani o'chirish (admin, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.collectionsService.remove(id);
    return null;
  }
}
