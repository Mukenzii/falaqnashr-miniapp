import { sanitizeSvg } from './svg-sanitizer';

describe('sanitizeSvg', () => {
  /** Namunaga doim bitta `<path>` qo'shiladi: tozalashdan keyin chizadigan
   *  element qolmasa sanitizer `null` qaytaradi, bu esa alohida sinaladi. */
  const svg = (inner: string, attrs = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${attrs}>` +
    `${inner}<path d="M0 0"/></svg>`;

  it('foydali mazmunni saqlaydi', () => {
    const out = sanitizeSvg(svg('<path d="M4 4h16v16H4z" fill="#f00"/>'));

    expect(out).toContain('<path');
    expect(out).toContain('fill="#f00"');
    expect(out).toContain('viewBox="0 0 24 24"');
  });

  describe('olib tashlaydi', () => {
    it.each([
      ['script', '<script>alert(1)</script><path d="M0 0"/>', 'alert'],
      [
        'foreignObject',
        '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml">x</body></foreignObject>',
        'foreignObject',
      ],
      ['iframe', '<iframe src="https://evil.test"/>', 'iframe'],
      ['animate', '<animate attributeName="href" to="javascript:alert(1)"/>', 'animate'],
      ['use tashqi havola bilan', '<use href="https://evil.test/x.svg#a"/>', 'evil.test'],
    ])('%s', (_name, inner, forbidden) => {
      expect(sanitizeSvg(svg(inner))).not.toContain(forbidden);
    });

    it('on* hodisalarini', () => {
      const out = sanitizeSvg(svg('<rect width="10" height="10" onload="alert(1)"/>'));

      expect(out).not.toContain('onload');
      expect(out).toContain('<rect');
    });

    it('ildiz elementidagi hodisani ham', () => {
      expect(sanitizeSvg(svg('<path d="M0 0"/>', ' onload="alert(1)"'))).not.toContain('onload');
    });

    it('javascript: havolasini', () => {
      const out = sanitizeSvg(svg('<a href="javascript:alert(1)"><text>x</text></a>'));

      expect(out).not.toContain('javascript:');
    });

    it('xavfli CSS ni (style atributi va <style> elementi)', () => {
      expect(sanitizeSvg(svg('<rect style="fill:url(https://evil.test/x)"/>'))).not.toContain(
        'evil.test',
      );
      expect(
        sanitizeSvg(svg('<style>@import url(https://evil.test/x.css);</style>')),
      ).not.toContain('evil.test');
    });

    it("kodlangan teg bilan yashirib bo'lmaydi (parser bilan ishlaydi)", () => {
      const out = sanitizeSvg(svg('<path d="M0 0"/>&lt;script&gt;alert(1)&lt;/script&gt;'));

      // Matn sifatida qolishi mumkin, lekin tegga aylanmaydi.
      expect(out).not.toMatch(/<script/i);
    });
  });

  describe("namespace prefiksi bilan aylanib o'tib bo'lmaydi", () => {
    // Security review (2026-10-23) topgan ikki bypass — qora ro'yxat xom teg
    // nomi bo'yicha ishlagani uchun <s:script> o'tib ketardi.
    const ns = (inner: string) =>
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg" ' +
      'xmlns:xl="http://www.w3.org/1999/xlink">' +
      inner +
      '<path d="M0 0"/></svg>';

    it.each([
      ['prefiksli script', '<s:script>alert(document.domain)</s:script>', 'alert'],
      [
        'prefiksli foreignObject',
        '<s:foreignObject><s:script>alert(1)</s:script></s:foreignObject>',
        'alert',
      ],
      [
        'prefiksli animate',
        '<s:animate attributeName="href" to="javascript:alert(1)"/>',
        'javascript:',
      ],
      ['katta harfli script', '<SCRIPT>alert(1)</SCRIPT>', 'alert'],
      ['prefiksli xlink href', '<use xl:href="javascript:alert(1)"/>', 'javascript:'],
      ['prefiksli tashqi use', '<use xl:href="https://evil.test/x.svg#a"/>', 'evil.test'],
      ['prefiksli hodisa', '<rect xl:onload="alert(1)"/>', 'onload'],
    ])('%s', (_name, inner, forbidden) => {
      expect(sanitizeSvg(ns(inner))).not.toContain(forbidden);
    });

    it("oq ro'yxatda yo'q element o'chiriladi (image, a, discard)", () => {
      const out = sanitizeSvg(
        svg('<image href="#x"/><a href="#y"><rect/></a><discard begin="1s"/>'),
      );

      expect(out).not.toContain('<image');
      expect(out).not.toContain('<a ');
      expect(out).not.toContain('discard');
      expect(out).toContain('<path');
    });
  });

  describe('rad etadi', () => {
    it.each([
      ["SVG bo'lmagan XML", '<html><body>salom</body></html>'],
      ['HTML ildizi ichida yashirilgan svg', '<html><body><svg/></body></html>'],
      ['oddiy matn', 'bu rasm emas'],
      ["bo'sh fayl", ''],
    ])('%s', (_name, source) => {
      expect(sanitizeSvg(source)).toBeNull();
    });
  });

  it('prefiksli ildiz qabul qilinadi, lekin ichi baribir tozalanadi', () => {
    // `<x:svg>` — brauzer uchun haqiqiy SVG (prefiks SVG fazosiga bog'langan),
    // shuning uchun rad etilmaydi; ichidagi skript esa oq ro'yxatdan o'tmaydi.
    const out = sanitizeSvg(
      '<x:svg xmlns:x="http://www.w3.org/2000/svg"><x:script>alert(1)</x:script><x:path d="M0 0"/></x:svg>',
    );

    expect(out).not.toBeNull();
    expect(out).not.toContain('alert');
    expect(out).toContain('path');
  });

  it('tozalashdan keyin chizadigan element qolmasa rad etiladi', () => {
    // Figma/Illustrator ichiga rastr joylab eksport qilsa shunday bo'ladi —
    // admin 200 va bo'm-bo'sh rasmga havola olib qolmasin.
    const out = sanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AAAA"/></svg>',
    );

    expect(out).toBeNull();
  });

  it('taqdimot atributidagi tashqi url() ham olib tashlanadi', () => {
    const out = sanitizeSvg(
      svg('<rect fill="url(https://evil.test/x)" filter="url(https://evil.test/f)" width="4"/>'),
    );

    expect(out).not.toContain('evil.test');
    expect(out).toContain('<rect');
  });

  it('ichki url(#id) taqdimot atributida saqlanadi', () => {
    expect(sanitizeSvg(svg('<rect fill="url(#g)" width="4"/>'))).toContain('url(#g)');
  });

  it('DOCTYPE olib tashlanadi, qolgani buzilmaydi', () => {
    const out = sanitizeSvg(
      '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
    );

    expect(out).not.toContain('DOCTYPE');
    expect(out).toContain('<path');
  });

  it('ichki havola (#id) saqlanadi — gradient va mask shunga tayanadi', () => {
    const out = sanitizeSvg(
      svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/>'),
    );

    expect(out).toContain('href="#g"');
    expect(out).toContain('url(#g)');
  });
});
