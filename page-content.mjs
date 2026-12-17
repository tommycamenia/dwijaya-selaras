import { hoistCatalog, spareParts, waterEquipment } from './catalog-data.mjs';

const material = { title: 'Material Handling', slug: 'material-handling' };
const water = { title: 'Water Technology', slug: 'water-technology' };

const materialIntro = {
  src: 'assets/material-handling.jpg', alt: 'Ilustrasi hoist pada balok crane di fasilitas industri',
};
const waterIntro = {
  src: 'assets/water-technology.jpg', alt: 'Ilustrasi instalasi pengolahan air dengan pipa dan tangki',
};

function overview(title, slug, description) { return { title, slug, description }; }
function feature(title, description) { return { title, description }; }
function photo(title, file, description = '') {
  return { title, src: `assets/official/${file}`, description };
}

const hoist = {
  ...overview('Hyundai Hoist', 'hyundai-hoist', 'Electric chain hoist, wire rope hoist, dan geared motor Hyundai untuk kebutuhan pengangkatan industri.'),
  parent: material,
  intro: 'PT Dwijaya Selaras menjadi distributor resmi Hyundai Hoist di Indonesia sejak 2008, dengan layanan pengadaan unit, servis, dan suku cadang.',
  photos: {
    title: 'Lini produk Hyundai Hoist', type: 'product', items: [
      photo('Wire Rope Hoist', 'wire-rope-hoist.jpg', 'Hoist elektrik dengan tali baja untuk pekerjaan pengangkatan industri.'),
      photo('Electric Chain Hoist', 'chain-hoist.jpg', 'Hoist elektrik dengan rantai untuk pemindahan material.'),
      photo('Geared Motor', 'geared-motor.jpg', 'Penggerak untuk sistem crane dan perlengkapan material handling.'),
    ],
  },
  related: ['katalog-hoist', 'suku-cadang'],
};

const craneGallery = {
  ...overview('Galeri Proyek Material Handling', 'galeri-material-handling', 'Dokumentasi pemasangan dan proyek sistem crane PT Dwijaya Selaras.'),
  parent: material,
  photos: { title: 'Dokumentasi proyek', items: [
    photo('Portal Gantry', 'portal-gantry.jpg'),
    photo('LRT Sentul', 'lrt-sentul.jpg'),
    photo('Double Girder EOT Crane', 'double-girder.jpg'),
  ] },
};

const waterGallery = {
  ...overview('Galeri Proyek Water Technology', 'galeri-water-technology', 'Dokumentasi instalasi dan peralatan pengolahan air PT Dwijaya Selaras.'),
  parent: water,
  photos: {
    title: 'Dokumentasi instalasi', items: [
      photo('Tangki filter baja tahan karat', 'water-project-1.jpg'),
      photo('Rangkaian tangki dan perpipaan', 'water-project-2.jpg'),
      photo('Ruang instalasi pengolahan air', 'water-project-3.jpg'),
      photo('Unit filtrasi dan jalur pipa', 'water-project-4.jpg'),
      photo('Instalasi pengolahan di area terbuka', 'water-project-5.jpg'),
      photo('Bejana membran pada rak filtrasi', 'water-project-6.jpg'),
    ],
  },
};

const airLimbah = [
  feature('Extended aeration', 'Pengolahan biologis dengan aerasi.'),
  feature('Aerasi dengan biomedia', 'Biomedia menyediakan permukaan bagi mikroorganisme untuk tumbuh.'),
  feature('Sistem daur ulang', 'Unit tambahan untuk kebutuhan pemanfaatan kembali air hasil pengolahan.'),
];

const waterStructure = 'Pilihan struktur meliputi beton dan fiberglass reinforced plastic (FRP), sesuai kebutuhan proyek.';

const pages = [
  {
    ...material, description: 'Peralatan angkat, sistem crane, dan layanan purnajual untuk kebutuhan industri.', image: materialIntro,
    intro: 'Kami membantu memilih hoist, menyiapkan sistem crane, serta menyediakan suku cadang dan servis sesuai kebutuhan unit.',
    relatedTitle: 'Produk dan dukungan', related: ['hyundai-hoist', 'sistem-crane', 'suku-cadang', 'katalog-hoist', 'galeri-material-handling'],
  },
  hoist,
  {
    ...overview('Sistem Crane', 'sistem-crane', 'Sistem crane untuk fasilitas industri, dari fabrikasi dan pengiriman hingga instalasi serta servis.'),
    parent: material, image: { src: 'assets/official/double-girder.jpg', alt: 'Dokumentasi proyek double girder EOT crane Dwijaya Selaras' },
    features: { title: 'Jenis sistem crane', items: [
      feature('Overhead crane', 'Crane jembatan untuk pengangkatan di area produksi atau gudang.'),
      feature('Gantry dan semi-gantry', 'Crane dengan kaki penopang untuk area kerja yang sesuai.'),
      feature('Underhung crane', 'Crane dengan rel yang digantung pada struktur bangunan.'),
      feature('Slewing jib crane', 'Crane lengan putar untuk melayani area kerja tertentu.'),
      feature('Monorail crane', 'Pemindahan beban sepanjang satu jalur rel.'),
      feature('Cargo lift', 'Peralatan pemindahan barang secara vertikal.'),
    ] },
    related: ['hyundai-hoist', 'galeri-material-handling', 'suku-cadang'],
  },
  {
    ...overview('Suku Cadang Hyundai Hoist', 'suku-cadang', 'Suku cadang asli untuk perawatan Hyundai Electric Wire Rope Hoist dan Electric Chain Hoist.'),
    parent: material, intro: 'Cocokkan tipe, kapasitas, dan nomor seri pada pelat identitas unit sebelum mencari komponen.',
    partsInquiry: true,
    documents: { id: 'katalog-suku-cadang', title: 'Katalog berdasarkan kapasitas', items: spareParts },
    related: ['hyundai-hoist', 'katalog-hoist'],
  },
  {
    ...overview('Katalog & Brosur Hoist', 'katalog-hoist', 'Dokumen produk dan katalog komponen untuk lini Hyundai Hoist.'),
    parent: material, documents: { title: 'Dokumen produk', items: hoistCatalog },
    related: ['hyundai-hoist', 'suku-cadang'],
  },
  craneGallery,
  {
    ...water, description: 'Sistem pengolahan air bersih, limbah domestik, dan limbah industri.', image: waterIntro,
    intro: 'Kami menyediakan sistem dan peralatan untuk menangani berbagai sumber air dan kebutuhan fasilitas, dari air baku hingga air limbah.',
    relatedTitle: 'Solusi pengolahan air', related: ['stp', 'wtp', 'wwtp', 'katalog-peralatan-air', 'klien', 'galeri-water-technology'],
  },
  {
    ...overview('Sewage Treatment Plant (STP)', 'stp', 'Pengolahan air limbah domestik dari fasilitas seperti perkantoran, hotel, dan kawasan perumahan.'),
    parent: water, intro: `STP menangani air limbah dari toilet, dapur, dan kegiatan harian lainnya. ${waterStructure}`,
    features: { title: 'Pilihan pengolahan', items: airLimbah },
    related: ['katalog-peralatan-air', 'klien', 'galeri-water-technology'],
  },
  {
    ...overview('Water Treatment Plant (WTP)', 'wtp', 'Pengolahan air baku untuk kebutuhan air bersih di fasilitas industri dan komersial.'),
    parent: water, intro: 'Sistem dapat dirancang untuk sumber seperti air sumur, sungai, atau air hujan. Pilihan tangki meliputi baja karbon, baja tahan karat, serta panel SMC.',
    features: { title: 'Pilihan pengolahan', items: [
      feature('Reverse osmosis', 'Filtrasi membran untuk mengurangi zat terlarut dalam air.'),
      feature('Ozon dan ultraviolet', 'Pilihan metode disinfeksi sesuai kebutuhan pengolahan.'),
      feature('Water softener', 'Pengolahan untuk menurunkan kesadahan air.'),
    ] },
    related: ['katalog-peralatan-air', 'klien', 'galeri-water-technology'],
  },
  {
    ...overview('Wastewater Treatment Plant (WWTP)', 'wwtp', 'Pengolahan air limbah dari kegiatan operasional dan proses industri.'),
    parent: water, intro: `Konfigurasi WWTP disesuaikan dengan karakteristik limbah dan kebutuhan fasilitas. ${waterStructure}`,
    features: { title: 'Pilihan pengolahan', items: airLimbah },
    related: ['katalog-peralatan-air', 'klien', 'galeri-water-technology'],
  },
  {
    ...overview('Katalog Peralatan Air', 'katalog-peralatan-air', 'Spesifikasi peralatan untuk filtrasi, aerasi, disinfeksi, dan proses pengolahan air lainnya.'),
    parent: water, documents: { title: 'Dokumen peralatan', items: waterEquipment },
    related: ['stp', 'wtp', 'wwtp'],
  },
  {
    ...overview('Klien Water Technology', 'klien', 'Pilihan klien yang tercatat dalam portofolio pengolahan air PT Dwijaya Selaras.'),
    parent: water,
    clients: [
      { title: 'Sewage Treatment Plant', slug: 'stp', names: ['PT PP', 'Hutama Karya', 'Bank BRI', 'Mayora'] },
      { title: 'Water Treatment Plant', slug: 'wtp', names: ['Hexindo Adiperkasa', 'Sari Roti', 'Alexindo'] },
      { title: 'Wastewater Treatment Plant', slug: 'wwtp', names: ['Kimia Farma', 'Arkadia', 'CK Tanjungpinang'] },
    ],
    related: ['galeri-water-technology'],
  },
  waterGallery,
  {
    ...overview('Landscape', 'landscape', 'Pembangunan dan pemeliharaan lanskap untuk kawasan residensial, komersial, dan fasilitas publik.'),
    image: { src: 'assets/official/landscape-hero.jpg', alt: 'Jalur pejalan kaki di taman Sky House Alam Sutera' },
    intro: 'Sejak 2019, Divisi Landscape PT Dwijaya Selaras telah mengerjakan proyek taman dan ruang terbuka hijau dengan cakupan total lebih dari 25 hektare. Portofolio kami mencakup Sky House BSD+, Sky House Alam Sutera+, Lavon, serta pengerjaan jalur joging dan papan penanda di Shilla at Sawangan.',
    features: { title: 'Layanan Landscape', items: [
      feature('Softscape', 'Desain dan penanaman pohon, rumput, tanaman penutup tanah, dan taman vertikal.'),
      feature('Hardscape', 'Pengerjaan jalur pejalan kaki, paving, pergola, dinding penahan, elemen dekoratif, kolam renang, dan fasilitas luar ruang.'),
      feature('Pemeliharaan lanskap', 'Perawatan rutin, penanaman ulang, pemangkasan, dan revitalisasi taman.'),
    ] },
    photos: { id: 'proyek', title: 'Proyek Landscape pilihan', items: [
      photo('Sky House BSD+ Tahap 1', 'landscape-sky-house-bsd.jpg'),
      photo('Lavon Demozone', 'landscape-lavon-demozone.jpg'),
      photo('Sky House Alam Sutera+ Tahap 1', 'landscape-sky-house-alam-sutera-1.jpg'),
      photo('Sky House Alam Sutera+ Tahap 2', 'landscape-sky-house-alam-sutera-2.jpg'),
      photo('Lavon 2', 'landscape-lavon-2.jpg'),
      photo('Lavon 3', 'landscape-lavon-3.jpg'),
    ] },
    action: { title: 'Konsultasikan proyek Landscape', href: 'kontak.html?topic=landscape#formulir' },
  },
  {
    ...overview('Tentang PT Dwijaya Selaras', 'tentang-kami', 'Perusahaan perdagangan dan jasa kontraktor sejak 1995, dengan divisi Material Handling, Water Technology, dan Landscape.'),
    intro: 'PT Dwijaya Selaras mendukung proyek industri melalui pengadaan peralatan, instalasi, dan layanan purnajual. Sejak 2008, kami menjadi distributor resmi Hyundai Hoist di Indonesia.',
    features: { title: 'Dukungan untuk proyek Anda', items: [
      feature('Pengadaan', 'Pemilihan dan penyediaan peralatan sesuai spesifikasi proyek.'),
      feature('Pelaksanaan proyek', 'Koordinasi fabrikasi, pengiriman, dan pemasangan sesuai lingkup pekerjaan.'),
      feature('Layanan purnajual', 'Dukungan teknis, servis, dan pengadaan suku cadang.'),
    ] },
    related: ['material-handling', 'water-technology', 'landscape', 'kontak'],
  },
  {
    ...overview('Hubungi Kami', 'kontak', 'Diskusikan kebutuhan peralatan, servis, atau proyek dengan tim PT Dwijaya Selaras.'),
    contact: true,
  },
];

export default pages;
