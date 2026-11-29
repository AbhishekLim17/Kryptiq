import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePassword, masterPasswordProblem } from './generator.js';
import { parseCsv, readPasswordCsv } from './importCsv.js';
import { strength, securityIssues } from './strength.js';
import { domainOf, tileColor } from './groups.js';
import { tidy, luhnOk, cardNetwork, fieldErrors, subtitle } from './types.js';

test('password strength', () => {
  for (const pw of ['password', 'Password1', '123456789', 'qwerty123', 'aaaaaaaaaaaa', 'Rahul2024!']) assert.equal(strength(pw).label, 'Weak', pw);
  assert.ok(strength('Tr0ub4dor&3').level <= 3);
  assert.ok(strength(generatePassword({ length: 20 })).level >= 3);
  assert.equal(strength('river-candle-orbit-mango').label, 'Very strong');
  assert.equal(strength('').label, 'None');
});

test('security issues: weak and reused, notes ignored', () => {
  const issues = securityIssues([
    { id: 1, title: 'a', password: 'password' },
    { id: 2, title: 'b', password: 'Xk9#mQ2$vL7!pR4z' },
    { id: 3, title: 'c', password: 'Xk9#mQ2$vL7!pR4z' },
    { id: 4, title: 'd', password: 'Zq8@wE3^nB6*tY1u' },
    { id: 5, title: 'n', type: 'note', password: '' },
  ]);
  assert.deepEqual(issues.map((i) => [i.entry.id, i.reasons]), [[1, ['Weak password']], [2, ['Password used on 2 sites']], [3, ['Password used on 2 sites']]]);
});

test('security issues: easy and reused PINs', () => {
  const issues = securityIssues([
    { id: 'hdfc', type: 'bank', mpin: '4821', upiPin: '4821', atmPin: '1234' }, // same PIN twice in one bank is not "reuse"
    { id: 'sbi', type: 'bank', mpin: '7395' },
    { id: 'card', type: 'card', pin: '7395', cvv: '123' }, // CVV is not checked
    { id: 'axis', type: 'bank', upiPin: '1990' },
    { id: 'ok', type: 'bank', mpin: '5038' },
  ]);
  assert.deepEqual(issues.map((i) => [i.entry.id, i.reasons]), [
    ['hdfc', ['Easy-to-guess PIN']],
    ['sbi', ['Same PIN as another bank or card']],
    ['card', ['Same PIN as another bank or card']],
    ['axis', ['Easy-to-guess PIN']],
  ]);
});

test('bank and card fields', () => {
  assert.equal(tidy('card', '4111111111111111'), '4111 1111 1111 1111');
  assert.equal(tidy('expiry', '0829'), '08/29');
  assert.equal(tidy('pin', '12a34567'), '123456');
  assert.equal(tidy('pin', '12345', 4), '1234');
  assert.equal(tidy('caps', 'hdfc0001234'), 'HDFC0001234');
  assert.ok(luhnOk('4111 1111 1111 1111'));
  assert.ok(!luhnOk('4111 1111 1111 1112'));
  assert.equal(cardNetwork('4111'), 'Visa');
  assert.equal(cardNetwork('5500'), 'Mastercard');
  assert.equal(cardNetwork('6521'), 'RuPay');
  assert.equal(cardNetwork('3782'), 'Amex');
  assert.deepEqual(fieldErrors('card', { number: '4111 1111 1111 1112', expiry: '13/29', cvv: '12' }), {
    number: 'That doesn\'t look like a card number. Check for a typo.', expiry: 'Use MM/YY, like 08/29.', cvv: 'A CVV has 3 or 4 digits.',
  });
  assert.deepEqual(fieldErrors('bank', { ifsc: 'HDFC0001234', mpin: '482' }), { mpin: 'A PIN has 4 to 6 digits.' });
  assert.equal(subtitle({ type: 'bank', account: '50100123456789', username: 'C123' }), 'A/c •••• 6789 · ID C123');
  assert.equal(subtitle({ type: 'card', number: '4111 1111 1111 1111', expiry: '08/29' }), 'Visa · •••• 1111 · 08/29');
});

test('domain and tile colour', () => {
  assert.equal(domainOf('https://www.GitHub.com/login'), 'github.com');
  assert.equal(domainOf('netflix.com'), 'netflix.com');
  assert.equal(domainOf(''), '');
  assert.equal(tileColor('github.com'), tileColor('github.com'));
});

test('generated passwords have the asked length and every chosen kind of character', () => {
  for (let i = 0; i < 200; i++) {
    const pw = generatePassword({ length: 16 });
    assert.equal(pw.length, 16);
    assert.match(pw, /[a-z]/); assert.match(pw, /[A-Z]/); assert.match(pw, /[2-9]/); assert.match(pw, /[!@#$%^&*\-_=+?]/);
  }
  assert.match(generatePassword({ length: 30, digits: false, symbols: false }), /^[a-zA-Z]{30}$/);
  assert.equal(generatePassword({ length: 1 }).length, 4); // never shorter than one of each kind
  assert.notEqual(generatePassword(), generatePassword());
});

test('master password rule', () => {
  assert.ok(masterPasswordProblem('short'));
  assert.ok(masterPasswordProblem('aaaaaaaaaaaaaaa'));
  assert.ok(masterPasswordProblem('123456789012'));
  assert.equal(masterPasswordProblem('river-candle-orbit-mango'), '');
});

test('CSV: quotes, commas, line breaks, BOM, CRLF', () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","he said ""hi""\nbye"\r\n\r\n'), [['a', 'b'], ['x, y', 'he said "hi"\nbye']]);
});

test('Chrome export', () => {
  const csv = 'name,url,username,password,note\n'
    + 'accounts.google.com,https://accounts.google.com/signin,me@gmail.com,"p,ss""1",\n'
    + ',https://www.netflix.com/login,me,pw2,family plan\n'
    + 'empty.com,https://empty.com,me,,\n';
  const { entries, skipped } = readPasswordCsv(csv);
  assert.equal(skipped, 1);
  assert.deepEqual(entries[0], { title: 'accounts.google.com', url: 'https://accounts.google.com/signin', username: 'me@gmail.com', password: 'p,ss"1', notes: '' });
  assert.equal(entries[1].title, 'netflix.com');
  assert.equal(entries[1].notes, 'family plan');
});

test('Bitwarden export, and a file that is not a password export', () => {
  const csv = 'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n,,login,Bank,,,,https://bank.in,u1,secret,\n';
  assert.deepEqual(readPasswordCsv(csv).entries[0], { title: 'Bank', url: 'https://bank.in', username: 'u1', password: 'secret', notes: '' });
  assert.throws(() => readPasswordCsv('date,amount\n1,2\n'), /no "password" column/);
});
