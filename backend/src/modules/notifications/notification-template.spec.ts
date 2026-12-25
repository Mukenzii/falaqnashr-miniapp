import { render } from './notification-template.service';

describe('render', () => {
  it("o'zgaruvchilarni almashtiradi", () => {
    expect(render('Yangi daraja: {level}!', { level: 'Alloma' })).toBe('Yangi daraja: Alloma!');
    expect(render('{a} va {b}', { a: 1, b: 2 })).toBe('1 va 2');
  });

  it("noma'lum o'zgaruvchi o'z holicha qoladi", () => {
    // Bo'sh satr qo'ysak "Yangi daraja: !" kabi buzuq matn
    // chiqar va sabab ko'rinmasdi.
    expect(render('Yangi daraja: {level}!', {})).toBe('Yangi daraja: {level}!');
  });

  it("bir xil o'zgaruvchi bir necha marta ishlatiladi", () => {
    expect(render('falaq://book/{id}/listen va /book/{id}', { id: 'b1' })).toBe(
      'falaq://book/b1/listen va /book/b1',
    );
  });

  it('prototip zanjiridagi nom almashtirilmaydi', () => {
    // `key in vars` bo'lsa `{constructor}` matnga
    // `function Object() { [native code] }` ni qo'yardi.
    expect(render('{constructor} va {toString}', {})).toBe('{constructor} va {toString}');
  });

  it('qiymat ichidagi {x} qayta almashtirilmaydi', () => {
    expect(render('Kitob: {bookTitle}', { bookTitle: '{secret}' })).toBe('Kitob: {secret}');
  });

  it("o'zgaruvchisiz matnga tegmaydi", () => {
    expect(render('Oddiy matn', { a: 1 })).toBe('Oddiy matn');
  });
});
