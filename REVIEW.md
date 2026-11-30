# Revisión de código — PR del proveedor externo

Bloqueo este PR antes de mergear. Hay problemas legales de PCI-DSS bugs y demas que hay que revisar antes de poder seguir.

Dejo los comentarios por archivo en orden de impacto.

---

## `payments.service.ts`

### 1. Credencial de producción hardcodeada
Empezando por la credencial hardcodeada ACUIRER_KEY = 'sk_live...', de entrada toda llave o valor sencible debe ir en variable de entorno, no directo en el codigo ya que cualquier persona podria tener acceso a las llaves y es un riesgo de seguridad. es necesario rotar la llave, ya que quedó expuesta en el repo.

### 2. Se loguea, guarda y publica PAN el CVV y la llave del adquirente
Justamente en la linea this.logger.log('Nuevo cobro: ${JSON.stringify(dto)}') se esta imprimiento tal cual lo que llega del objeto de entrada dto, donde justamente vienen los campos antes mencionados y esto es una violación directa de PCI-DSS ya que se están mostrando campos sencibles en logs, cosa que podrian utilizar de mala forma y generaria multas al igual que el guardado de el dto el cual cuenta con estos mismos campos y se obsjerva en la linea de await this.repo.save({...dto...}); y de nuevo en la linea del payments para reintentos y el envio a kafka y en redis cosa que los datos senbcibles etan viviendo en los tres y no deberia existir en ninguno.

**Corrección:** ya que el servicio nunca debe recibir directamente los datos sensibles unicamente un cardToken el cual las vovedas de los procesadores de pago guardan, entonces el servicio debe recibir solo el cardToken y la informacion del cobro, se debe modificar el dto para que no reciba esos datos quitando del DTO el cardNumber y cvv, agregando withelist y forbidNonWhitelisted en true ambos esto para que el pipe valide que solo se permiten lo que está dentro de el dto y si hay algo que no está se rechaza la peticion con 400.

### 3. Dinero calculado con `parseFloat`
al ser un servicio financiero la exactitud es de mucha importancia, entonces esta prohibido manejar flotantes ya que eso generará errores de redondeo o calculos, por eso es obligatorio que los montos se manejen en centavos enteros (bigint) la 'n' al final del numero indica que es un bigint.

```ts
    const amountCents = BigInt(dto.amountCents); // 999n = $9.99
    // 3.5% = 350 / 10,000. El + 5_000n redondea al centavo más cercano
    const feeCents = (amountCents * 350n + 5_000n) / 10_000n; // 35n
    const totalCents = amountCents + feeCents;   // 1034n
```

### 4. Idempotencia incompleta en Redis
La llave no incluye `merchantId`: si dos comercios mandan la misma `Idempotency-Key`, uno puede ver o recibir el pago del otro y evidan mezclarse es obligatorio agregar el merchantId a la llave. al no haber un candado que impide que dos peticiones del mismo comercio con el mismo Idempotency-Key entren al mismo tiempo provoca cobros dobles, para eso hay que implementar el candado con `SET NX PX` en Redis Si Redis se reinicia, se pierde el registro y el reintento vuelve a cobrar, no se compara el hash del body (si cambia el monto con la misma llave devuelve el cobro anterior en lugar de `422`) y falta TTL en `redis.set`, así que Redis crece sin límite.

### 5. Sin timeout ni reverso en `acquirer.charge`
La llamada al adquirente no tiene timeout ni manejo de errores. Si el adquirente se queda colgado, la petición bloquea el servidor y puede dejar un cargo aprobado por el banco adquiriente sin reflejarlo en el sistema y la bdd. se debe agregar un timeout y si se corta la peticion se se hace reverso

### 6. Evento Kafka sin particionado
manda la entidad completa con datos de tarjeta, sin key ni eventId. Hay que mandar solo los campos necesarios


version corregida
```ts
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private repo: Repository<Payment>,
    private redis: Redis,
    private acquirer: AcquirerClient,
    private kafka: KafkaProducer,
    private config: ConfigService, // (1) la llave viene de config / Secrets Manager
    private reversalQueue: Queue,
  ) {}

  async create(dto: CreatePaymentDto, merchantId: string, idemKey: string) {
    // (2) Log solo con IDs, nunca el dto
    this.logger.log({ msg: 'Nuevo cobro', merchantId, idemKey });

    // (4) Llave con comercio + respuesta en caché
    const key = `idempotency:${merchantId}:${idemKey}`;
    const cached = await this.redis.get(key);
    if (cached) return JSON.parse(cached);

    // (4) Candado para peticiones simultáneas
    const lock = await this.redis.set(`${key}:lock`, '1', 'EX', 30, 'NX');
    if (lock !== 'OK') throw new ConflictException('Payment in progress'); // 409

    try {
      // (4) Respaldo en Postgres y comparar body
      const requestHash = hashBody(dto);
      const existing = await this.repo.findOne({ where: { merchantId, idempotencyKey: idemKey } });
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new UnprocessableEntityException('Idempotency-Key reused with different body'); // 422
        }
        return existing;
      }

      // (3) Dinero en centavos enteros con BigInt
      const amountCents = BigInt(dto.amountCents);
      const feeCents = (amountCents * 350n + 5_000n) / 10_000n; // 3.5% redondeado
      const totalCents = amountCents + feeCents;

      // (2) Guardar solo campos explícitos, sin ...dto ni datos de tarjeta
      const payment = await this.repo.save({
        merchantId,
        idempotencyKey: idemKey,
        requestHash,
        amountCents,
        feeCents,
        totalCents,
        currency: dto.currency,
        status: 'CREATED',
      });

      // (5) Cobro con timeout de 5 s
      try {
        const res = await this.acquirer.charge(
          {
            cardToken: dto.cardToken, // (2) solo token, nunca PAN/CVV
            amountCents: totalCents,
            key: this.config.get('ACQUIRER_KEY'), // (1)
          },
          { timeoutMs: 5_000 },
        );
        payment.status = res.approved ? 'APPROVED' : 'DECLINED';
      } catch (e) {
        // (5) No sabemos si cobró: marcar y encolar reverso
        payment.status = 'PENDING_REVERSAL';
        await this.reversalQueue.add('reverse', { paymentId: payment.id }, { jobId: payment.id });
      }
      await this.repo.save(payment);

      // (6) Evento explícito, sin tarjeta, ordenado por comercio
      await this.kafka.send('payment.status-changed', {
        key: merchantId,
        value: {
          eventId: `${payment.id}:${payment.status}`,
          paymentId: payment.id,
          merchantId,
          status: payment.status,
          amountCents: totalCents.toString(), // BigInt a texto para JSON
        },
      });

      // (4) Guardar respuesta con TTL de 24 h
      const response = { id: payment.id, status: payment.status, totalCents: totalCents.toString() };
      await this.redis.set(key, JSON.stringify(response), 'EX', 86_400);
      return response;
    } finally {
      // (4) Soltar el candado siempre
      await this.redis.del(`${key}:lock`);
    }
  }
}
```
---

## `settlement.consumer.ts`

### 7 el saldo del comercio puede estar mal si se aplica la suma sin revisr el estado de los pagos, que el comercio exista, si m es un null la aplicacion falla, no evita duplicados el comercio podria cobrar 2 o mas veces por el mismo pago.

### 8 El catch solo loguea el mensaje y en el finally siempre hace la confirmacion del mensaje, esto es un problema porque si por alguna razon algo falla y entra al catch, en el caso de no haber hecho el abono en el finally se confirma el mensaje y el comercio no recibira el pago. y por ultimio en offset: message.offset + 1, en kafka el offset es string y se debe convertir a numero para poder sumarle 1 confirmando el mensaje asi como está unicamente está concatenando.

```ts
async handle(message: KafkaMessage) {
  try {
    const evt = JSON.parse(message.value.toString());
    if (evt.status === 'APPROVED') { // (7) solo aprobados
      await this.withRetry(3, () => this.creditMerchant(evt)); // (8) reintenta
    }
  } catch (e) {
    await this.sendToDlq(message, e);// (8) no se pierde
  }
  await this.consumer.commitOffsets([// (8) offset como número 
    { ...message, offset: (BigInt(message.offset) + 1n).toString() },
  ]);
}

private creditMerchant(evt: PaymentEvent) {
  return this.dataSource.transaction(async (manager) => {  // (7) todo o nada
    const { raw } = await manager.createQueryBuilder()
      .insert().into(ProcessedEvent).values({ eventId: evt.eventId })
      .orIgnore().returning('event_id').execute();
    if (raw.length === 0) return;                          // (7) ya procesado

    const { affected } = await manager.increment(          // (7) suma en la BDD
      Merchant, { id: evt.merchantId }, 'balanceCents', evt.amountCents);
    if (!affected) throw new Error(`Merchant ${evt.merchantId} not found`);
  });
}
```