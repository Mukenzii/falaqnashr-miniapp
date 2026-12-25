import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Role } from '@common/enums';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { User } from '@modules/users/entities/user.entity';
import { TokenService } from '@modules/auth/token.service';
import { CreateAdminDto, UpdateAdminDto } from './dto/admin-account.dto';

const BCRYPT_ROUNDS = 10;

/**
 * Admin akkauntlari boshqaruvi (faqat SUPER_ADMIN).
 * - SUPER_ADMIN ilova ishga tushganda env'dagi kredensiallar bilan seed
 *   qilinadi (mavjud bo'lsa o'tkazib yuboriladi — parol har boot'da yozilmaydi).
 * - ADMIN akkauntlari shu xizmat orqali CRUD qilinadi; SUPER_ADMIN'ga tegib
 *   bo'lmaydi (faqat seed orqali).
 */
@Injectable()
export class AdminAccountsService implements OnModuleInit {
  private readonly logger = new Logger(AdminAccountsService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tokenService: TokenService,
    private readonly config: ConfigService,
  ) {}

  /** SUPER_ADMIN seed (idempotent). Env to'liq bo'lmasa — ogohlantirish bilan o'tadi. */
  async onModuleInit(): Promise<void> {
    const email = this.config.get<string>('superAdmin.email');
    const password = this.config.get<string>('superAdmin.password');
    if (!email || !password) {
      this.logger.warn(
        "SUPER_ADMIN_EMAIL/SUPER_ADMIN_PASSWORD berilmagan — super admin seed o'tkazildi.",
      );
      return;
    }

    const existing = await this.userRepo.findOne({
      where: { role: Role.SUPER_ADMIN },
      withDeleted: true,
    });
    if (existing) {
      return; // allaqachon bor — parolni har boot'da qayta yozmaymiz
    }

    await this.userRepo.save(
      this.userRepo.create({
        email: email.toLowerCase(),
        passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
        fullName: 'Super Admin',
        role: Role.SUPER_ADMIN,
        isActive: true,
      }),
    );
    this.logger.log(`SUPER_ADMIN yaratildi: ${email}`);
  }

  /** Adminlar ro'yxati (ADMIN + SUPER_ADMIN ko'rinadi, sahifalangan). */
  async list(pagination: PaginationDto): Promise<PaginatedResult<User>> {
    const [admins, total] = await this.userRepo.findAndCount({
      where: { role: In([Role.ADMIN, Role.SUPER_ADMIN]) },
      order: { createdAt: 'ASC' },
      skip: pagination.skip,
      take: pagination.limit,
    });
    return new PaginatedResult(admins, total, pagination.page, pagination.limit);
  }

  /** Yangi ADMIN yaratish (email unikal bo'lishi shart). */
  async create(dto: CreateAdminDto): Promise<User> {
    const taken = await this.userRepo.findOne({
      where: { email: dto.email.toLowerCase() },
      withDeleted: true,
    });
    if (taken) {
      throw new BadRequestException('admin.email_taken');
    }
    const saved = await this.userRepo.save(
      this.userRepo.create({
        email: dto.email.toLowerCase(),
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        fullName: dto.fullName,
        role: Role.ADMIN,
        isActive: dto.isActive ?? true,
      }),
    );
    return this.sanitize(saved);
  }

  /** ADMIN'ni yangilash (ism/parol/holat). SUPER_ADMIN'ga tegib bo'lmaydi. */
  async update(id: string, dto: UpdateAdminDto): Promise<User> {
    const admin = await this.requireAdmin(id);
    if (dto.fullName !== undefined) admin.fullName = dto.fullName;
    if (dto.isActive !== undefined) admin.isActive = dto.isActive;
    if (dto.password !== undefined) {
      admin.passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    }
    const saved = await this.userRepo.save(admin);

    // Bloklash yoki parol almashtirish — refresh (revokeAll) va mavjud access
    // token (denyUser) darhol bekor qilinadi.
    if (dto.isActive === false || dto.password !== undefined) {
      await this.tokenService.revokeAll(admin.id);
      await this.tokenService.denyUser(admin.id);
    }
    return this.sanitize(saved);
  }

  /** ADMIN'ni o'chirish (soft-delete — tarix saqlanadi, kira olmaydi). */
  async remove(id: string): Promise<void> {
    const admin = await this.requireAdmin(id);
    admin.isActive = false;
    await this.userRepo.save(admin);
    await this.userRepo.softDelete(admin.id);
    await this.tokenService.revokeAll(admin.id);
    await this.tokenService.denyUser(admin.id);
  }

  /** Faqat ADMIN rolidagi akkauntni qaytaradi (SUPER_ADMIN himoyalangan). */
  private async requireAdmin(id: string): Promise<User> {
    const admin = await this.userRepo.findOne({ where: { id } });
    if (!admin || admin.role !== Role.ADMIN) {
      throw new NotFoundException('admin.not_found');
    }
    return admin;
  }

  /** Javobdan parol hash'ini olib tashlaydi (save'dan keyin xotirada qoladi). */
  private sanitize(user: User): User {
    const { passwordHash, ...safe } = user;
    return safe as User;
  }
}
