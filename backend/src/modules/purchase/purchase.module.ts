import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { PromoCodesModule } from '@modules/promo-codes/promo-codes.module';
import { Purchase } from './purchase.entity';
import { PurchaseService } from './purchase.service';
import { PurchaseController } from './purchase.controller';

/**
 * Xarid moduli — bir martalik kitob sotib olish (PURCHASE modeli). To'lov
 * `PAYMENT_PROVIDER` (hozir mock) orqali. `hasPaid` AccessService'da ishlatiladi.
 */
@Module({
  imports: [PromoCodesModule, TypeOrmModule.forFeature([Purchase, Book])],
  controllers: [PurchaseController],
  providers: [PurchaseService],
  exports: [PurchaseService],
})
export class PurchaseModule {}
