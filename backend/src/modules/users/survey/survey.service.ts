import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SettingsService } from '@modules/settings/settings.service';
import { RegionsService } from '@modules/settings/regions.service';
import { parseSurvey } from '@modules/settings/survey';
import { User } from '../entities/user.entity';
import { SubmitSurveyDto } from '../dto/submit-survey.dto';
import { UsersService } from '../users.service';
import { isPlausibleBirthYear } from './survey.rules';

/**
 * Ro'yxatdan keyingi so'rovnoma (B12, taqdimot 3.7).
 *
 * Alohida servis: `UsersService` profil CRUD'i, bu esa sozlamaga
 * qarab tekshiriladigan marketing javoblari.
 */
@Injectable()
export class SurveyService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly settings: SettingsService,
    private readonly regions: RegionsService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Javoblarni saqlaydi va so'rovnomani "o'tilgan" deb belgilaydi.
   *
   * Faqat **yuborilgan** maydonlar yoziladi: bo'sh tana — o'tkazib
   * yuborish (`surveyCompletedAt` qo'yiladi, javoblar o'zgarmaydi).
   * Qayta yuborish mumkin — profil sahifasidan tahrirlash shu.
   *
   * Kodlar ro'yxatga qarab tekshiriladi (`regions` naqshi): noma'lum
   * yoki ro'yxatdan chiqarilgan kod `400` — aks holda hisobotda
   * hech qaysi variantga tushmaydigan "yetim" javob qolardi.
   */
  async submit(userId: string, dto: SubmitSurveyDto): Promise<User> {
    const user = await this.usersService.findById(userId);
    // `null` — "javob bermadi", `undefined` bilan bir xil: forma
    // to'ldirilmagan savolni `null` bilan yuborsa, butun so'rovnoma
    // `400` bilan yiqilib, qayta-qayta chiqib turardi.
    const { birthYear, gender, regionCode, heardFrom } = dto;

    if (birthYear != null && !isPlausibleBirthYear(birthYear)) {
      throw new BadRequestException('survey.invalid_birth_year');
    }
    // Saqlangan qiymat qayta yuborilsa ro'yxat tekshirilmaydi: variant
    // keyin yashirilgan bo'lsa ham odam boshqa javobini tahrirlay olsin
    // (forma eski javobni oldindan to'ldirib yuboradi).
    if (
      regionCode != null &&
      regionCode !== user.regionCode &&
      !(await this.regions.findSelectable(regionCode))
    ) {
      throw new BadRequestException('auth.unknown_region');
    }
    if (
      heardFrom != null &&
      heardFrom !== user.heardFrom &&
      !(await this.isSelectableHeardFrom(heardFrom))
    ) {
      throw new BadRequestException('survey.unknown_heard_from');
    }

    const changes: Partial<User> = { surveyCompletedAt: new Date() };
    if (birthYear != null) changes.birthYear = birthYear;
    if (gender != null) changes.gender = gender;
    if (regionCode != null) changes.regionCode = regionCode;
    if (heardFrom != null) changes.heardFrom = heardFrom;

    await this.users.update({ id: userId }, changes);
    return Object.assign(user, changes);
  }

  private async isSelectableHeardFrom(code: string): Promise<boolean> {
    const survey = parseSurvey(await this.settings.get('survey'));
    return survey.heardFromOptions.some((option) => option.code === code && option.isActive);
  }
}
