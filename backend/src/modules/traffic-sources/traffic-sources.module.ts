import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '@modules/audit/audit.module';
import { PromoCode } from '@modules/promo-codes/promo-code.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { User } from '@modules/users/entities/user.entity';
import { AdminTrafficSourcesController } from './admin-traffic-sources.controller';
import { TrafficSource } from './traffic-source.entity';
import { TrafficSourcesController } from './traffic-sources.controller';
import { TrafficSourcesService } from './traffic-sources.service';

/**
 * Trafik manbalari (`commerce-notifications-support.md` §11).
 *
 * Promokod moduli emas, **repository** olinadi (promokod moduli ham
 * shu yo'lni tutadi): kerak bo'lgani bitta `findOne`, service esa
 * butun bog'liqlik daraxtini olib kelardi.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([TrafficSource, User, Purchase, UserSubscription, PromoCode]),
  ],
  controllers: [AdminTrafficSourcesController, TrafficSourcesController],
  providers: [TrafficSourcesService],
  exports: [TrafficSourcesService],
})
export class TrafficSourcesModule {}
