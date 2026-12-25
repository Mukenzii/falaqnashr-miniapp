SELECT COUNT(*), SUM(amount) FROM purchases WHERE status = 'PAID'; 
SELECT COUNT(*), SUM(p.price) FROM user_subscriptions s JOIN subscription_plans p ON p.id = s."planId" WHERE s.status IN ('ACTIVE', 'EXPIRED');
