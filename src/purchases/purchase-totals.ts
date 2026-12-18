import { Prisma } from '../generated/prisma/client';

type Decimal = Prisma.Decimal;

// Os caixas arredondam de formas diferentes: 0,437 kg a R$ 32,90 dá 14,3773,
// cobrado como 14,37 ou 14,38 (RN-019).
const ITEM_TOLERANCE = new Prisma.Decimal('0.01');

interface PurchaseAmounts {
  totalAmount: Decimal;
  discountAmount: Decimal;
  additionAmount: Decimal;
  items: {
    position: number;
    quantity: Decimal;
    unitPrice: Decimal;
    totalPrice: Decimal;
  }[];
  payments: { amount: Decimal }[];
}

export interface PurchaseWarning {
  code:
    'ITEM_TOTAL_MISMATCH' | 'ITEMS_TOTAL_MISMATCH' | 'PAYMENTS_TOTAL_MISMATCH';
  message: string;
  // Valor calculado pelo sistema e valor informado.
  calculated: string;
  informed: string;
  // Só em ITEM_TOTAL_MISMATCH: qual item diverge.
  position?: number;
}

const sum = (values: Decimal[]) =>
  values.reduce((total, value) => total.plus(value), new Prisma.Decimal(0));

// Confere os valores de uma compra. Divergência é aviso, não erro: vale sempre
// o que está na nota. Sem itens ou sem pagamentos, não há o que conferir.
export function checkPurchaseTotals({
  totalAmount,
  discountAmount,
  additionAmount,
  items,
  payments,
}: PurchaseAmounts): PurchaseWarning[] {
  const warnings: PurchaseWarning[] = [];

  for (const { position, quantity, unitPrice, totalPrice } of items) {
    const calculated = quantity
      .times(unitPrice)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    if (calculated.minus(totalPrice).abs().greaterThan(ITEM_TOLERANCE)) {
      warnings.push({
        code: 'ITEM_TOTAL_MISMATCH',
        message: `O total do item ${position} é diferente de quantidade × preço.`,
        calculated: calculated.toFixed(2),
        informed: totalPrice.toFixed(2),
        position,
      });
    }
  }

  if (items.length > 0) {
    const calculated = sum(items.map((item) => item.totalPrice))
      .minus(discountAmount)
      .plus(additionAmount);

    if (!calculated.equals(totalAmount)) {
      warnings.push({
        code: 'ITEMS_TOTAL_MISMATCH',
        message:
          'A soma dos itens, com desconto e acréscimo, é diferente do total da nota.',
        calculated: calculated.toFixed(2),
        informed: totalAmount.toFixed(2),
      });
    }
  }

  if (payments.length > 0) {
    const calculated = sum(payments.map((payment) => payment.amount));

    if (!calculated.equals(totalAmount)) {
      warnings.push({
        code: 'PAYMENTS_TOTAL_MISMATCH',
        message: 'A soma dos pagamentos é diferente do total da nota.',
        calculated: calculated.toFixed(2),
        informed: totalAmount.toFixed(2),
      });
    }
  }

  return warnings;
}
