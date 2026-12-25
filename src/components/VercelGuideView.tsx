export function VercelGuideView() {
  const formatRows = [
    {
      source: 'MP4, WebM, MOV, M4V',
      target: 'MP3 (128 / 192 / 320 kbps), WAV, Orijinal',
      method: 'Tarayıcıda ses izi ayrıştırma + MPEG-3 / PCM kodlama',
    },
    {
      source: 'WAV, M4A, AAC, OGG, FLAC',
      target: 'MP3 (128 / 192 / 320 kbps), WAV, Orijinal',
      method: 'Tarayıcıda doğrudan yeniden kodlama',
    },
    {
      source: 'MP3',
      target: 'MP3 (yeni bit hızı), WAV, Orijinal',
      method: 'Kayıpsız aktarım veya seçilen kalitede dönüştürme',
    },
    {
      source: 'Gömülü medya içeren HTML sayfası',
      target: 'Sayfadan bulunan ses veya video akışı',
      method: 'Sunucu tarafında og:video, <video> ve <audio> taraması',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-[#0F172A]">
        Vercel Kurulum ve Kullanım Rehberi
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#475569]">
        Bu proje Vercel üzerinde doğrudan çalışacak şekilde yapılandırılmıştır. Medya indirme
        ve adres çözümleme işlemleri <span className="font-mono text-sm">api/</span> altındaki
        sunucusuz (serverless) işlevlerle, MP3 ve WAV dönüştürme işlemleri ise sunucu süre
        sınırlarına takılmadan doğrudan tarayıcıda çalışır.
      </p>

      {/* 3-step deployment list */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold text-[#0F172A]">Yayınlama adımları</h2>
        <ol className="mt-4 divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
          <li className="py-5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              01. Projeyi GitHub deponuza gönderin
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Kök dizindeki <span className="font-mono text-xs">vercel.json</span> dosyası,
              Vite derleme ayarlarını ve <span className="font-mono text-xs">api/probe.ts</span>,{' '}
              <span className="font-mono text-xs">api/download.ts</span> işlevlerini otomatik
              olarak tanımlar.
            </p>
          </li>
          <li className="py-5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              02. Vercel üzerinde içe aktarın ve yayınlayın
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Framework olarak <strong>Vite</strong> otomatik seçilir. Derleme komutu{' '}
              <span className="font-mono text-xs">npm run build</span> ve çıktı klasörü{' '}
              <span className="font-mono text-xs">dist</span> olarak hazırdır. Ek bir veritabanı
              kurmanıza gerek yoktur; indirme geçmişi tarayıcınızda saklanır.
            </p>
          </li>
          <li className="py-5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              03. İsteğe bağlı harici medya çözücü ekleyin
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Doğrudan dosya bağlantıları ve gömülü medya içeren sayfalar herhangi bir anahtar
              olmadan çalışır. Sosyal medya ve korumalı akış platformlarını da desteklemek
              isterseniz kendi barındırdığınız Cobalt uyumlu bir servisin adresini Vercel
              ortam değişkenlerine <span className="font-mono text-xs">COBALT_API_URL</span>{' '}
              olarak ekleyebilirsiniz.
            </p>
          </li>
        </ol>
      </section>

      {/* Supported Formats Table */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold text-[#0F172A]">Desteklenen formatlar</h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th scope="col" className="px-4 py-3">Kaynak</th>
                <th scope="col" className="px-4 py-3">Çıktı seçenekleri</th>
                <th scope="col" className="px-4 py-3">İşleme yöntemi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {formatRows.map((row) => (
                <tr key={row.source}>
                  <td className="px-4 py-3.5 font-mono text-xs font-medium text-[#0F172A]">
                    {row.source}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#475569]">{row.target}</td>
                  <td className="px-4 py-3.5 text-xs text-[#64748B]">{row.method}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
