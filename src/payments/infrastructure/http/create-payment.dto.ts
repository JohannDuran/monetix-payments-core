import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, IsUUID, Length, MaxLength, Min } from 'class-validator';
import { PAYMENTS_DTO_RULES } from './payments-http.constants';

export class CreatePaymentDto {
  @ApiProperty({
    description: 'UUID del comercio registrado y activo en PostgreSQL.',
    example: '22222222-2222-4222-8222-222222222222',
    format: 'uuid',
  })
  @IsUUID()
  merchantId!: string;

  /** Monto del cobro en centavos enteros (ej. 25000 = $250.00 MXN). Nunca punto flotante. */
  @ApiProperty({
    description:
      'Monto del cobro en centavos enteros positivos (ej. 25000 = $250.00 MXN). Prohibido enviar punto decimal.',
    example: 25000,
    minimum: PAYMENTS_DTO_RULES.MIN_AMOUNT_CENTS,
    type: 'integer',
  })
  @IsInt()
  @Min(PAYMENTS_DTO_RULES.MIN_AMOUNT_CENTS)
  amount!: number;

  @ApiProperty({
    description: 'Moneda ISO-4217 soportada (3 letras mayúsculas).',
    example: 'MXN',
    enum: ['MXN', 'USD'],
  })
  @IsString()
  @Length(PAYMENTS_DTO_RULES.CURRENCY_LENGTH, PAYMENTS_DTO_RULES.CURRENCY_LENGTH)
  currency!: string;

  @ApiProperty({
    description: 'Referencia única de orden del comercio.',
    example: 'ORD-DEMO-001',
    maxLength: PAYMENTS_DTO_RULES.MAX_REFERENCE_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PAYMENTS_DTO_RULES.MAX_REFERENCE_LENGTH)
  reference!: string;

  /** Token opaco de tarjeta (`tok_...`); nunca enviar número de tarjeta ni datos SAD. */
  @ApiProperty({
    description:
      'Token opaco de tarjeta con prefijo tok_. Nunca enviar números de tarjeta reales (PCI-DSS v4.0.1).',
    example: 'tok_visa_sandbox_4242',
    maxLength: PAYMENTS_DTO_RULES.MAX_CARD_TOKEN_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PAYMENTS_DTO_RULES.MAX_CARD_TOKEN_LENGTH)
  cardToken!: string;
}
