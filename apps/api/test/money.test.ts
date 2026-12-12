import assert from 'node:assert/strict';
import test from 'node:test';
import { extraCharge } from '../src/domain/money.ts';
import { rent } from '../src/domain/rules.ts';

test('centavos y tolerancia acumulada sin redondear por minuto',()=>{
  assert.equal(rent(33333,30),16667);
  assert.equal(rent(100,60),100);
  assert.equal(extraCharge(35000,5,5,30),0);
  assert.equal(extraCharge(35000,6,5,30),17500);
  assert.equal(extraCharge(35000,35,5,30),17500);
  assert.equal(extraCharge(35000,36,5,30),35000);
  assert.equal(extraCharge(35000,6,5,0),583);
});
