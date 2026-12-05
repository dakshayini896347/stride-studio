/**
 * STRIDE STUDIO — Storage Upload Script for Real Footwear Replacement Images
 *
 * Security notes:
 * - Does NOT use or accept any Supabase service_role key.
 * - Reads only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or ANON_KEY)
 *   from C:/project/.env.
 * - Requires an interactive terminal (TTY) and masked password prompt at runtime
 *   (never reads STRIDE_ADMIN_PASSWORD from env, never saves or logs tokens).
 * - Checks catalog-media/products/real/ before uploading and stops if any target
 *   destination already exists; uses `x-upsert: false` to prevent overwrites.
 * - Never deletes existing objects in `products/demo/`, `products/real/`, or any
 *   manual folder (even if a run stops partway through).
 *
 * Image coverage:
 * - #01 Nike Air Max SC: keeps its 5 existing uploaded images in Storage (0 uploaded here).
 * - #02-#15, #17-#20 (18 products): 4 genuine verified views each = 72 images.
 * - #16 Adidas Tensaur Sport 2.0 CF (JL3194): 1 genuine verified image = 1 image
 *   (reported explicitly; additional angles for JL3194 are not exposed statically).
 * - Total uploaded objects: 73 into catalog-media under `products/real/`.
 *
 * Usage:
 *   node scripts/upload_real_footwear_images.mjs --dry-run
 *   node scripts/upload_real_footwear_images.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const ROOT = path.resolve(import.meta.dirname, '..');
const ENV_PATH = path.join(ROOT, '.env');
const BUCKET = 'catalog-media';

const IMAGE_MANIFEST = [
  // #02 Adidas Duramo SL M Running Shoes (IE9694) — 4 views
  { num: '02', view: 1, model: 'Adidas Duramo SL M (IE9694)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/9/0/907f792IE9694_1.jpg', storagePath: 'products/real/adidas-duramo-sl-m-ie9694-1.jpg' },
  { num: '02', view: 2, model: 'Adidas Duramo SL M (IE9694)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/9/0/907f792IE9694_2.jpg', storagePath: 'products/real/adidas-duramo-sl-m-ie9694-2.jpg' },
  { num: '02', view: 3, model: 'Adidas Duramo SL M (IE9694)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/9/0/907f792IE9694_3.jpg', storagePath: 'products/real/adidas-duramo-sl-m-ie9694-3.jpg' },
  { num: '02', view: 4, model: 'Adidas Duramo SL M (IE9694)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/9/0/907f792IE9694_4.jpg', storagePath: 'products/real/adidas-duramo-sl-m-ie9694-4.jpg' },

  // #03 PUMA Rebound Sneakers (392326_01) — 4 views
  { num: '03', view: 1, model: 'PUMA Rebound Sneakers (392326_01)', sourceUrl: 'https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/392326/01/sv01/fnd/IND/fmt/png/Rebound-Sneakers', storagePath: 'products/real/puma-rebound-sneakers-392326-01-1.jpg' },
  { num: '03', view: 2, model: 'PUMA Rebound Sneakers (392326_01)', sourceUrl: 'https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/392326/01/fnd/IND/fmt/png/Rebound-Sneakers', storagePath: 'products/real/puma-rebound-sneakers-392326-01-2.jpg' },
  { num: '03', view: 3, model: 'PUMA Rebound Sneakers (392326_01)', sourceUrl: 'https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/392326/01/bv/fnd/IND/fmt/png/Rebound-Sneakers', storagePath: 'products/real/puma-rebound-sneakers-392326-01-3.jpg' },
  { num: '03', view: 4, model: 'PUMA Rebound Sneakers (392326_01)', sourceUrl: 'https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/392326/01/sv02/fnd/IND/fmt/png/Rebound-Sneakers', storagePath: 'products/real/puma-rebound-sneakers-392326-01-4.jpg' },

  // #04 Campus OG-05 Men's Olive Sneakers — 4 views
  { num: '04', view: 1, model: "Campus OG-05 Men's Olive Sneakers", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/3/a3fabc9CAMPU00036316_1.jpg', storagePath: 'products/real/campus-og-05-olive-sneakers-1.jpg' },
  { num: '04', view: 2, model: "Campus OG-05 Men's Olive Sneakers", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/3/a3fabc9CAMPU00036316_2.jpg', storagePath: 'products/real/campus-og-05-olive-sneakers-2.jpg' },
  { num: '04', view: 3, model: "Campus OG-05 Men's Olive Sneakers", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/3/a3fabc9CAMPU00036316_3.jpg', storagePath: 'products/real/campus-og-05-olive-sneakers-3.jpg' },
  { num: '04', view: 4, model: "Campus OG-05 Men's Olive Sneakers", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/3/a3fabc9CAMPU00036316_4.jpg', storagePath: 'products/real/campus-og-05-olive-sneakers-4.jpg' },

  // #05 Bata Black Leather Derby Formal Shoes (8546527) — 4 views
  { num: '05', view: 1, model: 'Bata Black Leather Derby (8546527)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw713c651c/images/large/8546527_1.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-black-leather-derby-8546527-1.jpg' },
  { num: '05', view: 2, model: 'Bata Black Leather Derby (8546527)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwb358a2bf/images/large/8546527_2.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-black-leather-derby-8546527-2.jpg' },
  { num: '05', view: 3, model: 'Bata Black Leather Derby (8546527)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwb9445718/images/large/8546527_3.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-black-leather-derby-8546527-3.jpg' },
  { num: '05', view: 4, model: 'Bata Black Leather Derby (8546527)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw551fd504/images/large/8546527_4.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-black-leather-derby-8546527-4.jpg' },

  // #06 Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z) — 4 shoe views (size chart & graphic skipped)
  { num: '06', view: 1, model: 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)', sourceUrl: 'https://assets.woodland.social/product/images/FGC0V70R7981Z/CAMEL/FGC0V70R7981Z_010_0.webp', storagePath: 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-1.webp' },
  { num: '06', view: 2, model: 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)', sourceUrl: 'https://assets.woodland.social/product/images/FGC0V70R7981Z/CAMEL/FGC0V70R7981Z_010_1.webp', storagePath: 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-2.webp' },
  { num: '06', view: 3, model: 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)', sourceUrl: 'https://assets.woodland.social/product/images/FGC0V70R7981Z/CAMEL/FGC0V70R7981Z_010_2.webp', storagePath: 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-3.webp' },
  { num: '06', view: 4, model: 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)', sourceUrl: 'https://assets.woodland.social/product/images/FGC0V70R7981Z/CAMEL/FGC0V70R7981Z_010_6.webp', storagePath: 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-4.webp' },

  // #07 Hush Puppies by Bata Dark Brown Leather Loafers (8554924) — 4 views
  { num: '07', view: 1, model: 'Hush Puppies by Bata Dark Brown Loafers (8554924)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwff35c2de/images/large/8554924_1.jpeg?sw=1000&sh=1000', storagePath: 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-1.jpg' },
  { num: '07', view: 2, model: 'Hush Puppies by Bata Dark Brown Loafers (8554924)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dweb3b1957/images/large/8554924_2.jpeg?sw=1000&sh=1000', storagePath: 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-2.jpg' },
  { num: '07', view: 3, model: 'Hush Puppies by Bata Dark Brown Loafers (8554924)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw7e21e6b7/images/large/8554924_3.jpeg?sw=1000&sh=1000', storagePath: 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-3.jpg' },
  { num: '07', view: 4, model: 'Hush Puppies by Bata Dark Brown Loafers (8554924)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwec23190d/images/large/8554924_4.jpeg?sw=1000&sh=1000', storagePath: 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-4.jpg' },

  // #08 Skechers GO WALK Arch Fit 2.0 Casual Sliders (229392-BBK) — 4 views
  { num: '08', view: 1, model: 'Skechers GO WALK Arch Fit 2.0 Sliders (229392-BBK)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/5/a537fcf229392Black_1.jpg', storagePath: 'products/real/skechers-go-walk-arch-fit-sliders-229392-1.jpg' },
  { num: '08', view: 2, model: 'Skechers GO WALK Arch Fit 2.0 Sliders (229392-BBK)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/5/a537fcf229392Black_2.jpg', storagePath: 'products/real/skechers-go-walk-arch-fit-sliders-229392-2.jpg' },
  { num: '08', view: 3, model: 'Skechers GO WALK Arch Fit 2.0 Sliders (229392-BBK)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/5/a537fcf229392Black_3.jpg', storagePath: 'products/real/skechers-go-walk-arch-fit-sliders-229392-3.jpg' },
  { num: '08', view: 4, model: 'Skechers GO WALK Arch Fit 2.0 Sliders (229392-BBK)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/a/5/a537fcf229392Black_4.jpg', storagePath: 'products/real/skechers-go-walk-arch-fit-sliders-229392-4.jpg' },

  // #09 Nike Revolution 7 Women's Road Running Shoes (FB2208-101) — 4 views
  { num: '09', view: 1, model: "Nike Revolution 7 Women's (FB2208-101)", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/f/f/ff2b5fbFB2208101White_1.jpg', storagePath: 'products/real/nike-revolution-7-women-fb2208-101-1.jpg' },
  { num: '09', view: 2, model: "Nike Revolution 7 Women's (FB2208-101)", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/f/f/ff2b5fbFB2208101White_2.jpg', storagePath: 'products/real/nike-revolution-7-women-fb2208-101-2.jpg' },
  { num: '09', view: 3, model: "Nike Revolution 7 Women's (FB2208-101)", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/f/f/ff2b5fbFB2208101White_3.jpg', storagePath: 'products/real/nike-revolution-7-women-fb2208-101-3.jpg' },
  { num: '09', view: 4, model: "Nike Revolution 7 Women's (FB2208-101)", sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/f/f/ff2b5fbFB2208101White_4.jpg', storagePath: 'products/real/nike-revolution-7-women-fb2208-101-4.jpg' },

  // #10 Reebok Women's Flexagon Energy TR 4 Training Shoes — 4 views
  { num: '10', view: 1, model: "Reebok Women's Flexagon Energy TR 4", sourceUrl: 'https://imagescdn.reebok.in/img/app/product/8/871676-10376886.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-women-flexagon-energy-tr-4-1.jpg' },
  { num: '10', view: 2, model: "Reebok Women's Flexagon Energy TR 4", sourceUrl: 'https://imagescdn.reebok.in/img/app/product/8/871676-10376885.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-women-flexagon-energy-tr-4-2.jpg' },
  { num: '10', view: 3, model: "Reebok Women's Flexagon Energy TR 4", sourceUrl: 'https://imagescdn.reebok.in/img/app/product/8/871676-10376880.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-women-flexagon-energy-tr-4-3.jpg' },
  { num: '10', view: 4, model: "Reebok Women's Flexagon Energy TR 4", sourceUrl: 'https://imagescdn.reebok.in/img/app/product/8/871676-10376881.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-women-flexagon-energy-tr-4-4.jpg' },

  // #11 PUMA Mayze Leather Women's Sneakers (381983_02) — 4 views
  { num: '11', view: 1, model: "PUMA Mayze Leather Women's (381983_02)", sourceUrl: "https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/381983/02/sv01/fnd/VNM/fmt/png/Mayze-Leather-Women's-Sneakers", storagePath: 'products/real/puma-mayze-leather-women-381983-02-1.jpg' },
  { num: '11', view: 2, model: "PUMA Mayze Leather Women's (381983_02)", sourceUrl: "https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/381983/02/fnd/VNM/fmt/png/Mayze-Leather-Women's-Sneakers", storagePath: 'products/real/puma-mayze-leather-women-381983-02-2.jpg' },
  { num: '11', view: 3, model: "PUMA Mayze Leather Women's (381983_02)", sourceUrl: "https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/381983/02/bv/fnd/VNM/fmt/png/Mayze-Leather-Women's-Sneakers", storagePath: 'products/real/puma-mayze-leather-women-381983-02-3.jpg' },
  { num: '11', view: 4, model: "PUMA Mayze Leather Women's (381983_02)", sourceUrl: "https://images.puma.com/image/upload/f_jpg,q_90,b_rgb:fafafa,w_1200,h_1200/global/381983/02/sv02/fnd/VNM/fmt/png/Mayze-Leather-Women's-Sneakers", storagePath: 'products/real/puma-mayze-leather-women-381983-02-4.jpg' },

  // #12 Skechers GO WALK Joy Ecstatic Charcoal Walking Shoes (124094-CHAR) — 4 views
  { num: '12', view: 1, model: 'Skechers GO WALK Joy Ecstatic (124094-CHAR)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/0/b/0b519cc124094-CHAR_1.jpg', storagePath: 'products/real/skechers-go-walk-joy-ecstatic-124094-1.jpg' },
  { num: '12', view: 2, model: 'Skechers GO WALK Joy Ecstatic (124094-CHAR)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/0/b/0b519cc124094-CHAR_2.jpg', storagePath: 'products/real/skechers-go-walk-joy-ecstatic-124094-2.jpg' },
  { num: '12', view: 3, model: 'Skechers GO WALK Joy Ecstatic (124094-CHAR)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/0/b/0b519cc124094-CHAR_3.jpg', storagePath: 'products/real/skechers-go-walk-joy-ecstatic-124094-3.jpg' },
  { num: '12', view: 4, model: 'Skechers GO WALK Joy Ecstatic (124094-CHAR)', sourceUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-1080,w-1080,cm-pad_resize/0/b/0b519cc124094-CHAR_4.jpg', storagePath: 'products/real/skechers-go-walk-joy-ecstatic-124094-4.jpg' },

  // #13 Bata Comfit Beige Ballerinas For Women (5518154) — 4 views
  { num: '13', view: 1, model: 'Bata Comfit Beige Ballerinas (5518154)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw3f68ca27/images/large/5518154_1.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-comfit-beige-ballerinas-5518154-1.jpg' },
  { num: '13', view: 2, model: 'Bata Comfit Beige Ballerinas (5518154)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw8b8e4bc9/images/large/5518154_2.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-comfit-beige-ballerinas-5518154-2.jpg' },
  { num: '13', view: 3, model: 'Bata Comfit Beige Ballerinas (5518154)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwabe5941f/images/large/5518154_3.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-comfit-beige-ballerinas-5518154-3.jpg' },
  { num: '13', view: 4, model: 'Bata Comfit Beige Ballerinas (5518154)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwf13fe4e6/images/large/5518154_4.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-comfit-beige-ballerinas-5518154-4.jpg' },

  // #14 Bata Red Label Gold Embellished Block Heel Sandals (6698512) — 4 views
  { num: '14', view: 1, model: 'Bata Red Label Gold Block Heels (6698512)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw2dd95914/images/large/6698512_1.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-red-label-gold-heels-6698512-1.jpg' },
  { num: '14', view: 2, model: 'Bata Red Label Gold Block Heels (6698512)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dwd3ed9786/images/large/6698512_2.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-red-label-gold-heels-6698512-2.jpg' },
  { num: '14', view: 3, model: 'Bata Red Label Gold Block Heels (6698512)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw605a842e/images/large/6698512_3.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-red-label-gold-heels-6698512-3.jpg' },
  { num: '14', view: 4, model: 'Bata Red Label Gold Block Heels (6698512)', sourceUrl: 'https://www.bata.com/dw/image/v2/BCLG_PRD/on/demandware.static/-/Sites-bata-in-master-catalog/default/dw8475b505/images/large/6698512_4.jpeg?sw=1000&sh=1000', storagePath: 'products/real/bata-red-label-gold-heels-6698512-4.jpg' },

  // #15 Woodland Cognac Leather Sandals For Women (FLC0220AU242A) — 4 views
  { num: '15', view: 1, model: 'Woodland Cognac Sandals (FLC0220AU242A)', sourceUrl: 'https://assets.woodland.social/product/images/FLC0220AU242A/COGNAC/FLC0220AU242A_517_0.webp', storagePath: 'products/real/woodland-cognac-women-sandals-flc0220au242a-1.webp' },
  { num: '15', view: 2, model: 'Woodland Cognac Sandals (FLC0220AU242A)', sourceUrl: 'https://assets.woodland.social/product/images/FLC0220AU242A/COGNAC/FLC0220AU242A_517_1.webp', storagePath: 'products/real/woodland-cognac-women-sandals-flc0220au242a-2.webp' },
  { num: '15', view: 3, model: 'Woodland Cognac Sandals (FLC0220AU242A)', sourceUrl: 'https://assets.woodland.social/product/images/FLC0220AU242A/COGNAC/FLC0220AU242A_517_2.webp', storagePath: 'products/real/woodland-cognac-women-sandals-flc0220au242a-3.webp' },
  { num: '15', view: 4, model: 'Woodland Cognac Sandals (FLC0220AU242A)', sourceUrl: 'https://assets.woodland.social/product/images/FLC0220AU242A/COGNAC/FLC0220AU242A_517_3.webp', storagePath: 'products/real/woodland-cognac-women-sandals-flc0220au242a-4.webp' },

  // #16 Adidas Tensaur Sport 2.0 CF Kids Shoes (JL3194) — 1 verified image (reported limitation)
  { num: '16', view: 1, model: 'Adidas Tensaur Sport 2.0 CF Kids (JL3194)', sourceUrl: 'https://assets.adidas.com/images/w_1200,f_auto,q_auto/6a888cccb0a94c638d06dce67215c774_9366/Tensaur_Sport_2.0_CF_Shoes_Kids_Blue_JL3194_01_00_standard.jpg', storagePath: 'products/real/adidas-tensaur-sport-2-0-cf-kids-jl3194-1.jpg' },

  // #17 Nike Star Runner 4 NN Kids Running Shoes (DX7615-001) — 4 views
  { num: '17', view: 1, model: 'Nike Star Runner 4 NN Kids (DX7615-001)', sourceUrl: 'https://adn-static1.nykaa.com/nykdesignstudio-images/pub/media/catalog/product/5/3/53ac6deDX7615001Black_1.jpg?rnd=20200526195200&tr=w-1080', storagePath: 'products/real/nike-star-runner-4-nn-kids-dx7615-001-1.jpg' },
  { num: '17', view: 2, model: 'Nike Star Runner 4 NN Kids (DX7615-001)', sourceUrl: 'https://adn-static1.nykaa.com/nykdesignstudio-images/pub/media/catalog/product/5/3/53ac6deDX7615001Black_2.jpg?rnd=20200526195200&tr=w-1080', storagePath: 'products/real/nike-star-runner-4-nn-kids-dx7615-001-2.jpg' },
  { num: '17', view: 3, model: 'Nike Star Runner 4 NN Kids (DX7615-001)', sourceUrl: 'https://adn-static1.nykaa.com/nykdesignstudio-images/pub/media/catalog/product/5/3/53ac6deDX7615001Black_3.jpg?rnd=20200526195200&tr=w-1080', storagePath: 'products/real/nike-star-runner-4-nn-kids-dx7615-001-3.jpg' },
  { num: '17', view: 4, model: 'Nike Star Runner 4 NN Kids (DX7615-001)', sourceUrl: 'https://adn-static1.nykaa.com/nykdesignstudio-images/pub/media/catalog/product/5/3/53ac6deDX7615001Black_4.jpg?rnd=20200526195200&tr=w-1080', storagePath: 'products/real/nike-star-runner-4-nn-kids-dx7615-001-4.jpg' },

  // #18 Campus SAGE K Blue Kids Walking Shoes — 4 views
  { num: '18', view: 1, model: 'Campus SAGE K Blue Kids Walking Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/SAGEK_22K-188_BLUHVN-SNLIME_01.webp?v=1778066549', storagePath: 'products/real/campus-sage-k-blue-kids-walking-shoes-1.jpg' },
  { num: '18', view: 2, model: 'Campus SAGE K Blue Kids Walking Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/SAGEK_22K-188_BLUHVN-SNLIME_02.jpg?v=1778066550', storagePath: 'products/real/campus-sage-k-blue-kids-walking-shoes-2.jpg' },
  { num: '18', view: 3, model: 'Campus SAGE K Blue Kids Walking Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/SAGEK_22K-188_BLUHVN-SNLIME_03.webp?v=1778066550', storagePath: 'products/real/campus-sage-k-blue-kids-walking-shoes-3.jpg' },
  { num: '18', view: 4, model: 'Campus SAGE K Blue Kids Walking Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/SAGEK_22K-188_BLUHVN-SNLIME_04.webp?v=1778066550', storagePath: 'products/real/campus-sage-k-blue-kids-walking-shoes-4.jpg' },

  // #19 Campus CS-26101V Black Kids Velcro School Shoes — 4 views
  { num: '19', view: 1, model: 'Campus CS-26101V Black Kids School Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/CS-26101V_CS-26101V_BLACK_01.webp?v=1775719952', storagePath: 'products/real/campus-cs-26101v-black-kids-school-shoes-1.jpg' },
  { num: '19', view: 2, model: 'Campus CS-26101V Black Kids School Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/CS-26101V_CS-26101V_BLACK_02.jpg?v=1775719952', storagePath: 'products/real/campus-cs-26101v-black-kids-school-shoes-2.jpg' },
  { num: '19', view: 3, model: 'Campus CS-26101V Black Kids School Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/CS-26101V_CS-26101V_BLACK_03.webp?v=1775719953', storagePath: 'products/real/campus-cs-26101v-black-kids-school-shoes-3.jpg' },
  { num: '19', view: 4, model: 'Campus CS-26101V Black Kids School Shoes', sourceUrl: 'https://cdn.shopify.com/s/files/1/0607/6678/1671/files/CS-26101V_CS-26101V_BLACK_04.webp?v=1775719952', storagePath: 'products/real/campus-cs-26101v-black-kids-school-shoes-4.jpg' },

  // #20 Reebok Wave Glider III Kids Navy Sandals — 4 views
  { num: '20', view: 1, model: 'Reebok Wave Glider III Kids Navy Sandals', sourceUrl: 'https://imagescdn.reebok.in/img/app/product/9/908847-11220371.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-wave-glider-iii-kids-navy-sandals-1.jpg' },
  { num: '20', view: 2, model: 'Reebok Wave Glider III Kids Navy Sandals', sourceUrl: 'https://imagescdn.reebok.in/img/app/product/9/908847-11220372.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-wave-glider-iii-kids-navy-sandals-2.jpg' },
  { num: '20', view: 3, model: 'Reebok Wave Glider III Kids Navy Sandals', sourceUrl: 'https://imagescdn.reebok.in/img/app/product/9/908847-11220373.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-wave-glider-iii-kids-navy-sandals-3.jpg' },
  { num: '20', view: 4, model: 'Reebok Wave Glider III Kids Navy Sandals', sourceUrl: 'https://imagescdn.reebok.in/img/app/product/9/908847-11220374.jpg?q=85&auto=format&w=1080', storagePath: 'products/real/reebok-wave-glider-iii-kids-navy-sandals-4.jpg' },
];

function loadEnv() {
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error(`.env file not found at ${ENV_PATH}`);
  }
  const map = {};
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    map[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  const url = map.VITE_SUPABASE_URL;
  const anonKey = map.VITE_SUPABASE_PUBLISHABLE_KEY || map.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set in .env');
  }
  return { url: url.replace(/\/$/, ''), anonKey };
}

function promptEmail(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptMaskedPassword(promptText) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      reject(new Error('An interactive terminal (TTY) is required for admin password entry.'));
      return;
    }

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    let maskingActive = false;
    const defaultWrite = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (chunk) => {
      if (!maskingActive) {
        defaultWrite(chunk);
        return;
      }
      if (chunk === '\r\n' || chunk === '\n' || chunk === '\r') {
        defaultWrite(chunk);
      } else if (chunk && !chunk.startsWith('\x1b')) {
        defaultWrite('*');
      }
    };

    process.stdout.write(promptText);
    maskingActive = true;
    rl.question('', (answer) => {
      maskingActive = false;
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function signInAdmin(supabaseUrl, anonKey) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Interactive terminal (TTY) required for admin authentication.');
  }
  if (process.env.STRIDE_ADMIN_PASSWORD) {
    throw new Error(
      'STRIDE_ADMIN_PASSWORD environment variable is not permitted. Enter your admin password interactively when prompted.'
    );
  }

  const email = await promptEmail('STRIDE STUDIO Admin Email: ');
  const password = await promptMaskedPassword('STRIDE STUDIO Admin Password: ');
  if (!email || !password) {
    throw new Error('Admin email and password are required.');
  }

  const authRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const authData = await authRes.json();
  if (!authRes.ok || !authData.access_token) {
    throw new Error(
      `Admin sign-in failed (${authRes.status}): ${authData.error_description || authData.msg || 'Invalid credentials'}`
    );
  }

  const profRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${authData.user.id}&select=role,is_active`,
    {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${authData.access_token}`,
      },
    }
  );
  if (!profRes.ok) {
    throw new Error(`Failed to verify admin profile (HTTP ${profRes.status}).`);
  }
  const prof = (await profRes.json())?.[0];
  if (!prof || prof.role !== 'admin' || !prof.is_active) {
    throw new Error('Signed-in account does not have an active admin profile.');
  }
  return authData.access_token;
}

async function ensureNoExistingDestinations(supabaseUrl, anonKey, accessToken) {
  const existingPaths = new Set();
  const pageSize = 100;
  let offset = 0;

  while (true) {
    const listRes = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefix: 'products/real', limit: pageSize, offset }),
    });
    if (!listRes.ok) {
      const errText = await listRes.text();
      throw new Error(
        `Destination pre-check failed while listing ${BUCKET}/products/real/ (HTTP ${listRes.status}): ${errText}`
      );
    }

    const entries = await listRes.json();
    if (!Array.isArray(entries)) {
      throw new Error('Unexpected response format while listing catalog-media/products/real/.');
    }

    for (const entry of entries) {
      if (entry?.name && entry.id !== null) {
        existingPaths.add(`products/real/${entry.name}`);
      }
    }
    if (entries.length < pageSize) break;
    offset += pageSize;
  }

  const collisions = IMAGE_MANIFEST.filter((item) => existingPaths.has(item.storagePath));
  if (collisions.length > 0) {
    console.error(
      `\nPre-check aborted: ${collisions.length} destination path(s) already exist in ${BUCKET}:`
    );
    for (const hit of collisions) {
      console.error(`  - ${BUCKET}/${hit.storagePath} (#${hit.num} v${hit.view})`);
    }
    throw new Error(
      `Stopped before uploading: ${collisions.length} destination object(s) already exist. Existing Storage files were not overwritten or deleted.`
    );
  }
}

async function main() {
  const { url: supabaseUrl, anonKey } = loadEnv();
  const dryRun = process.argv.includes('--dry-run');

  console.log(
    `Loaded Supabase URL from .env. Manifest entries: ${IMAGE_MANIFEST.length}. Dry run: ${dryRun}`
  );
  const accessToken = dryRun ? null : await signInAdmin(supabaseUrl, anonKey);

  if (!dryRun) {
    console.log(`Checking ${BUCKET}/products/real/ for existing destination objects...`);
    await ensureNoExistingDestinations(supabaseUrl, anonKey, accessToken);
    console.log('Destination pre-check passed: 0 existing destination paths found.');
  }

  let uploadedCount = 0;
  for (const item of IMAGE_MANIFEST) {
    try {
      const imgRes = await fetch(item.sourceUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!imgRes.ok) {
        throw new Error(`Source image download failed (HTTP ${imgRes.status})`);
      }

      const contentType = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
      if (!allowed.includes(contentType)) {
        throw new Error(`Unexpected MIME type '${contentType}'`);
      }

      const bytes = Buffer.from(await imgRes.arrayBuffer());
      if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) {
        throw new Error(`Invalid file size (${bytes.length} bytes)`);
      }

      if (dryRun) {
        uploadedCount += 1;
        console.log(
          `[DRY RUN ${uploadedCount}/${IMAGE_MANIFEST.length}] #${item.num} v${item.view} OK (${contentType}, ${bytes.length}B) -> ${BUCKET}/${item.storagePath}`
        );
        continue;
      }

      const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${item.storagePath}`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': contentType,
          'x-upsert': 'false',
          'cache-control': '3600',
        },
        body: bytes,
      });
      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error(`Storage upload failed (HTTP ${uploadRes.status}): ${errText}`);
      }

      const publicRes = await fetch(
        `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${item.storagePath}`,
        { method: 'HEAD' }
      );
      if (!publicRes.ok) {
        throw new Error(`Public URL verification failed (HTTP ${publicRes.status})`);
      }

      uploadedCount += 1;
      console.log(
        `[UPLOADED ${uploadedCount}/${IMAGE_MANIFEST.length}] #${item.num} v${item.view} -> ${item.storagePath} (${contentType}, ${bytes.length}B)`
      );
    } catch (err) {
      console.error('\nUPLOAD STOPPED ON FAILURE:');
      console.error(`  Product: #${item.num} (${item.model})`);
      console.error(`  View: #${item.view}`);
      console.error(`  Storage path: ${BUCKET}/${item.storagePath}`);
      console.error(`  Reason: ${err.message}`);
      console.error(
        `  Uploaded successfully before failure: ${uploadedCount}/${IMAGE_MANIFEST.length}.`
      );
      if (!dryRun) {
        console.error(
          '  Any previously uploaded images remain intact in Storage (not deleted).'
        );
      }
      process.exit(1);
    }
  }

  if (dryRun) {
    console.log(
      `\nDry run verified ${uploadedCount}/${IMAGE_MANIFEST.length} manifest entries cleanly.`
    );
  } else {
    console.log(
      `\nCompleted ${uploadedCount}/${IMAGE_MANIFEST.length} uploads. Product #01 preserves its 5 existing Nike Air Max SC images, and products/demo/ was preserved.`
    );
  }
}

main().catch((err) => {
  console.error('\nERROR:', err.message);
  process.exit(1);
});
