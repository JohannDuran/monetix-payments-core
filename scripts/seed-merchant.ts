import { AppDataSource } from '../src/infrastructure/database/data-source';
import { AccountEntity } from '../src/infrastructure/database/entities/account.entity';
import { MerchantEntity } from '../src/infrastructure/database/entities/merchant.entity';
import {
  SEED_ACCOUNT_DATA,
  SEED_EXIT_CODES,
  SEED_MERCHANT_DATA,
  SEED_MESSAGES,
} from './seed-merchant.constants';

/**
 * Inserta de forma idempotente el comercio demo y su cuenta principal MXN en PostgreSQL.
 *
 * @returns Promesa resuelta cuando el comercio y su cuenta quedan verificados.
 */
async function seedDemoMerchant(): Promise<void> {
  await AppDataSource.initialize();

  try {
    await AppDataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(MerchantEntity)
        .values({
          id: SEED_MERCHANT_DATA.ID,
          code: SEED_MERCHANT_DATA.CODE,
          name: SEED_MERCHANT_DATA.NAME,
          currency: SEED_MERCHANT_DATA.CURRENCY,
          isActive: SEED_MERCHANT_DATA.IS_ACTIVE,
        })
        .orIgnore() //ON CONFLICT DO NOTHING
        .execute();

      await manager
        .createQueryBuilder()
        .insert()
        .into(AccountEntity)
        .values({
          id: SEED_ACCOUNT_DATA.ID,
          merchantId: SEED_MERCHANT_DATA.ID,
          code: SEED_ACCOUNT_DATA.CODE,
          name: SEED_ACCOUNT_DATA.NAME,
          currency: SEED_ACCOUNT_DATA.CURRENCY,
          availableCents: SEED_ACCOUNT_DATA.INITIAL_BALANCE_CENTS,
          pendingCents: SEED_ACCOUNT_DATA.INITIAL_BALANCE_CENTS,
        })
        .orIgnore() //ON CONFLICT DO NOTHING
        .execute();
    });

    console.info(
      `${SEED_MESSAGES.MERCHANT_READY}: ${SEED_MERCHANT_DATA.ID} (${SEED_MERCHANT_DATA.CODE})`,
    );
    console.info(
      `${SEED_MESSAGES.ACCOUNT_READY}: ${SEED_ACCOUNT_DATA.ID} (${SEED_ACCOUNT_DATA.CODE})`,
    );
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

void seedDemoMerchant()
  .then(() => {
    process.exit(SEED_EXIT_CODES.SUCCESS);
  })
  .catch((error: unknown) => {
    console.error(SEED_MESSAGES.SEED_FAILED, error);
    process.exit(SEED_EXIT_CODES.FAILURE);
  });
