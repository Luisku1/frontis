import assert from 'node:assert/strict';
import test from 'node:test';
import { cents, decimal, pesos, quote, splitCents } from './money.ts';

test('la estimación de renta redondea una vez al terminar el intervalo', () => {
  assert.equal(quote(20001, 30), 10001);
  assert.equal(quote(20001, 60), 20001);
  assert.equal(quote(20001, 90), 30002);
});

test('la calculadora reparte cada centavo y mantiene el orden', () => {
  assert.deepEqual(splitCents(35000, 3), [{ count: 2, amount: 11667 }, { count: 1, amount: 11666 }]);
  assert.deepEqual(splitCents(1, 4), [{ count: 1, amount: 1 }, { count: 3, amount: 0 }]);
  assert.deepEqual(splitCents(0, 1), [{ count: 1, amount: 0 }]);
  for (const total of [0, 10, 100, 12345, 35000, 9999999]) {
    for (let players = 1; players <= 50; players++) {
      const groups = splitCents(total, players);
      assert.equal(groups.reduce((sum, g) => sum + g.amount * g.count, 0), total);
      assert.equal(groups.reduce((sum, g) => sum + g.count, 0), players);
    }
  }
});

test('la calculadora rechaza participantes e importes inválidos', () => {
  for (const value of [-1, 1.2, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => splitCents(100, value), RangeError);
    assert.throws(() => splitCents(value, 2), RangeError);
  }
  assert.throws(() => splitCents(100, 0), RangeError);
});

test('captura y presentación exacta de MXN en centavos', () => {
  assert.equal(cents('12,1'), 1210);
  assert.equal(cents('29.99'), 2999);
  assert.equal(pesos(-100001), '-$1,000.01');
  assert.equal(pesos(-1), '-$0.01');
  for (const value of [0, 1, 101, 999999, Number.MAX_SAFE_INTEGER]) {
    assert.equal(cents(decimal(value)), value);
  }
  for (const value of ['', '-10', '.10', '1E2', '5.006', '90071992547409.92']) {
    assert.throws(() => cents(value));
  }
});
