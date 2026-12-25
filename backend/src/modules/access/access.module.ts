import { Module } from '@nestjs/common';
import { PurchaseModule } from '@modules/purchase/purchase.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { UsersModule } from '@modules/users/users.module';
import { AccessService } from './access.service';

/**
 * Kirish qatlami — xarid va obunani birlashtirib `canAccess` beradi.
 * Licensing/delivery moduli shu yerga tayanadi.
 */
@Module({
  imports: [PurchaseModule, SubscriptionsModule, UsersModule],
  providers: [AccessService],
  exports: [AccessService],
})
export class AccessModule {}
