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
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CategoryDto } from './dto/category.dto';

@ApiTags('categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @ApiOperation({ summary: "Kategoriyalar ro'yxati (ommaviy, qidiruv bilan)" })
  @ApiOkPaginated(CategoryDto)
  @Public()
  @Get()
  list(@Query() pagination: PaginationDto) {
    return this.categoriesService.findPublicCategories(pagination);
  }

  @ApiOperation({ summary: 'Bitta kategoriya' })
  @ApiOkData(CategoryDto)
  @Public()
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoriesService.findById(id);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Kategoriya qo'shish (admin)" })
  @ApiOkData(CategoryDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kategoriyani yangilash (admin)' })
  @ApiOkData(CategoryDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
    return this.categoriesService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kategoriya ikonkasini yuklash (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(CategoryDto, { description: 'Ikonka yuklangan kategoriya' })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/icon')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  uploadIcon(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.categoriesService.setIcon(id, file);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Kategoriyani o'chirish (admin, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.categoriesService.remove(id);
    return null;
  }
}
