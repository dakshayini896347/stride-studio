/**
 * Canonical STRIDE STUDIO Footwear Taxonomy & Filter Resolution
 * Maps Audience -> Main Category -> Subcategories cleanly onto existing
 * Supabase `public.categories` rows (parent_id + audience-prefixed slugs).
 */

export const AUDIENCE_META = {
  men: { slug: 'men', label: 'Men', title: "Men's Footwear" },
  women: { slug: 'women', label: 'Women', title: "Women's Footwear" },
  kids: { slug: 'kids', label: 'Kids', title: "Kids' Footwear" },
};

export const FOOTWEAR_TAXONOMY = {
  women: [
    {
      name: 'Heels',
      slug: 'women-heels',
      aliases: ['heels'],
      subcategories: [
        { name: 'Stilettos', slug: 'women-heels-stilettos', aliases: ['stilettos'] },
        { name: 'Block Heels', slug: 'women-heels-block-heels', aliases: ['block-heels'] },
        { name: 'Kitten Heels', slug: 'women-heels-kitten-heels', aliases: ['kitten-heels'] },
        { name: 'Wedges', slug: 'women-heels-wedges', aliases: ['wedges'] },
        { name: 'Platform Heels', slug: 'women-heels-platform-heels', aliases: ['platform-heels'] },
      ],
    },
    {
      name: 'Flats',
      slug: 'women-flats',
      aliases: ['flats'],
      subcategories: [
        { name: 'Ballet Flats', slug: 'women-flats-ballet-flats', aliases: ['ballet-flats'] },
        { name: 'Ballerinas', slug: 'women-flats-ballerinas', aliases: ['ballerinas'] },
        { name: 'Loafers', slug: 'women-flats-loafers', aliases: ['loafers'] },
        { name: 'Moccasins', slug: 'women-flats-moccasins', aliases: ['moccasins'] },
        { name: 'Juttis', slug: 'women-flats-juttis', aliases: ['juttis'] },
      ],
    },
    {
      name: 'Sandals',
      slug: 'women-sandals',
      aliases: ['sandals'],
      subcategories: [
        { name: 'Flat Sandals', slug: 'women-sandals-flat-sandals', aliases: ['flat-sandals'] },
        { name: 'Strappy Sandals', slug: 'women-sandals-strappy-sandals', aliases: ['strappy-sandals'] },
        { name: 'Gladiator Sandals', slug: 'women-sandals-gladiator-sandals', aliases: ['gladiator-sandals'] },
        { name: 'Slingback Sandals', slug: 'women-sandals-slingback-sandals', aliases: ['slingback-sandals'] },
        { name: 'Slides', slug: 'women-sandals-slides', aliases: ['slides'] },
      ],
    },
    {
      name: 'Sneakers',
      slug: 'women-sneakers',
      aliases: ['sneakers', 'women-sports-shoes', 'women-casual-shoes', 'running-shoes'],
      subcategories: [
        { name: 'Casual Sneakers', slug: 'women-sneakers-casual-sneakers', aliases: ['casual-sneakers', 'women-casual-shoes'] },
        { name: 'Chunky Sneakers', slug: 'women-sneakers-chunky-sneakers', aliases: ['chunky-sneakers'] },
        { name: 'Platform Sneakers', slug: 'women-sneakers-platform-sneakers', aliases: ['platform-sneakers'] },
        { name: 'Sports Sneakers', slug: 'women-sneakers-sports-sneakers', aliases: ['sports-sneakers', 'women-sports-shoes', 'running-shoes'] },
        { name: 'Slip-on Sneakers', slug: 'women-sneakers-slip-on-sneakers', aliases: ['slip-on-sneakers'] },
      ],
    },
    {
      name: 'Boots',
      slug: 'women-boots',
      aliases: ['boots'],
      subcategories: [
        { name: 'Ankle Boots', slug: 'women-boots-ankle-boots', aliases: ['ankle-boots'] },
        { name: 'Knee-high Boots', slug: 'women-boots-knee-high-boots', aliases: ['knee-high-boots'] },
        { name: 'Chelsea Boots', slug: 'women-boots-chelsea-boots', aliases: ['chelsea-boots'] },
        { name: 'Combat Boots', slug: 'women-boots-combat-boots', aliases: ['combat-boots'] },
      ],
    },
    {
      name: 'Slippers',
      slug: 'women-slippers',
      aliases: ['slippers'],
      subcategories: [
        { name: 'Flip-flops', slug: 'women-slippers-flip-flops', aliases: ['flip-flops'] },
        { name: 'Indoor Slippers', slug: 'women-slippers-indoor-slippers', aliases: ['indoor-slippers'] },
        { name: 'Casual Slides', slug: 'women-slippers-casual-slides', aliases: ['casual-slides'] },
        { name: 'Comfort Slippers', slug: 'women-slippers-comfort-slippers', aliases: ['comfort-slippers'] },
      ],
    },
    {
      name: 'Ethnic Footwear',
      slug: 'women-ethnic-footwear',
      aliases: ['ethnic-footwear'],
      subcategories: [
        { name: 'Punjabi Juttis', slug: 'women-ethnic-footwear-punjabi-juttis', aliases: ['punjabi-juttis'] },
        { name: 'Mojaris', slug: 'women-ethnic-footwear-mojaris', aliases: ['mojaris'] },
        { name: 'Kolhapuri Chappals', slug: 'women-ethnic-footwear-kolhapuri-chappals', aliases: ['kolhapuri-chappals'] },
        { name: 'Embroidered Flats', slug: 'women-ethnic-footwear-embroidered-flats', aliases: ['embroidered-flats'] },
      ],
    },
  ],

  men: [
    {
      name: 'Sneakers',
      slug: 'men-sneakers',
      aliases: ['sneakers'],
      subcategories: [
        { name: 'Casual', slug: 'men-sneakers-casual', aliases: ['casual'] },
        { name: 'Sports', slug: 'men-sneakers-sports', aliases: ['sports'] },
        { name: 'High-top', slug: 'men-sneakers-high-top', aliases: ['high-top'] },
        { name: 'Low-top', slug: 'men-sneakers-low-top', aliases: ['low-top'] },
        { name: 'Slip-on', slug: 'men-sneakers-slip-on', aliases: ['slip-on'] },
        { name: 'Chunky', slug: 'men-sneakers-chunky', aliases: ['chunky'] },
      ],
    },
    {
      name: 'Formal Shoes',
      slug: 'men-formal-shoes',
      aliases: ['formal-shoes'],
      subcategories: [
        { name: 'Oxford', slug: 'men-formal-shoes-oxford', aliases: ['oxford', 'oxford-shoes'] },
        { name: 'Derby', slug: 'men-formal-shoes-derby', aliases: ['derby', 'derby-shoes'] },
        { name: 'Brogues', slug: 'men-formal-shoes-brogues', aliases: ['brogues'] },
        { name: 'Monk Strap', slug: 'men-formal-shoes-monk-strap', aliases: ['monk-strap'] },
        { name: 'Formal Loafers', slug: 'men-formal-shoes-formal-loafers', aliases: ['formal-loafers'] },
      ],
    },
    {
      name: 'Casual Shoes',
      slug: 'men-casual-shoes',
      aliases: ['casual-shoes', 'men-loafers', 'loafers'],
      subcategories: [
        { name: 'Casual Loafers', slug: 'men-casual-shoes-casual-loafers', aliases: ['casual-loafers', 'men-loafers', 'loafers'] },
        { name: 'Moccasins', slug: 'men-casual-shoes-moccasins', aliases: ['moccasins'] },
        { name: 'Boat Shoes', slug: 'men-casual-shoes-boat-shoes', aliases: ['boat-shoes'] },
        { name: 'Canvas Shoes', slug: 'men-casual-shoes-canvas-shoes', aliases: ['canvas-shoes'] },
        { name: 'Slip-on Shoes', slug: 'men-casual-shoes-slip-on-shoes', aliases: ['slip-on-shoes'] },
      ],
    },
    {
      name: 'Sandals',
      slug: 'men-sandals',
      aliases: ['sandals'],
      subcategories: [
        { name: 'Casual', slug: 'men-sandals-casual', aliases: ['casual'] },
        { name: 'Sports', slug: 'men-sandals-sports', aliases: ['sports'] },
        { name: 'Leather', slug: 'men-sandals-leather', aliases: ['leather'] },
        { name: 'Strap Sandals', slug: 'men-sandals-strap-sandals', aliases: ['strap-sandals'] },
        { name: 'Slides', slug: 'men-sandals-slides', aliases: ['slides'] },
      ],
    },
    {
      name: 'Slippers',
      slug: 'men-slippers',
      aliases: ['slippers'],
      subcategories: [
        { name: 'Flip-flops', slug: 'men-slippers-flip-flops', aliases: ['flip-flops'] },
        { name: 'Casual Slippers', slug: 'men-slippers-casual-slippers', aliases: ['casual-slippers'] },
        { name: 'Indoor Slippers', slug: 'men-slippers-indoor-slippers', aliases: ['indoor-slippers'] },
        { name: 'Comfort Slides', slug: 'men-slippers-comfort-slides', aliases: ['comfort-slides'] },
      ],
    },
    {
      name: 'Boots',
      slug: 'men-boots',
      aliases: ['boots'],
      subcategories: [
        { name: 'Chelsea', slug: 'men-boots-chelsea', aliases: ['chelsea', 'chelsea-boots'] },
        { name: 'Ankle', slug: 'men-boots-ankle', aliases: ['ankle', 'ankle-boots'] },
        { name: 'Chukka', slug: 'men-boots-chukka', aliases: ['chukka'] },
        { name: 'Combat', slug: 'men-boots-combat', aliases: ['combat', 'combat-boots'] },
        { name: 'Hiking', slug: 'men-boots-hiking', aliases: ['hiking'] },
      ],
    },
    {
      name: 'Sports Footwear',
      slug: 'men-sports-shoes',
      aliases: ['sports-footwear', 'sports-shoes', 'running-shoes'],
      subcategories: [
        { name: 'Running', slug: 'men-sports-shoes-running', aliases: ['running', 'running-shoes'] },
        { name: 'Walking', slug: 'men-sports-shoes-walking', aliases: ['walking'] },
        { name: 'Training', slug: 'men-sports-shoes-training', aliases: ['training'] },
        { name: 'Gym', slug: 'men-sports-shoes-gym', aliases: ['gym'] },
        { name: 'Football Shoes', slug: 'men-sports-shoes-football-shoes', aliases: ['football-shoes', 'football'] },
      ],
    },
  ],

  kids: [
    {
      name: 'School Shoes',
      slug: 'kids-school-shoes',
      aliases: ['school-shoes'],
      subcategories: [
        { name: 'Black School Shoes', slug: 'kids-school-shoes-black-school-shoes', aliases: ['black-school-shoes'] },
        { name: 'Velcro', slug: 'kids-school-shoes-velcro', aliases: ['velcro'] },
        { name: 'Lace-up', slug: 'kids-school-shoes-lace-up', aliases: ['lace-up'] },
        { name: 'Formal School Shoes', slug: 'kids-school-shoes-formal-school-shoes', aliases: ['formal-school-shoes'] },
      ],
    },
    {
      name: 'Sneakers',
      slug: 'kids-sneakers',
      aliases: ['sneakers', 'kids-casual-shoes'],
      subcategories: [
        { name: 'Casual', slug: 'kids-sneakers-casual', aliases: ['casual', 'kids-casual-shoes'] },
        { name: 'Sports', slug: 'kids-sneakers-sports', aliases: ['sports'] },
        { name: 'Light-up', slug: 'kids-sneakers-light-up', aliases: ['light-up', 'light-up-sneakers'] },
        { name: 'High-top', slug: 'kids-sneakers-high-top', aliases: ['high-top'] },
        { name: 'Slip-on', slug: 'kids-sneakers-slip-on', aliases: ['slip-on'] },
      ],
    },
    {
      name: 'Sandals',
      slug: 'kids-sandals',
      aliases: ['sandals'],
      subcategories: [
        { name: 'Casual', slug: 'kids-sandals-casual', aliases: ['casual'] },
        { name: 'Velcro', slug: 'kids-sandals-velcro', aliases: ['velcro'] },
        { name: 'Sports', slug: 'kids-sandals-sports', aliases: ['sports'] },
        { name: 'Strap Sandals', slug: 'kids-sandals-strap-sandals', aliases: ['strap-sandals'] },
      ],
    },
    {
      name: 'Slippers',
      slug: 'kids-slippers',
      aliases: ['slippers'],
      subcategories: [
        { name: 'Flip-flops', slug: 'kids-slippers-flip-flops', aliases: ['flip-flops'] },
        { name: 'Cartoon Slippers', slug: 'kids-slippers-cartoon-slippers', aliases: ['cartoon-slippers'] },
        { name: 'Indoor Slippers', slug: 'kids-slippers-indoor-slippers', aliases: ['indoor-slippers'] },
        { name: 'Slides', slug: 'kids-slippers-slides', aliases: ['slides'] },
      ],
    },
    {
      name: 'Sports Shoes',
      slug: 'kids-sports-shoes',
      aliases: ['sports-shoes', 'sports-footwear'],
      subcategories: [
        { name: 'Running', slug: 'kids-sports-shoes-running', aliases: ['running', 'running-shoes'] },
        { name: 'Walking', slug: 'kids-sports-shoes-walking', aliases: ['walking'] },
        { name: 'Training', slug: 'kids-sports-shoes-training', aliases: ['training'] },
      ],
    },
    {
      name: 'Boots',
      slug: 'kids-boots',
      aliases: ['boots'],
      subcategories: [
        { name: 'Ankle', slug: 'kids-boots-ankle', aliases: ['ankle'] },
        { name: 'Rain', slug: 'kids-boots-rain', aliases: ['rain', 'rain-boots'] },
        { name: 'Winter Boots', slug: 'kids-boots-winter-boots', aliases: ['winter-boots'] },
      ],
    },
    {
      name: 'Party Wear Footwear',
      slug: 'kids-party-wear-footwear',
      aliases: ['party-wear-footwear'],
      subcategories: [
        { name: 'Fancy Shoes', slug: 'kids-party-wear-footwear-fancy-shoes', aliases: ['fancy-shoes'] },
        { name: 'Party Wear Sandals', slug: 'kids-party-wear-footwear-party-wear-sandals', aliases: ['party-wear-sandals'] },
        { name: 'Ballet Flats', slug: 'kids-party-wear-footwear-ballet-flats', aliases: ['ballet-flats'] },
        { name: 'Dress Shoes', slug: 'kids-party-wear-footwear-dress-shoes', aliases: ['dress-shoes'] },
      ],
    },
    {
      name: 'Baby Footwear',
      slug: 'kids-baby-footwear',
      aliases: ['baby-footwear'],
      subcategories: [
        { name: 'Baby Booties', slug: 'kids-baby-footwear-baby-booties', aliases: ['baby-booties'] },
        { name: 'Soft Sole Shoes', slug: 'kids-baby-footwear-soft-sole-shoes', aliases: ['soft-sole-shoes'] },
        { name: 'Pre-walker Shoes', slug: 'kids-baby-footwear-pre-walker-shoes', aliases: ['pre-walker-shoes'] },
        { name: 'Baby Sandals', slug: 'kids-baby-footwear-baby-sandals', aliases: ['baby-sandals'] },
      ],
    },
  ],
};

/**
 * Normalizes a requested audience/category/subcategory URL triple to:
 * - resolved audience (`'men' | 'women' | 'kids' | 'all'`)
 * - `audienceCategoryIds`: DB UUIDs required for audience match (if audience set)
 * - `categoryMatchIds`: DB UUIDs for main category (including children) or exact subcategory
 * - `unmatchedFilter`: true when an explicit category/subcategory slug was requested that has no active DB rows yet
 * - display labels for headings & breadcrumbs
 */
export function resolveCategoryFilter({
  audience = 'all',
  typeSlug = 'all',
  subSlug = 'all',
  categories = [],
} = {}) {
  const normalizedAud = String(audience || 'all').trim().toLowerCase();
  const normalizedType = String(typeSlug || 'all').trim().toLowerCase();
  const normalizedSub = String(subSlug || 'all').trim().toLowerCase();

  const catBySlug = new Map();
  const childrenByParentId = new Map();
  for (const cat of categories) {
    if (!cat?.id || !cat.slug) continue;
    catBySlug.set(cat.slug.toLowerCase(), cat);
    if (cat.parent_id) {
      const arr = childrenByParentId.get(cat.parent_id) || [];
      arr.push(cat);
      childrenByParentId.set(cat.parent_id, arr);
    }
  }

  let effectiveAudience = normalizedAud;
  if (effectiveAudience === 'all') {
    for (const aud of ['men', 'women', 'kids']) {
      if (normalizedType.startsWith(`${aud}-`) || normalizedSub.startsWith(`${aud}-`)) {
        effectiveAudience = aud;
        break;
      }
    }
  }

  const audienceCategoryIds = [];
  if (effectiveAudience !== 'all') {
    const audRow = catBySlug.get(effectiveAudience);
    if (audRow) {
      audienceCategoryIds.push(audRow.id);
    } else {
      return {
        effectiveAudience,
        resolvedMainSlug: normalizedType,
        resolvedSubSlug: normalizedSub,
        audienceCategoryIds: [],
        categoryMatchIds: [],
        unmatchedFilter: true,
        mainLabel: null,
        subLabel: null,
      };
    }
  }

  // Build lookup helper for taxonomy entry (scoped by effectiveAudience or across all audiences)
  const audienceKeys =
    effectiveAudience !== 'all' && FOOTWEAR_TAXONOMY[effectiveAudience]
      ? [effectiveAudience]
      : ['men', 'women', 'kids'];

  function findMainEntries(slugOrAlias) {
    if (!slugOrAlias || slugOrAlias === 'all') return [];
    const results = [];
    for (const aud of audienceKeys) {
      for (const main of FOOTWEAR_TAXONOMY[aud]) {
        if (
          main.slug === slugOrAlias ||
          main.aliases.includes(slugOrAlias) ||
          main.slug === `${aud}-${slugOrAlias}`
        ) {
          results.push({ aud, main });
        }
      }
    }
    return results;
  }

  function findSubEntries(slugOrAlias, mainEntryList) {
    if (!slugOrAlias || slugOrAlias === 'all') return [];
    const pool =
      mainEntryList.length > 0
        ? mainEntryList
        : audienceKeys.flatMap((aud) =>
            FOOTWEAR_TAXONOMY[aud].map((main) => ({ aud, main }))
          );
    const matches = [];
    for (const { aud, main } of pool) {
      for (const sub of main.subcategories) {
        if (
          sub.slug === slugOrAlias ||
          sub.aliases.includes(slugOrAlias) ||
          sub.slug === `${main.slug}-${slugOrAlias}`
        ) {
          matches.push({ aud, main, sub });
        }
      }
    }
    return matches;
  }

  // Case 1: Subcategory is requested explicitly
  if (normalizedSub !== 'all') {
    const mainEntries = findMainEntries(normalizedType);
    const subEntries = findSubEntries(normalizedSub, mainEntries);

    const matchedIds = new Set();
    let subLabel = null;
    let mainLabel = mainEntries[0]?.main.name || null;
    let resolvedMainSlug = mainEntries[0]?.main.slug || normalizedType;
    let resolvedSubSlug = normalizedSub;

    if (subEntries.length > 0) {
      subLabel = subEntries[0].sub.name;
      mainLabel = mainLabel || subEntries[0].main.name;
      resolvedMainSlug = mainEntries[0]?.main.slug || subEntries[0].main.slug;
      resolvedSubSlug = subEntries[0].sub.slug;

      for (const { sub } of subEntries) {
        const directRow = catBySlug.get(sub.slug);
        if (directRow) matchedIds.add(directRow.id);
        for (const alias of sub.aliases) {
          const aliasRow = catBySlug.get(alias);
          // Only match shared aliases directly (`running-shoes`, `men-loafers`, `women-sports-shoes`, etc.),
          // never fall back to the parent main category when a child subcategory was requested.
          if (aliasRow && aliasRow.slug !== resolvedMainSlug) {
            matchedIds.add(aliasRow.id);
          }
        }
      }
    } else {
      const rawSubRow = catBySlug.get(normalizedSub);
      if (rawSubRow) {
        matchedIds.add(rawSubRow.id);
        subLabel = rawSubRow.name;
      }
    }

    return {
      effectiveAudience,
      resolvedMainSlug,
      resolvedSubSlug,
      audienceCategoryIds,
      categoryMatchIds: Array.from(matchedIds),
      unmatchedFilter: matchedIds.size === 0,
      mainLabel,
      subLabel,
    };
  }

  // Case 2: Main category (or shared unprefixed slug like `heels`, `boots`, `sandals`, `running-shoes`)
  if (normalizedType !== 'all') {
    const mainEntries = findMainEntries(normalizedType);
    const matchedIds = new Set();
    let mainLabel = null;
    let resolvedMainSlug = normalizedType;

    // Collect DB rows from taxonomy main + aliases + all descendant subcategories
    const addWithDescendants = (catRow) => {
      if (!catRow) return;
      matchedIds.add(catRow.id);
      const children = childrenByParentId.get(catRow.id) || [];
      for (const child of children) {
        matchedIds.add(child.id);
      }
    };

    if (mainEntries.length > 0) {
      resolvedMainSlug =
        mainEntries.length === 1 ? mainEntries[0].main.slug : normalizedType;
      mainLabel = mainEntries[0].main.name;

      for (const { main } of mainEntries) {
        addWithDescendants(catBySlug.get(main.slug));
        for (const alias of main.aliases) {
          const aliasRow = catBySlug.get(alias);
          if (aliasRow) addWithDescendants(aliasRow);
        }
        for (const sub of main.subcategories) {
          const subRow = catBySlug.get(sub.slug);
          if (subRow) matchedIds.add(subRow.id);
        }
      }
    }

    // Also include direct exact DB slug match (e.g., `men-loafers`, `running-shoes`, or admin-created category)
    const exactDbRow = catBySlug.get(normalizedType);
    if (exactDbRow) {
      addWithDescendants(exactDbRow);
      if (!mainLabel) mainLabel = exactDbRow.name;
    }

    return {
      effectiveAudience,
      resolvedMainSlug,
      resolvedSubSlug: 'all',
      audienceCategoryIds,
      categoryMatchIds: Array.from(matchedIds),
      unmatchedFilter: matchedIds.size === 0,
      mainLabel,
      subLabel: null,
    };
  }

  // Case 3: Audience only (or unfiltered All Footwear)
  return {
    effectiveAudience,
    resolvedMainSlug: 'all',
    resolvedSubSlug: 'all',
    audienceCategoryIds,
    categoryMatchIds: [],
    unmatchedFilter: false,
    mainLabel: null,
    subLabel: null,
  };
}

export function getMainCategoriesForAudience(audience) {
  const aud = String(audience || '').trim().toLowerCase();
  if (FOOTWEAR_TAXONOMY[aud]) {
    return FOOTWEAR_TAXONOMY[aud];
  }
  return ['men', 'women', 'kids'].flatMap((a) =>
    FOOTWEAR_TAXONOMY[a].map((main) => ({
      ...main,
      displayName: `${AUDIENCE_META[a].label} · ${main.name}`,
    }))
  );
}

export function getSubcategoriesForSelection(audience, typeSlug) {
  if (!typeSlug || typeSlug === 'all') return [];
  const aud = String(audience || '').trim().toLowerCase();
  const normType = String(typeSlug).trim().toLowerCase();
  const keys = FOOTWEAR_TAXONOMY[aud] ? [aud] : ['men', 'women', 'kids'];

  for (const key of keys) {
    for (const main of FOOTWEAR_TAXONOMY[key]) {
      if (
        main.slug === normType ||
        main.aliases.includes(normType) ||
        main.slug === `${key}-${normType}`
      ) {
        return main.subcategories;
      }
    }
  }
  return [];
}

export function buildCategoryBrowseUrl({ audience = 'all', type = 'all', sub = 'all' } = {}) {
  const aud = String(audience || 'all').trim().toLowerCase();
  const params = new URLSearchParams();
  if (type && type !== 'all') params.set('type', type);
  if (sub && sub !== 'all') params.set('sub', sub);
  const qs = params.toString();

  if (aud === 'men' || aud === 'women' || aud === 'kids') {
    return qs ? `/${aud}?${qs}` : `/${aud}`;
  }
  return qs ? `/shop?${qs}` : '/shop';
}
