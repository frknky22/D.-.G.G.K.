# Viral Animasyon Fabrikası

Yapay zekâ video modeli ve video kredisi kullanmadan, **Claude + kod** ile dikey (1080×1920) Reels/TikTok animasyonları üretir.
Sahneler HTML canvas ile kodlanır, Playwright ile kare kare yakalanır, ffmpeg ile MP4'e çevrilir.

## Kullanım

Claude Code'da fikrini yazman yeterli:

> kaygı hakkında 30 sn animasyon

Claude `viral-animasyon` skill'ini (`.claude/skills/viral-animasyon/`) kullanarak senaryoyu, karakteri ve sahneleri yazar, videoyu render eder ve 3 kuralı denetler.

Elle render için:

```bash
node .claude/skills/viral-animasyon/scripts/render.js videolar/kaygi/sahne.html videolar/kaygi/kaygi.mp4
node .claude/skills/viral-animasyon/scripts/render.js videolar/kaygi/sahne.html --kontrol   # yalnızca kural raporu
```

Gereksinimler: Node 18+, `playwright` (Chromium) ve `ffmpeg`.

## 3 kural (render sonunda otomatik denetlenir)

1. İlk 0,5 saniyede tek bir hareket
2. 4 saniyeden uzun durağan sahne yok
3. Bir kalıbı iki kez kur, üçüncüde boz

## Yapı

```
.claude/skills/viral-animasyon/
  SKILL.md          talimatlar, kurallar, hook şablonları
  lib/anim.js       animasyon motoru (karakter, kartlar, kelime kelime altyazı)
  scripts/render.js kare kare render + MP4 + kural raporu
  sablon/sahne.html yeni video için başlangıç şablonu
videolar/kaygi/     örnek: "kaygı hakkında 30 sn animasyon"
```
