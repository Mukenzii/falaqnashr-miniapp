# Falaq Nashr — Gamification (o'yin elementlari)

> Ilovaning yangi versiyasida kitobxonlarni har kuni o'qishga undaydigan "o'yin qatlami" qanday ishlashi va uni admin paneldan qanday boshqarish mumkinligi haqida.

---

## 1. Umumiy g'oya

Ilovaning markazida **sincap maskot** va **yong'oq** turadi. Foydalanuvchi kitob o'qiydi yoki tinglaydi — buning uchun yong'oq yig'adi. Yong'oqlar bilan:

- **daraja** oshadi (Havaskor → Kitobxon → Bilimdon → Donishmand → Alloma);
- **nishonlar** ochiladi;
- **sovg'alar** olinadi;
- **reytingda** do'stlar va boshqa kitobxonlar bilan bellashadi.

Yong'oq **sarflanmaydi** — u do'kondagi pul emas, faqat yig'iladi va yangi bosqichlarni ochadi. Asosiy maqsad — kitob o'qish; o'yin faqat uning ustidagi yoqimli qo'shimcha.

---

## 2. Foydalanuvchi uchun qanday ishlaydi

### Yong'oq yig'ish
Foydalanuvchi quyidagi harakatlar uchun yong'oq oladi (raqamlar — boshlang'ich qiymatlar, admin o'zgartiradi):

| Harakat | Yong'oq |
|---|---|
| Har bir daqiqa o'qish yoki tinglash | +1 (kuniga ko'pi bilan 60) |
| Bobni tugatish | +5 |
| Kunlik maqsadni bajarish | +10 |
| Har 7 kunlik seriya | +30 |
| Kitobni oxirigacha o'qish | +50 |
| Kitobga sharh yozish | +15 |
| Iqtibos saqlash | +2 (kuniga ko'pi bilan 10 ta) |
| Do'stni taklif qilish | +50 |
| Yangi nishon olish | +20 |
| Obuna sotib olish | +100 |

Faqat **haqiqiy o'qish** hisoblanadi: kitobni ochib qo'yib ketgan yoki sahifalarni tez-tez varaqlab o'tgan foydalanuvchi yong'oq olmaydi.

### Kunlik maqsad va eslatma
- Foydalanuvchi kuniga qancha o'qishni tanlaydi: **5, 10, 20 yoki 30 daqiqa**.
- Maqsadni istalgan payt o'zgartirish mumkin — yangi maqsad **ertadan** boshlanadi.
- **Eslatma**: foydalanuvchi o'zi tanlagan vaqtda (masalan 21:00) "bugun hali o'qimadingiz" degan xabar keladi. Maqsad bajarilgan kuni eslatma kelmaydi.

### Seriya (ketma-ket kunlar)
- Har kuni maqsad bajarilsa, seriya bir kunga o'sadi ("🔥 7 kun").
- **Muzlatgich** — bir kun o'qiy olmasa, seriya yo'qolmasligi uchun. Har hafta 1 ta beriladi, ko'pi bilan 2 ta saqlanadi va o'tkazib yuborilgan kunda o'zi ishlaydi.
- **Seriya kalendari** — foydalanuvchi qaysi kunlari o'qigani, eng uzun seriyasi va oldingi seriyalarini oyma-oy ko'radi.

### Darajalar
| Daraja | Kerakli yong'oq | Nima ochiladi |
|---|---|---|
| Havaskor | 0 | Boshlang'ich avatar |
| Kitobxon | 300 | 2 ta yangi avatar |
| Bilimdon | 1 500 | Oltin profil ramkasi, avatarlar, sovg'a qutisi |
| Donishmand | 3 000 | Yangi avatarlar, maxsus nishon |
| Alloma | 15 000 | Maxsus avatar |

Daraja oshganda ekranda bayram oynasi chiqadi.

### Nishonlar
"7 kunlik seriya", "Birinchi kitob", "Tungi kitobxon", "Tinglovchi", "Marafonchi" kabi 12 ta nishon. Hali olinmaganlarida qancha qolgani ko'rinadi (masalan 3/5).

### Sovg'alar
- **Sovg'alar yo'li** — ma'lum miqdordagi yong'oqqa yetganda sovg'a ochiladi: sovg'a qutisi, bepul Gold sinovi, obunaga chegirma, bosma kitob, muallif imzoli kitob.
- **Seriya sovg'alari** — 7, 30 va 100 kunlik seriya uchun.
- **Sovg'a qutisi** — ochganda ichidan tasodifiy sovg'a chiqadi.

### Statistika, marafon va yil yakuni
- Hafta / oy / yil bo'yicha qancha o'qilgani — grafik bilan.
- **Yillik marafon** — yiliga 24 kitob o'qish.
- **Yil yakuni** — yil statistikasi chiroyli kartochkada, ijtimoiy tarmoqlarda ulashish mumkin.

### Reyting
- Do'stlar orasida haftalik, barcha kitobxonlar orasida oylik va yillik reyting.
- Reytingga faqat **o'qish va tinglash** uchun olingan yong'oqlar hisoblanadi — sharh, sovg'a yoki xarid uchun berilgan bonuslar hisoblanmaydi. Shu sababli reyting adolatli bo'ladi.
- Oy va yil g'oliblariga sovrinlar beriladi.
- Foydalanuvchi xohlasa, reytingda ismini yashirishi mumkin.

---

## 3. Admin paneldan nimalarni boshqarish mumkin

Ilovada gamification bo'yicha **hech bir raqam yoki matn qattiq yozilmagan** — hammasini admin paneldan ilovani yangilamasdan o'zgartirish mumkin. O'zgarish foydalanuvchilarga darhol yetib boradi.

### Yoqish va o'chirish
- Gamification'ni **butunlay** yoqish yoki o'chirish.
- Alohida qismlarni o'chirish: masalan reytingni, sovg'alarni yoki yil yakunini vaqtincha yashirish.

### Yong'oq qoidalari
- Har bir harakat uchun **nechta yong'oq** berilishini o'zgartirish (masalan sharh uchun 15 emas, 20).
- Kunlik limitlarni o'zgartirish (masalan kuniga ko'pi bilan 60 daqiqa hisoblanadi).
- Biror harakat uchun yong'oq berishni **to'xtatish** yoki yangisini yoqish.
- Qaysi yong'oqlar **reytingga kirishini** belgilash.

### Kunlik maqsad
- Maqsad variantlarini **qo'shish, olib tashlash yoki o'zgartirish** (masalan 45 daqiqalik variant qo'shish).
- Variantlarning nomi va izohi.
- Yangi foydalanuvchi uchun standart variant.
- Maqsad bajarilganda beriladigan yong'oq.
- Eslatmaning standart vaqti.

### Seriya va muzlatgich
- Haftada nechta muzlatgich berilishi va ko'pi bilan nechta saqlanishi.
- Kun qachon tugashi (hozir tungi 03:00).
- Seriya sovg'alari (7, 30, 100 kun) — qo'shish, olib tashlash, o'zgartirish.

### Darajalar
- Darajalarni **qo'shish yoki olib tashlash**, nomini o'zgartirish.
- Har daraja uchun kerakli yong'oq miqdori.
- Har darajada nima ochilishi (avatar, ramka, sovg'a qutisi).

### Nishonlar
- Yangi nishon **qo'shish**, keraksizini o'chirish.
- Nishon nomi, rasmi, rangi.
- Nishon sharti (masalan "10 ta kitob o'qish", "30 kunlik seriya", "5 ta audiokitob").
- Nishon uchun beriladigan yong'oq.

### Sovg'alar
- Sovg'alar yo'lidagi bosqichlarni **qo'shish yoki olib tashlash** va qaysi yong'oq miqdorida ochilishini belgilash.
- Sovg'a turlari: bepul obuna sinovi, chegirma, jismoniy sovg'a (bosma kitob va h.k.).
- **Sovg'a qutisi** ichida nimalar chiqishi va qaysi biri qanchalik tez-tez tushishi.
- Jismoniy sovg'alarni yetkazib berishni kuzatish.

### Avatarlar
- Yangi avatar rasmlarini **qo'shish** yoki olib tashlash.
- Har bir avatar qaysi darajada ochilishi.

### Yillik marafon va yil yakuni
- Marafon maqsadi (hozir 24 kitob) va uni yoqish/o'chirish.
- Yil yakuni qachondan qachongacha ko'rinishi.

### Reyting va sovrinlar
- Reyting turlarini yoqish/o'chirish (do'stlar, oylik, yillik).
- Har oy va har yil uchun **sovrinlarni** belgilash (masalan 1-o'rin — 1 yillik Gold obuna).
- Reyting qoidalari matni.
- G'oliblarni **sovrin berishdan oldin tekshirish va tasdiqlash** (aldov bo'lmaganiga ishonch hosil qilish).

### Do'stlarni taklif qilish
- Taklif uchun beriladigan yong'oq va sharti (masalan do'st kamida 10 daqiqa o'qishi kerak).

### Foydalanuvchilar bilan ishlash
- Muayyan foydalanuvchining yong'oq, daraja va tarixini ko'rish.
- Yong'oqni qo'lda **qo'shish yoki ayirish** (sababini yozib).
- Qoidabuzar foydalanuvchini reytingdan chetlatish.

### Matnlar
- Bayram oynalari va maskot gaplarining matnini o'zbek, rus va ingliz tilida o'zgartirish.

---

## 4. Hozirgi holat

- ✅ Ilovadagi barcha gamification ekranlari tayyor va telefonda sinab ko'rilgan (Yutuqlar, kunlik maqsad, seriya kalendari, darajalar, nishonlar, sovg'alar, reyting, yil yakuni).
- 🟡 Hozir ilovada **namuna raqamlar** ko'rsatilmoqda (masalan "1 240 yong'oq", "7 kun seriya") — bu dizaynni ko'rsatish uchun.
- ⏳ Haqiqiy hisob-kitob (yong'oq, seriya, reyting) va admin panel backend tomonidan tayyorlanmoqda. Ular tayyor bo'lgach, ilova avtomatik haqiqiy ma'lumotlarni ko'rsata boshlaydi.
- Mavjud foydalanuvchilar uchun hamma **noldan** boshlanadi.
