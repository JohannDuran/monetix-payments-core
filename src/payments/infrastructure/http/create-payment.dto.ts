import { IsInt, IsNotEmpty, IsString, IsUUID, Length, MaxLength, Min } from 'class-validator';
import { PAYMENTS_DTO_RULES } from './payments-http.constants';

export class CreatePaymentDto {
  @IsUUID()
  merchantId!: string;

  /** Monto del cobro en centavos enteros (ej. 25000 = $250.00 MXN). Nunca punto flotante. */
  @IsInt()
  @Min(PAYMENTS_DTO_RULES.MIN_AMOUNT_CENTS)
  amount!: number;

  @IsString()
  @Length(PAYMENTS_DTO_RULES.CURRENCY_LENGTH, PAYMENTS_DTO_RULES.CURRENCY_LENGTH)
  currency!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(PAYMENTS_DTO_RULES.MAX_REFERENCE_LENGTH)
  reference!: string;

  /** Token opaco de tarjeta (`tok_...`); nunca enviar número de tarjeta ni datos SAD. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(PAYMENTS_DTO_RULES.MAX_CARD_TOKEN_LENGTH)
  cardToken!: string;
}
