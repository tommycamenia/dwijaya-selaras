const pdfBase = 'https://www.dwijayaselaras.com/_files/ugd/3d5d68_';

function documents(entries) {
  return entries.map(([title, description, id, photo]) => ({ title, description, href: `${pdfBase}${id}.pdf`, photo }));
}

function productPhoto(file, alt, caption) {
  return { src: `assets/official/${file}.jpg`, alt, caption };
}

export const spareParts = documents([
  ["1 ton", "Unit wire rope hoist", 'd179d250a6ee484c882131650cd5ec2b'],
  ["2 ton", "Unit wire rope hoist", '4f912a09b34a42b490b288f0e7e55033'],
  ["3 ton", "Unit wire rope hoist", '2884772c562f48359c6be66a496bda41'],
  ["5 ton", "Unit wire rope hoist", '898feb29cfeb47debb6905942d6448b0'],
  ["7,5 ton", "Unit wire rope hoist", '231c1df348d3424bae3964799de3d684'],
  ["10 ton", "Unit wire rope hoist", 'f4b7d1385ebb4ceeb41070386751b651'],
  ["20–30 ton", "Unit wire rope hoist", '7326e73b64f348968b07d5d0a6e1a44a'],
  ["40–80 ton", "Unit wire rope hoist", '953024d00c14436cbb39fbe83b95f13d'],
  ["Manual Electric Chain Hoist", "Buku panduan dan referensi komponen", '865895a1258343ebb08a8d525de2160f'],
]);

export const hoistCatalog = documents([
  ["Chain Hoist", "Brosur produk", '6a97e62e1f74489abb737126848fd966',
    productPhoto('chain-hoist', 'Hyundai Electric Chain Hoist berwarna jingga dengan pengait dan kontrol gantung')],
  ["Suku cadang 3 & 5 ton", "Katalog komponen", 'd1189e5005534f4e88d2a482fe5ded13',
    productPhoto('hoist-catalog-reference-3t', 'Hyundai Wire Rope Hoist dengan pelat kapasitas 3.000 kg', 'Foto unit referensi 3 ton dari sampul katalog')],
  ["Wire Rope Hoist", "Brosur produk", '059e1ad506244c548d68e3f1ebe4326d',
    productPhoto('wire-rope-hoist', 'Hyundai Electric Wire Rope Hoist biru dengan blok pengait kuning')],
  ["Suku cadang 10 ton", "Katalog komponen", '2df0ccb19c054f39ac4cfafe8224fced',
    productPhoto('hoist-catalog-reference-10t', 'Hyundai Wire Rope Hoist dengan pelat kapasitas 10.000 kg', 'Foto unit referensi 10 ton dari sampul katalog')],
  ["Geared Motor", "Brosur produk", '3eb516cc28e240a2b84988143aa4bca3',
    productPhoto('geared-motor', 'Geared motor Hyundai berwarna biru dengan poros roda gigi')],
  ["Suku cadang 15 ton", "Katalog komponen", 'b38c86c53c584df593b161a83affc2e3',
    productPhoto('hoist-catalog-reference-15t', 'Hyundai Wire Rope Hoist dengan pelat kapasitas 15.000 kg', 'Foto unit referensi 15 ton dari sampul katalog')],
]);

export const waterEquipment = documents([
  ["Tank Filter", "Filtrasi air", '291e216bfe854078b9a8c58eff85e7d2',
    productPhoto('water-catalog-tank-filter', 'Tangki filter biru dan perpipaan pada instalasi pengolahan air')],
  ["TubeDek", "Pengendapan", '7fb7501388fe4a31b37d24bdd2da425d',
    productPhoto('water-catalog-tubedek', 'Modul pengendap TubeDek dengan susunan saluran sejajar')],
  ["Cartridge Filter", "Filtrasi air", 'a51de416d0e1475f977a9ec56e9abdad',
    productPhoto('water-catalog-cartridge-filter', 'Rumah filter multi-kartrid Parker seri GB berbahan baja tahan karat')],
  ["DAF", "Flotasi", '11a7cab060a4494eba69fcc8384cc992',
    productPhoto('water-catalog-daf', 'Unit flotasi udara terlarut dengan tangki, pipa, dan pompa', 'Foto contoh unit DAF dari brosur Fluence')],
  ["UV", "Disinfeksi", '1527a80b2c7c416c9b50cf021d166f0c',
    productPhoto('water-catalog-uv', 'Reaktor UV Aquafine OptiVenn dengan panel kontrol')],
  ["BioMedia", "Pengolahan biologis", 'f138a4321062467d8090b4f6a2854ceb',
    productPhoto('water-catalog-biomedia', 'Media biologis FAB dengan struktur berongga')],
  ["Float Switch", "Kontrol muka air", '208d0116a4c14f7db6c7d5774c0a5eb7',
    productPhoto('water-catalog-float-switch', 'Sakelar pelampung MAC3 biru dan kuning dengan kabel')],
  ["Flares", "Pengolahan gas", '09734a760dd1442c8507a687352f21b9',
    productPhoto('water-catalog-flares', 'Menara flare portabel dengan nyala api di ujung')],
  ["Media Filter", "Filtrasi air", 'f53fad3a87cc47c891afbfa62cca6306',
    productPhoto('water-catalog-media-filter', 'Butiran pasir silika untuk media filtrasi')],
  ["Lamella Clarifier", "Pengendapan", 'f3cb76a1b4a14242848cb4f958aa5acc',
    productPhoto('water-catalog-lamella-clarifier', 'Unit Lamella Clarifier biru pada rangka penyangga')],
  ["Chemical Feed Pump", "Dosis bahan kimia", '14205593733d4b90b5275976ab79bd5b',
    productPhoto('water-catalog-chemical-feed-pump', 'Pompa dosing bahan kimia LMI berwarna kuning')],
  ["Blower", "Aerasi", 'aebeb2c1803b4efda669081a193724af',
    productPhoto('water-catalog-blower', 'Blower Tsurumi seri TSR dengan motor dan peredam suara')],
  ["Scum Skimmer", "Pemisahan material terapung", '755ed5930b0e4de5971b3b11d17b5d37',
    productPhoto('water-catalog-scum-skimmer', 'Skimmer terapung Tsurumi FSP dengan tiga pelampung jingga')],
]);
