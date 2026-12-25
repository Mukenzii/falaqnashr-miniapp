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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { UserDto } from '@modules/users/dto/user-response.dto';
import { AdminAccountsService } from './admin-accounts.service';
import { CreateAdminDto, UpdateAdminDto } from './dto/admin-account.dto';

/** Admin akkauntlari boshqaruvi — faqat SUPER_ADMIN. */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.SUPER_ADMIN)
@Controller('admin/admins')
export class AdminAccountsController {
  constructor(private readonly accounts: AdminAccountsService) {}

  @ApiOperation({ summary: "Adminlar ro'yxati (SUPER_ADMIN)" })
  @ApiOkPaginated(UserDto)
  @Get()
  list(@Query() pagination: PaginationDto) {
    return this.accounts.list(pagination);
  }

  @ApiOperation({ summary: 'Yangi ADMIN yaratish (SUPER_ADMIN)' })
  @ApiOkData(UserDto)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateAdminDto) {
    return this.accounts.create(dto);
  }

  @ApiOperation({
    summary: "ADMIN'ni yangilash (SUPER_ADMIN)",
    description: "Ism/parol/holat. SUPER_ADMIN akkauntiga tegib bo'lmaydi.",
  })
  @ApiOkData(UserDto)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAdminDto) {
    return this.accounts.update(id, dto);
  }

  @ApiOperation({ summary: "ADMIN'ni o'chirish (SUPER_ADMIN, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.accounts.remove(id);
    return null;
  }
}
