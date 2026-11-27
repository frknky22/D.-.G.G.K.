---
name: viral-animasyon
description: Bir fikirden (ör. "kaygı hakkında 30 sn animasyon") yapay zekâ video modeli ve video kredisi kullanmadan dikey (1080x1920) viral animasyon MP4'ü üretir. Senaryoyu hook kurallarıyla yazar, karakteri ve sahneleri kodla (HTML canvas) çizer, kare kare render edip MP4'e çevirir ve 3 viral kuralı otomatik denetler. Kullanıcı Reels/TikTok/Shorts animasyonu, "animasyon üret", "video yap", "kaygı hakkında 30 sn" gibi bir istekte bulunduğunda kullan.
---

# Viral Animasyon Skill'i

Kullanıcı yalnızca **fikrini** yazar; senaryo, karakter, sahneler ve render senin işin.
Hiçbir yapay zekâ video modeli kullanılmaz: her sahne kodla yazılır, sonra kare kare videoya çevrilir.

## Her videoda uygulanan 3 kural

1. **KURAL 01: İlk 0,5 saniyede tek bir hareket.** İlk karede bir şey zıplar, düşer, döner ya da sayar. Statik başlık kartıyla açılış yasak.
2. **KURAL 02: 4 saniyeden uzun durağan sahne yok.** Her sahne ≤ 4 sn. Sahne içinde de sürekli küçük bir hareket olmalı (kamera zoom'u, nefes alan karakter, sayaç).
3. **KURAL 03: Bir kalıbı iki kez kur, üçüncüde boz.** "Ya olmazsa? Ya olmazsa? … Ya olursa?" ya da iki boş kapı, üçüncüsünde sürpriz. Bu sahneyi `SCENES` içinde `kalip: true` ile işaretle.

İzlenme süslü kurgudan gelmez. İlk 3 saniyedeki hook'tan ve sonuna kadar izleten hikâyeden gelir:
**başlangıç → çatışma → ters köşe → son (CTA)**.

## İş akışı

1. **Fikri netleştir:** konu, süre (varsayılan 30 sn), ton, kanal adı (`handle`). Eksikse makul varsayılan seç, sorma.
2. **Senaryo:** Dosyanın başına yorum olarak sahne tablosunu yaz (zaman aralığı · sahne adı · ekranda ne olur). Hook için aşağıdaki şablonlardan birini kullan.
3. **Altyazı:** Her sahne için bir cümle. Her cümlede tam bir anahtar kelimeyi `*yıldız*` içine al; bu kelime serif vurgu kutusunda görünür. Cümleler kısa olsun (≤ 8 kelime).
4. **Kodla:** `sablon/sahne.html` dosyasını `videolar/<ad>/sahne.html` olarak kopyala ve doldur. Motor: `lib/anim.js` (aşağıdaki API).
5. **Önizle:** `node .claude/skills/viral-animasyon/scripts/render.js videolar/<ad>/sahne.html --kontrol` komutu hızlı kural raporu verir. Görsel kontrol için birkaç kareyi Playwright ile ekran görüntüsü olarak alıp incele (yazı taşması, çakışma).
6. **Render:**
   ```bash
   node .claude/skills/viral-animasyon/scripts/render.js videolar/<ad>/sahne.html videolar/<ad>/<ad>.mp4 [--audio ses.mp3]
   ```
   30 sn ≈ 2–3 dk sürer. Sonunda **KURAL RAPORU** basılır. ✘ varsa düzelt ve yeniden render et.
7. **Seslendirme (isteğe bağlı):** Altyazı metnini bir TTS ile seslendirip `--audio` ile ekle. Kullanıcı istemedikçe ücretli bir servis çağırma.

## Sahne sözleşmesi

Sayfa `Anim.run({...})` çağırır:

```js
Anim.run({
  duration: 30,
  handle: '@kanalin',
  scenes: [ { ad: 'hook', s: 0, e: 3.5 }, …, { ad: 'kırılma', s: 10.5, e: 14.5, kalip: true } ],
  captions: [ { s: 0.05, e: 3.45, text: 'Gece *üç*. Yine uyuyamıyorsun.' }, … ],
  draw(ctx, t) { /* t saniyesindeki kareyi SAF olarak çiz */ },
});
```

- `draw` **saf** olmalı: yalnızca `t`'ye bağlı. `Math.random()` kullanma, `Anim.rng(seed)` kullan. Önceki karelerden durum taşıma.
- Hareketleri `Anim.p(t, başlangıç, süre)` ile 0→1 ilerlemeye çevir, `Anim.ease.*` ile yumuşat.
- Sahneler tüm süreyi boşluksuz kapsamalı.

## anim.js API'si

| Fonksiyon | Açıklama |
|---|---|
| `Anim.W, Anim.H` | 1080 × 1920 |
| `Anim.C` | Renk paleti (bg, card, text, mute, accent, yellow, purple, green, red, serifBg, serifFg) |
| `Anim.p(t, s, d)` | `[s, s+d]` aralığında 0→1 |
| `Anim.ease.{lin,out,in,inOut,back,elastic}` | Yumuşatma eğrileri |
| `Anim.lerp, Anim.clamp, Anim.rng(seed)` | Yardımcılar |
| `Anim.bg(ctx, t, {warm})` | Koyu zemin ve üstte sıcak parıltı |
| `Anim.card(ctx, x, y, w, h, {fill, stroke, r, alpha})` | Gölgeli yuvarlak kart |
| `Anim.text(ctx, str, x, y, {size, weight, color, align, font, alpha, spacing})` | Yazı (`Anim.FONT`, `Anim.SERIF`, `Anim.MONO`) |
| `Anim.at(ctx, x, y, ölçek, açı, fn)` | Dönüştürülmüş blok |
| `Anim.rrect(ctx, x, y, w, h, r)` | Yuvarlak dikdörtgen yolu |
| `Anim.stick(ctx, {x, y, s, rot, arms, legs, eyes, mouth})` | Çöp adam karakter. eyes: open/closed/wide; mouth: flat/smile/worry/o |

Altyazılar ve filigran motor tarafından otomatik çizilir (altyazı y≈1600; önemli görselleri y < 1400'te tut).

## Hook şablonları

1. **Saat/sayaç zıplar:** "Gece *üç*. Yine uyuyamıyorsun." (zaman/sayı ilk karede belirir)
2. **Yıkım:** Eski yöntemin kartı kıyıcıya girer: "Bunu hâlâ böyle mi yapıyorsun?"
3. **Sayı patlaması:** 0 → 9.999+ sayacı: "Bu tek dosya *binlerce* … üretiyor."
4. **Yanlış inanç:** "Herkes X sanıyor. Aslında *Y*."
5. **Meta ispat:** "Şu an izlediğin bu video da aynı yöntemle *yapıldı*."
6. **İtiraz:** "*Ucuz* mu duruyor diyorsun?"
7. **Düşen nesne:** Ekrana bir nesne düşer ve çarpar: "Bunu bırakırsan ne olur?"
8. **Geri sayım:** "3 saniyen var: *şimdi*."
9. **Bölünmüş ekran:** Önce / sonra aynı anda kayarak gelir.
10. **Soru kartı:** Ekrana bir soru yazılır, cevap kutusu kilitli: "Cevap *sonda*."

## Prompt örnekleri (kullanıcı ne yazabilir)

- "kaygı hakkında 30 sn animasyon"
- "erken kalkmanın faydaları, çöp adam tarzı, 25 sn, @kanalim"
- "kredi kartı borcu nasıl büyür, sayaçlı, 30 sn"
- "pomodoro tekniği, 3 kural, 20 sn"
- "neden hep yarın başlıyoruz, kapı metaforu, 30 sn"

## Örnek

`videolar/kaygi/sahne.html` → `videolar/kaygi/kaygi.mp4` dosyası 9 sahne içerir, 3 kuralın tamamından ✔ almış tam bir örnektir.
