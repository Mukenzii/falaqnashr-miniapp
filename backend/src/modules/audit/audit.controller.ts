import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { AuditService } from './audit.service';
import { AuditLogFilterDto } from './dto/audit-log-filter.dto';

@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.SUPER_ADMIN)
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @ApiOperation({
    summary: 'Audit jurnali',
    description: "O'zgarmas jurnal: kim, qachon, nimani o'zgartirdi. Faqat SUPER_ADMIN.",
  })
  @Get()
  @ResponseMessage('common.ok')
  async list(@Query() filter: AuditLogFilterDto) {
    return this.auditService.paginate(filter);
  }
}
