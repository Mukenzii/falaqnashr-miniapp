import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MAX_IMAGE_BYTES } from '@storage';
import { ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { SubscriptionsService } from './subscriptions.service';
import { CreatePlanDto, PlanDto, UpdatePlanDto } from './dto/subscription-plan.dto';

@ApiTags('subscription-plans')
@ApiBearerAuth('access-token')
@Controller('subscription-plans')
export class SubscriptionPlansController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @ApiOperation({ summary: "Tariflar ro'yxati (admin, barchasi)" })
  @ApiOkData(PlanDto, { isArray: true })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get()
  list() {
    return this.subscriptions.findAll({
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  @ApiOperation({ summary: 'Bitta tarif (admin)' })
  @ApiOkData(PlanDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.subscriptions.findById(id);
  }

  @ApiOperation({ summary: "Tarif qo'shish (admin)" })
  @ApiOkData(PlanDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreatePlanDto) {
    return this.subscriptions.create(dto);
  }

  @ApiOperation({ summary: 'Tarifni yangilash (admin)' })
  @ApiOkData(PlanDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePlanDto) {
    return this.subscriptions.update(id, dto);
  }

  @ApiOperation({ summary: 'Tarif ikonkasini yuklash (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(PlanDto, { description: 'Ikonka yuklangan tarif' })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/icon')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  uploadIcon(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.subscriptions.setIcon(id, file);
  }

  @ApiOperation({ summary: "Tarifni o'chirish (admin, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.subscriptions.remove(id);
    return null;
  }
}
