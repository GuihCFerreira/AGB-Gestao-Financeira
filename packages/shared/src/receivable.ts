import { z } from "zod";
import { pastDateSchema } from "./date";
import { sumMoney, toCents } from "./money";
import { purchaseIdSchema } from "./purchase";
import {
  type TransactionCategory,
  transactionFormSchema,
  transactionIdSchema,
} from "./transaction";

/** Como o valor da conta é dividido entre as pessoas. */
export const ReceivableSplit = {
  EQUAL: "EQUAL",
  MANUAL: "MANUAL",
} as const;
export type ReceivableSplit =
  (typeof ReceivableSplit)[keyof typeof ReceivableSplit];

export const ReceivableStatus = {
  /** Ninguém pagou. */
  OPEN: "OPEN",
  /** Só parte das pessoas pagou. */
  PARTIAL: "PARTIAL",
  /** Todos pagaram, mas falta lançar no saldo real. */
  RECEIVED: "RECEIVED",
  /** Todos pagaram e tudo foi lançado. */
  SETTLED: "SETTLED",
} as const;
export type ReceivableStatus =
  (typeof ReceivableStatus)[keyof typeof ReceivableStatus];

/** O que a despesa vinculada é no banco. No cartão, vale a compra inteira. */
export const ReceivableExpenseType = {
  TRANSACTION: "TRANSACTION",
  PURCHASE: "PURCHASE",
} as const;
export type ReceivableExpenseType =
  (typeof ReceivableExpenseType)[keyof typeof ReceivableExpenseType];

const ROUNDING_STEP_CENTS = 5;
const MAX_EXCESS_CENTS = 25;

/** Valor por pessoa, arredondado para cima em múltiplos de R$ 0,05. */
export const getEqualShare = (total: number, peopleCount: number) =>
  (Math.ceil(toCents(total) / (peopleCount * ROUNDING_STEP_CENTS)) *
    ROUNDING_STEP_CENTS) /
  100;

interface SplitOptions {
  total: number;
  split: ReceivableSplit;
  /** Se também entro na divisão. Sem mim, os outros devolvem o valor inteiro. */
  includesMe?: boolean;
  /** Valor de cada pendente, sem contar a minha parte. O igual os ignora. */
  amounts: number[];
  /** Valores de quem já pagou, que não mudam mais. */
  paidAmounts?: number[];
}

/** Folga do arredondamento quando os outros devolvem o valor inteiro. */
const getToleranceCents = (peopleCount: number) =>
  peopleCount * ROUNDING_STEP_CENTS;

/** Se o que sobrou é só arredondamento, e não uma parte minha. */
export const isRoundingLeftover = (myShare: number, peopleCount: number) =>
  toCents(myShare) <= getToleranceCents(peopleCount);

/**
 * Divide o total: devolve o valor de cada pendente, a minha parte (o que sobra)
 * e, se a divisão não for possível, o motivo.
 */
export const splitReceivable = ({
  total,
  split,
  includesMe = true,
  amounts,
  paidAmounts = [],
}: SplitOptions): {
  amounts: number[];
  myShare: number;
  error: string | null;
} => {
  const isEqual = split === ReceivableSplit.EQUAL;
  const othersCount = amounts.length + paidAmounts.length;
  // Sem mim, quem falta pagar divide o que resta. Comigo, cada um deve a sua
  // fração do total, e a diferença fica na minha parte.
  const equalTotal = includesMe
    ? total
    : sumMoney([total, ...paidAmounts.map((amount) => -amount)]);
  const equalCount = includesMe ? othersCount + 1 : amounts.length;
  const share = getEqualShare(equalTotal, equalCount);
  const newAmounts = isEqual ? amounts.map(() => share) : amounts;
  const leftover = sumMoney([
    total,
    ...[...newAmounts, ...paidAmounts].map((amount) => -amount),
  ]);
  const hasExcess =
    isEqual &&
    toCents(share) * equalCount - toCents(equalTotal) > MAX_EXCESS_CENTS;
  // Sem mim, os outros podem devolver um pouco a mais, para todos pagarem igual.
  const minLeftoverCents = includesMe ? 0 : -getToleranceCents(othersCount);

  let error: string | null = null;
  if (hasExcess) {
    error =
      "Com o arredondamento, a soma das partes passa do total em mais de R$ 0,25. Ajuste os valores no modo manual.";
  } else if (
    toCents(leftover) < minLeftoverCents ||
    (isEqual && amounts.length > 0 && share <= 0)
  ) {
    error = "A soma dos valores dos outros passa do total.";
  }
  return { amounts: newAmounts, myShare: Math.max(0, leftover), error };
};

const { name: nameSchema, amount: amountSchema } = transactionFormSchema.shape;
const moneySchema = amountSchema.refine((amount) => toCents(amount) > 0, {
  error: "O valor deve ser positivo.",
});
const personNameSchema = z
  .string()
  .trim()
  .min(1, { error: "O nome é obrigatório." })
  .max(60, { error: "O nome deve ter no máximo 60 caracteres." });

export const receivableIdSchema = z.cuid();
export const receivablePersonIdSchema = z.cuid();

export const receivableFormSchema = z
  .object({
    name: nameSchema,
    /** Só é usado sem despesa vinculada. Com uma, o total vem dela. */
    totalAmount: z
      .number({ error: "O valor total é obrigatório." })
      .pipe(moneySchema)
      .nullable(),
    expense: z
      .discriminatedUnion("type", [
        z.object({
          type: z.literal(ReceivableExpenseType.TRANSACTION),
          id: transactionIdSchema,
        }),
        z.object({
          type: z.literal(ReceivableExpenseType.PURCHASE),
          id: purchaseIdSchema,
        }),
      ])
      .nullable(),
    split: z.enum(ReceivableSplit),
    /** Se também entro na divisão, ou se paguei só pelos outros. */
    includesMe: z.boolean(),
    /** Nome de quem é dono da conta. */
    myName: personNameSchema,
    /** Quem ainda não pagou. Os que já pagaram não mudam por aqui. */
    people: z
      .array(
        z.object({
          /** Só falta nas pessoas novas. */
          id: receivablePersonIdSchema.optional(),
          name: personNameSchema,
          /** Obrigatório na divisão manual. A igual calcula o valor. */
          amount: moneySchema.nullable(),
        }),
      )
      .max(50, { error: "A conta aceita no máximo 50 pessoas." }),
  })
  .superRefine(({ totalAmount, expense, split, people }, context) => {
    if (!expense && totalAmount === null) {
      context.addIssue({
        code: "custom",
        path: ["totalAmount"],
        message: "O valor total é obrigatório.",
      });
    }
    if (split === ReceivableSplit.EQUAL) return;
    for (const [index, { amount }] of people.entries()) {
      if (amount !== null) continue;
      context.addIssue({
        code: "custom",
        path: ["people", index, "amount"],
        message: "O valor é obrigatório.",
      });
    }
  });
export type ReceivableForm = z.infer<typeof receivableFormSchema>;

export const receivablePaymentSchema = z.object({
  date: pastDateSchema,
  /** Se o valor já vira um depósito, só desta pessoa. */
  deposit: z.boolean(),
});
export type ReceivablePayment = z.infer<typeof receivablePaymentSchema>;

/** Como os valores pagos e ainda não lançados viram depósitos. */
export const ReceivableDepositMode = {
  SINGLE: "SINGLE",
  PER_PERSON: "PER_PERSON",
} as const;
export type ReceivableDepositMode =
  (typeof ReceivableDepositMode)[keyof typeof ReceivableDepositMode];

export const receivableDepositSchema = z.object({
  mode: z.enum(ReceivableDepositMode),
});

/** O que fazer com a conta quando o valor da despesa vinculada muda. */
export const ReceivableUpdate = {
  /** Divide o novo total entre quem ainda não pagou. */
  RECALCULATE: "RECALCULATE",
  /** Mantém o que os outros devem. A diferença fica na minha parte. */
  KEEP: "KEEP",
} as const;
export type ReceivableUpdate =
  (typeof ReceivableUpdate)[keyof typeof ReceivableUpdate];

/** Vai na query das rotas que mudam uma despesa. */
export const receivableUpdateQuerySchema = z.object({
  receivableUpdate: z.enum(ReceivableUpdate).optional(),
});

export interface ReceivableImpactOption {
  myShare: number;
  people: {
    id: string;
    name: string;
    previousAmount: number;
    amount: number;
  }[];
  /** Por que não dá para escolher esta opção. */
  error: string | null;
}

/** Como cada escolha deixaria a conta depois que a despesa mudar de valor. */
export interface ReceivableImpact {
  id: string;
  name: string;
  previousTotal: number;
  total: number;
  previousMyShare: number;
  recalculate: ReceivableImpactOption;
  keep: ReceivableImpactOption;
}

/** Despesa vinculada ou que pode ser vinculada a uma conta. */
export interface ReceivableExpense {
  type: ReceivableExpenseType;
  id: string;
  name: string;
  /** Na compra parcelada, a soma das parcelas. */
  amount: number;
  category: TransactionCategory;
  date: string;
  installments: number;
}

export interface ReceivablePerson {
  id: string;
  name: string;
  amount: number;
  /** Dia do pagamento (`AAAA-MM-DD`), ou `null` enquanto está pendente. */
  paidOn: string | null;
  /** Depósito em que o valor foi lançado. */
  depositId: string | null;
}

/** Conta a receber como a API devolve em JSON. */
export interface Receivable {
  id: string;
  name: string;
  myName: string;
  split: ReceivableSplit;
  includesMe: boolean;
  status: ReceivableStatus;
  expense: ReceivableExpense | null;
  total: number;
  /** O que de fato sai do meu bolso. */
  myShare: number;
  othersTotal: number;
  /** Soma de quem já pagou, lançado ou não. */
  receivedTotal: number;
  pendingTotal: number;
  /** Pago e ainda fora do saldo real. */
  toDepositTotal: number;
  people: ReceivablePerson[];
}

/** Situação e totais de uma conta. */
export const summarizeReceivable = (
  total: number,
  people: Pick<ReceivablePerson, "amount" | "paidOn" | "depositId">[],
) => {
  const getSum = (items: typeof people) =>
    sumMoney(items.map(({ amount }) => amount));
  const paid = people.filter(({ paidOn }) => paidOn);
  const toDeposit = paid.filter(({ depositId }) => !depositId);
  const othersTotal = getSum(people);

  let status: ReceivableStatus = ReceivableStatus.PARTIAL;
  if (paid.length === 0) status = ReceivableStatus.OPEN;
  else if (paid.length === people.length) {
    status =
      toDeposit.length > 0
        ? ReceivableStatus.RECEIVED
        : ReceivableStatus.SETTLED;
  }
  return {
    status,
    total,
    // Sem mim, o arredondamento pode fazer os outros passarem do total.
    myShare: Math.max(0, sumMoney([total, -othersTotal])),
    othersTotal,
    receivedTotal: getSum(paid),
    pendingTotal: sumMoney([othersTotal, -getSum(paid)]),
    toDepositTotal: getSum(toDeposit),
  };
};
