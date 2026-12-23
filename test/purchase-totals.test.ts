import { Prisma } from '../src/generated/prisma/client';
import { checkPurchaseTotals } from '../src/purchases/purchase-totals';

const decimal = (value: string) => new Prisma.Decimal(value);

const item = (quantity: string, unitPrice: string, totalPrice: string) => ({
  quantity: decimal(quantity),
  unitPrice: decimal(unitPrice),
  totalPrice: decimal(totalPrice),
});

function check({
  total,
  discount = '0',
  addition = '0',
  items = [],
  payments = [],
}: {
  total: string;
  discount?: string;
  addition?: string;
  items?: ReturnType<typeof item>[];
  payments?: string[];
}) {
  return checkPurchaseTotals({
    totalAmount: decimal(total),
    discountAmount: decimal(discount),
    additionAmount: decimal(addition),
    items: items.map((data, index) => ({ ...data, position: index + 1 })),
    payments: payments.map((amount) => ({ amount: decimal(amount) })),
  });
}

describe('checkPurchaseTotals', () => {
  it('sem itens nem pagamentos, não avisa nada', () => {
    expect(check({ total: '250.90' })).toEqual([]);
  });

  it('aceita soma dos itens − desconto + acréscimo igual ao total', () => {
    expect(
      check({
        total: '28.50',
        discount: '3.00',
        addition: '1.50',
        items: [item('2', '10.00', '20.00'), item('1', '10.00', '10.00')],
        payments: ['20.00', '8.50'],
      }),
    ).toEqual([]);
  });

  it('soma centavos sem erro de ponto flutuante', () => {
    expect(
      check({
        total: '0.30',
        items: [item('1', '0.10', '0.10'), item('1', '0.20', '0.20')],
      }),
    ).toEqual([]);
  });

  // 0,437 × 32,90 = 14,3773
  it.each(['14.37', '14.38', '14.39'])(
    'aceita 1 centavo de diferença no item: %s',
    (total) => {
      expect(check({ total, items: [item('0.437', '32.90', total)] })).toEqual(
        [],
      );
    },
  );

  it('avisa qual item diverge em mais de 1 centavo', () => {
    expect(
      check({
        total: '15.40',
        items: [item('1', '1.00', '1.00'), item('0.437', '32.90', '14.40')],
      }),
    ).toEqual([
      expect.objectContaining({
        code: 'ITEM_TOTAL_MISMATCH',
        position: 2,
        calculated: '14.38',
        informed: '14.40',
      }),
    ]);
  });

  it('avisa quando os itens não somam o total, mesmo por 1 centavo', () => {
    expect(
      check({ total: '20.01', items: [item('2', '10.00', '20.00')] }),
    ).toEqual([
      expect.objectContaining({
        code: 'ITEMS_TOTAL_MISMATCH',
        calculated: '20.00',
        informed: '20.01',
      }),
    ]);
  });

  it('avisa quando os pagamentos não somam o total', () => {
    expect(check({ total: '20.00', payments: ['5.00', '10.00'] })).toEqual([
      expect.objectContaining({
        code: 'PAYMENTS_TOTAL_MISMATCH',
        calculated: '15.00',
        informed: '20.00',
      }),
    ]);
  });
});
