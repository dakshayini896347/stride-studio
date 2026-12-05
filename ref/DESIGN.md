# DESIGN.md --- Sneaker E-commerce Store

> **Design blueprint · Reference-led, original brand direction**
>
> **Reference analyzed:** Uploaded "KICKZ" sneaker-store homepage
> screenshot (736 × 1104 px image). **Working project assumption:** A
> direct-to-consumer sneaker and streetwear footwear store. The brand
> name is intentionally a placeholder; replace it with the project's
> actual brand name. **Status:** Design specification only. No
> implementation or code is included.

------------------------------------------------------------------------

## 0. How to read this specification

This document separates three evidence levels:

-   **Visible:** Directly observable in the supplied screenshot.
-   **Estimated:** Approximate values inferred from the screenshot. They
    are design starting points, not measured source values.
-   **Recommended:** Proposed improvements or behaviors for the new
    store. These are not claims about the reference website.

The uploaded image is a portrait screenshot of a desktop-style
storefront composition, approximately 736 × 1104 pixels. It shows the
homepage only. It does not establish the original website's responsive
breakpoints, exact font files, actual spacing tokens, interaction
behavior, checkout flow, or accessibility implementation. Those are
therefore specified below as recommendations.

### Brand and product assumptions

The screenshot depicts sneakers, sneaker categories, footwear product
cards, footwear brands, sale promotions and sneaker-focused navigation.
This blueprint therefore assumes the new project also sells sneakers /
footwear. It does **not** assume the new store is affiliated with KICKZ
or any brands shown in the reference.

Use original brand naming, logo artwork, copy, photography and product
assets. Do not reuse the KICKZ logo, Nike / Adidas / Jordan / Puma /
Vans / Reebok marks, product photographs, or other third-party assets
without appropriate rights.

------------------------------------------------------------------------

# 1. Design philosophy and visual direction

## 1.1 Design concept

Create a **high-contrast urban sneaker storefront** that combines:

-   Sport-inspired energy and streetwear attitude.
-   Premium product photography and strong product visibility.
-   A clean, commerce-first structure that makes shopping easy.
-   Editorial hero storytelling balanced with practical category and
    product discovery.
-   Restrained red accents to create urgency and brand recognition.
-   Clear service assurances that build confidence before purchase.

The intended impression is: **bold, athletic, modern, confident,
trustworthy and easy to shop.**

## 1.2 What to preserve from the reference

The most distinctive visible characteristics are:

1.  A slim black announcement strip at the very top.
2.  A white navigation header with a bold wordmark, category links,
    search and shopping utility icons.
3.  A large dark hero banner with a large sneaker image, oversized white
    headline and red discount accent.
4.  A light service-benefits strip immediately below the hero.
5.  A category-card row with product imagery.
6.  A featured sneaker grid with price, review stars, labels and quick
    cart actions.
7.  Two wide promotional banners with contrasting visual treatments.
8.  A brand-logo strip.
9.  A dark newsletter panel and multi-column dark footer.

Preserve this overall sequence and visual rhythm, but create original
content, brand personality and component details.

## 1.3 Recommended improvements

-   Make the main call-to-action and shopping routes clearer.
-   Avoid making the homepage too dense on small screens.
-   Use consistent product image framing and consistent card heights.
-   Make sale labels informative rather than relying on color alone.
-   Add visible keyboard focus and accessible labels to icon-only
    controls.
-   Use real filter, sort, wishlist and cart states; do not present
    decorative controls as functional.
-   Keep animation subtle and respect reduced-motion preferences.
-   Keep product imagery sharp, optimized and visually consistent.

## 1.4 Brand personality

  -----------------------------------------------------------------------
  Attribute                           Direction
  ----------------------------------- -----------------------------------
  Bold                                Strong headings, dark hero and
                                      clear contrast

  Athletic                            Motion-inspired imagery and concise
                                      energetic copy

  Premium                             Carefully art-directed photography
                                      and consistent spacing

  Accessible                          Simple navigation, readable text
                                      and clear controls

  Trustworthy                         Shipping, returns, authenticity and
                                      support information
  -----------------------------------------------------------------------

Avoid an overly futuristic, glass-heavy or neon aesthetic. The reference
is primarily a crisp, flat, high-contrast retail interface.

------------------------------------------------------------------------

# 2. Visual evidence and design interpretation

## 2.1 Directly visible in the screenshot

-   Black top announcement bar with small white service messages and
    icons.
-   White main header and navigation.
-   Dark charcoal / nearly black hero region.
-   White uppercase hero headline.
-   Red accent for selected navigation, sale messaging and primary CTA.
-   White and pale-gray content surfaces.
-   Six category tiles in one desktop row.
-   Six featured product cards in one desktop row.
-   Two side-by-side promotional banners.
-   Brand logos on a white background.
-   Dark newsletter and footer sections.
-   Product cards use product cut-outs on light backgrounds.
-   Small ratings, prices, sale labels and cart icons are shown.
-   The overall layout is centered with consistent horizontal page
    margins.

## 2.2 Estimated rather than exact

All values below are proposed starting values inferred from the
screenshot's visual proportions. They are not extracted source design
tokens.

-   Main content width: approximately 1200--1320 px on large desktop.
-   Header height: approximately 68--76 px, excluding announcement
    strip.
-   Announcement strip: approximately 24--30 px.
-   Hero height: approximately 300--360 px on desktop.
-   Main content horizontal gutter: approximately 24--32 px desktop.
-   Product card radius: approximately 6--10 px.
-   Category tile radius: approximately 8--12 px.
-   Primary red: approximately `#E63232`.
-   Main black: approximately `#0C0C0E`.
-   Light surface: approximately `#F2F2F2`.
-   Body text: approximately 12--16 px in the screenshot's compact
    desktop composition.
-   Hero headline: approximately 38--46 px in the displayed image; scale
    responsively.

## 2.3 Not established by the screenshot

The screenshot does not reveal:

-   Exact font family or font licensing.
-   Exact CSS values, layout implementation or component framework.
-   Hover, focus, click, loading or error states.
-   Whether the header is sticky.
-   Whether category tiles scroll or link to category pages.
-   Whether product quick-add opens a modal, drawer or adds directly.
-   Actual responsive behavior on tablet and mobile.
-   Actual filter, search, wishlist, authentication or checkout
    behavior.
-   Animation timing, easing curves or accessibility compliance.

This document defines recommended behavior for those missing states.

------------------------------------------------------------------------

# 3. Complete color system

The palette below is an **estimated and recommended interpretation** of
the screenshot. Validate it against the actual brand identity before
implementation.

## 3.1 Core tokens

  -----------------------------------------------------------------------------
  Token                         HEX                     Purpose
  ----------------------------- ----------------------- -----------------------
  `color-brand-primary`         `#E63232`               Main CTA, sale accents,
                                                        active navigation

  `color-brand-primary-hover`   `#C9252B`               Hover / pressed CTA

  `color-brand-primary-soft`    `#FCEAEA`               Soft sale or
                                                        selected-state
                                                        background

  `color-ink`                   `#0C0C0E`               Main text, dark
                                                        sections, footer

  `color-ink-secondary`         `#29292D`               Secondary dark surface

  `color-text`                  `#171719`               Primary text on light
                                                        surfaces

  `color-text-muted`            `#66666B`               Supporting text

  `color-text-inverse`          `#FFFFFF`               Text on dark surfaces

  `color-background`            `#FFFFFF`               Main page background

  `color-surface`               `#F4F4F4`               Product cards and
                                                        category tiles

  `color-surface-alt`           `#EDEDED`               Secondary panels and
                                                        separators

  `color-border`                `#DDDDDF`               Borders and dividers

  `color-rating`                `#E5B52B`               Review stars

  `color-success`               `#18794E`               Successful cart / form
                                                        feedback

  `color-error`                 `#B42318`               Validation and error
                                                        feedback
  -----------------------------------------------------------------------------

## 3.2 Usage rules

-   Use white and near-white for the majority of shopping surfaces.
-   Use near-black for the hero, announcement strip, newsletter and
    footer.
-   Reserve red for primary actions, selected states, promotions and
    sale information.
-   Do not use red for every link or icon; preserve its significance.
-   Use rating gold only for rating visuals.
-   Ensure text and controls meet WCAG contrast requirements; do not
    rely on color alone to communicate sale, errors or selection.

## 3.3 Recommended distribution

Approximate visual distribution, not a strict pixel ratio:

-   65--75% white / light neutral.
-   18--25% black / charcoal.
-   5--10% red and other accent colors.

------------------------------------------------------------------------

# 4. Typography system

The screenshot uses a bold, condensed-looking uppercase display style
for the hero and compact sans-serif styling for navigation and product
information. The exact typeface is not identifiable from the screenshot.

## 4.1 Recommended font direction

Use a two-family system:

-   **Display / headings:** `Barlow Condensed` or `Oswald` for a sporty,
    compact headline style.
-   **UI / body:** `Inter` for readable navigation, prices, labels,
    product descriptions and forms.

Choose one display family and one UI family; do not mix multiple
decorative typefaces.

## 4.2 Type scale

Recommended desktop starting scale:

  Role                        Size     Weight   Line height
  -------------------- ----------- ---------- -------------
  Hero heading           48--64 px   700--800    0.95--1.05
  Page heading           30--36 px        700           1.1
  Section heading        20--24 px        700           1.2
  Product name           13--15 px        600           1.3
  Product price          14--16 px        700           1.2
  Navigation             12--14 px        600           1.0
  Body                   14--16 px   400--500           1.5
  Caption / metadata     11--12 px   400--500          1.35
  Badge                  10--11 px        700           1.0

These are recommended design values, not measured screenshot values.

## 4.3 Typography behavior

-   Hero headings: uppercase, tight line-height, strong weight.
-   Section titles: uppercase or title case; use one convention
    consistently.
-   Product names: sentence case and limited to two lines.
-   Prices: visually prominent; sale price should be more prominent than
    the crossed-out original price.
-   Supporting copy: avoid all caps for long sentences.
-   Avoid tiny legal, delivery or product metadata text.
-   Use tabular numerals for prices, ratings and quantities where
    possible.

------------------------------------------------------------------------

# 5. Spacing, grid and layout system

## 5.1 Spacing scale

Use a consistent 4 px base scale.

  Token          Value
  ------------ -------
  `space-1`       4 px
  `space-2`       8 px
  `space-3`      12 px
  `space-4`      16 px
  `space-5`      20 px
  `space-6`      24 px
  `space-8`      32 px
  `space-10`     40 px
  `space-12`     48 px
  `space-16`     64 px
  `space-20`     80 px

## 5.2 Page container

Recommended layout:

-   Large desktop maximum content width: 1280 px.
-   Center the content container.
-   Desktop side gutters: 24--32 px.
-   Tablet side gutters: 20--24 px.
-   Mobile side gutters: 16 px.
-   Section vertical spacing: 28--48 px desktop and 24--32 px mobile.
-   Keep consistent alignment between section headings, card grids and
    promotional banners.

## 5.3 Grid behavior

-   Desktop category grid: 6 columns when there is sufficient room.
-   Desktop product grid: 5--6 columns depending on content width.
-   Tablet: 3 columns, optionally 4 on wide tablets.
-   Mobile: 2 columns for product cards.
-   Very narrow mobile: maintain 2 columns only if product images and
    text remain legible; otherwise use a single-column layout for
    special featured content.
-   Avoid horizontal page overflow.

------------------------------------------------------------------------

# 6. Homepage structure and section layouts

Follow the reference's broad section order, adapting the content and
visual identity to the new brand.

## 6.1 Announcement bar

**Purpose:** Communicate key shopping benefits before the shopper
reaches the main navigation.

Recommended content: - Free-shipping threshold. - Returns policy. -
Customer rating or trust message.

Design: - Background: `#0C0C0E`. - Text: white, approximately 10--12
px. - Height: approximately 28 px desktop. - Small line icons with
labels. - Use short, scannable messages. - On mobile, show one concise
message at a time or a simple horizontally rotating message; do not
squeeze all messages into unreadable text.

## 6.2 Main header

**Purpose:** Brand recognition and access to shopping categories.

Desktop structure: - Left: original brand wordmark. - Center: primary
navigation. - Right: search, account, wishlist and cart. - White
background with a subtle bottom border. - Recommended height: 72 px,
estimated.

Navigation examples: - Home - Men - Women - Kids - New arrivals -
Brands - Sale - Journal / Blog

Only include categories the store actually supports.

## 6.3 Hero banner

**Purpose:** Create an immediate emotional connection and direct
visitors to a featured collection.

Composition: - Dark charcoal background. - Text block on the left. -
Large sneaker image on the right. - Small red eyebrow label, such as
"NEW SEASON" or "LATEST DROP". - Large uppercase display headline. - One
or two lines of supporting text. - Primary red CTA and secondary
outlined CTA. - Optional circular discount callout, only when a real
promotion exists.

Recommended desktop height: 320--380 px. Recommended image treatment:
large, high-resolution cut-out or editorial sneaker photography with
sufficient negative space around text.

Do not place text over visually busy parts of the shoe image. Use a
subtle dark overlay only if needed for contrast.

## 6.4 Service-benefits strip

**Purpose:** Reduce purchase hesitation.

Recommended benefits: - Free shipping above a clearly stated
threshold. - Easy returns with a link to the policy. - Authentic
products / quality assurance, if true. - Customer support availability.

Use four equal items on wide screens. On mobile, use a 2 × 2 grid or a
compact horizontal scroller. Each item needs an icon, short title and
supporting detail.

Do not make unverified claims such as "100% authentic" unless the
business can substantiate them.

## 6.5 Shop-by-category section

**Purpose:** Give shoppers fast routes into product collections.

Desktop: - Section heading on the left. - "View all" link on the
right. - Six category tiles in a row when space allows.

Tile content: - Category name. - Optional "Shop now" link. - Product /
lifestyle image. - Light-gray background. - Consistent image placement
and tile dimensions.

Potential categories: - Running - Lifestyle - Basketball - Training -
Skateboarding - New arrivals

Use only categories relevant to the inventory. Each tile should navigate
to a real category listing.

## 6.6 Featured products section

**Purpose:** Surface popular, new or commercially important products.

Recommended product-card content: 1. Product image. 2. Optional label:
New, Best seller or Sale. 3. Product name. 4. Price and optional
previous price. 5. Rating and review count, if genuine. 6. Wishlist
action. 7. Quick-add / cart action where size selection is handled
clearly.

Section heading examples: - Featured sneakers - Best sellers - Latest
drops - Recommended for you

Use a consistent product image aspect ratio, preferably 1:1 or 4:3
depending on the photography. Product image containers should have a
light neutral surface and `object-fit: contain` for isolated shoe
photography.

## 6.7 Promotional banners

The reference uses two side-by-side promotional panels.

Recommended treatment: - Left panel: dark image-led campaign with white
text and red promotion detail. - Right panel: light panel with dark text
and product imagery. - Each panel has one clear CTA. - Use balanced
visual weight and consistent height. - Stack vertically on mobile.

Only display time-limited or discount claims when the offer is real,
current and explained.

## 6.8 Brand / collection strip

Purpose: Help shoppers browse by brand or collection.

-   Use licensed brand marks or original text labels.
-   Keep logo heights visually consistent.
-   Provide accessible text labels.
-   Use a single row on desktop and a scrollable row or compact grid on
    mobile.
-   Do not imply brand authorization or partnership without permission.

## 6.9 Newsletter panel

Design: - Dark background. - Strong short heading, e.g. "Stay in the
loop". - One-line value proposition. - Email input and high-contrast
subscribe CTA. - Social links can sit beside the form on desktop.

Behavior: - Validate email. - Explain what the subscriber will
receive. - Show success and error states. - Provide privacy information
and consent language as required.

## 6.10 Footer

Recommended columns: - Brand summary and social links. - Shop
categories. - Customer service. - Company information. - Contact
information. - Accepted payment methods, only those supported.

Use dark background, white headings, muted body text and subtle
dividers. On mobile, collapse link groups into accessible accordions or
stacked sections.

------------------------------------------------------------------------

# 7. Navigation and header specifications

## 7.1 Desktop navigation

-   Keep primary categories visible without requiring a menu open.
-   Use a clear active state: red text or a short underline.
-   Search field should have a visible label or accessible name.
-   Account, wishlist and cart icons require accessible labels.
-   Cart should display item count when non-zero.
-   Avoid overly tight spacing between icon hit targets.

## 7.2 Mega menu recommendation

For category-heavy inventory, use a structured mega menu:

-   Category links in a clear column layout.
-   Optional featured collection image.
-   New arrivals / sale shortcuts.
-   Keyboard-accessible open and close behavior.
-   Do not require hover alone; support click, tap and keyboard.

The screenshot does not show an open menu; this is a recommended
enhancement.

## 7.3 Search

Recommended behavior: - Search input with clear placeholder,
e.g. "Search sneakers...". - Search suggestions for products and
categories. - Recent searches where appropriate. - Empty, loading and
no-results states. - Search should work by product name, brand, category
and relevant attributes where supported.

## 7.4 Mobile navigation

-   Use a compact header with menu button, centered or left-aligned
    brand mark, and cart.
-   Search can be a dedicated icon that opens a full-width search field
    or search page.
-   Use a slide-in navigation drawer with clear category hierarchy.
-   Ensure the drawer closes with Escape, close button and appropriate
    navigation.
-   Keep touch targets at least 44 × 44 CSS px.

------------------------------------------------------------------------

# 8. Product cards and product display system

## 8.1 Product card anatomy

Recommended structure:

-   Image container.
-   Status badge in the top-left corner.
-   Wishlist control in the top-right corner.
-   Product title.
-   Optional brand / category metadata.
-   Price row.
-   Rating and review count.
-   Optional size quick-select or quick-add action.

## 8.2 Visual specifications

  -----------------------------------------------------------------------
  Element                             Recommendation
  ----------------------------------- -----------------------------------
  Card background                     `#F4F4F4` image surface with white
                                      or neutral card body

  Card radius                         8 px estimated

  Image ratio                         1:1 preferred for isolated footwear

  Image fit                           `contain`

  Internal padding                    10--14 px

  Product title                       13--15 px, semibold

  Price                               14--16 px, bold

  Badge                               Compact uppercase label

  Border                              Optional 1 px subtle border

  Shadow                              None at rest or very subtle
  -----------------------------------------------------------------------

## 8.3 Product image consistency

-   Use the same visual scale for all product images.
-   Keep shoe orientation and crop consistent within a collection.
-   Use neutral backgrounds for catalog images.
-   Use lifestyle photography for editorial campaigns and product detail
    storytelling.
-   Avoid stretching, cropping off important shoe details or mixing
    low-resolution images with sharp images.
-   Provide alternate angles and detail shots on product pages.

## 8.4 Product card states

Define and design: - Default. - Hover / focus. - Wishlisted. - Out of
stock. - Sale. - New arrival. - Quick-add loading. - Added-to-cart
confirmation. - Image loading / fallback.

Do not rely on hover as the only way to expose important actions; mobile
has no hover.

------------------------------------------------------------------------

# 9. Buttons, badges, icons and UI components

## 9.1 Button hierarchy

**Primary button** - Red background. - White text. - Bold compact
label. - Approximate radius: 5--8 px. - Height: 44--48 px. - Clear
hover, focus, active, disabled and loading states.

**Secondary button** - Transparent or white background. - Dark border
and dark text. - Use for secondary hero actions.

**Tertiary / text action** - No filled background. - Underline or subtle
color change on hover. - Use for "View all" and low-priority navigation.

## 9.2 Badges

Recommended variants: - New: dark or red label. - Best seller: black
label. - Sale: red label. - Out of stock: neutral gray label.

Badges should be short, readable and consistent. Include text, not color
alone.

## 9.3 Icons

Use a consistent outline icon family. Recommended visual
characteristics: - 1.5--2 px stroke. - Simple, recognizable
silhouettes. - Consistent optical size. - Avoid mixing filled, outlined
and highly decorative icon sets without a reason.

Icons needed: - Search - Account - Wishlist / heart - Shopping bag /
cart - Menu - Close - Shipping - Returns - Shield / authenticity -
Support / headset - Arrow - Social links

Icon-only controls must have accessible names and visible keyboard
focus.

## 9.4 Borders and radius

Recommended radius scale: - Small controls: 4--6 px. - Product cards and
category tiles: 8 px. - Promotional panels: 8--12 px. - Dialogs /
drawers: 12--16 px.

The screenshot appears relatively square-edged rather than highly
rounded. Avoid excessive pill-shaped cards.

------------------------------------------------------------------------

# 10. Backgrounds, gradients, shadows and depth

## 10.1 Backgrounds

-   Main page: white.
-   Catalog image areas: very light gray.
-   Hero: near-black / charcoal.
-   Newsletter and footer: near-black.
-   Promotional panels: dark image-led and light image-led variants.

## 10.2 Gradients

Use gradients only where they improve legibility or image blending: -
Hero: optional subtle charcoal gradient from text side to image side. -
Promotional image overlay: optional dark-to-transparent gradient behind
text. - Avoid bright multicolor gradients; they do not match the
reference's restrained visual style.

## 10.3 Shadows

The screenshot does not clearly establish strong shadows. Recommended
approach: - Cards: no shadow or a very subtle shadow. - Dropdowns /
menus: moderate soft shadow. - Drawers / modals: shadow or backdrop to
communicate elevation. - Buttons: no heavy glow.

## 10.4 Glass and glow

Glassmorphism and neon glow are not defining features of the reference.
Do not introduce them as global styling. Use conventional opaque
surfaces for shopping controls to preserve clarity and performance.

------------------------------------------------------------------------

# 11. Animation and interaction specifications

The screenshot is static and does not prove any animations. The
following are recommended interactions for the new store.

## 11.1 Motion principles

-   Motion should explain state changes, not decorate every element.
-   Keep interactions quick and predictable.
-   Avoid large movement that delays shopping.
-   Support reduced-motion preferences.
-   Do not animate layout in ways that cause content to jump.

## 11.2 Recommended motion tokens

These are proposed values:

  Interaction                 Duration Easing
  ---------------------- ------------- -------------
  Button hover / press     120--180 ms ease-out
  Icon state               120--180 ms ease-out
  Product image hover      180--250 ms ease-out
  Dropdown / menu          180--220 ms ease-out
  Cart drawer              220--280 ms ease-in-out
  Scroll reveal            300--450 ms ease-out

## 11.3 Recommended interactions

-   Button hover: subtle shade change and slight elevation, not a large
    scale jump.
-   Product image hover: optional alternate image or a very slight zoom.
-   Wishlist: heart state changes with clear feedback.
-   Add to cart: show confirmation and update cart count.
-   Cart drawer: slide in from the right with backdrop and focus
    management.
-   Category card: subtle image scale or border change.
-   Navigation: clear active and focus states.
-   Search: suggestions appear with keyboard navigation.
-   Newsletter: inline success / error feedback.

## 11.4 Scroll behavior

-   Avoid forced smooth scrolling for all navigation.
-   Optional subtle reveal for promotional and editorial sections.
-   Do not hide essential content until animation runs.
-   Avoid parallax on product grids or content that needs fast scanning.

------------------------------------------------------------------------

# 12. Responsive design rules and breakpoints

The supplied screenshot does not show actual responsive states. The
following are recommended breakpoints and layout rules, not observed
behavior.

## 12.1 Breakpoints

  ------------------------------------------------------------------------
  Name                                         Width Main behavior
  --------------------- ---------------------------- ---------------------
  Small mobile                           320--374 px Compact header,
                                                     2-column product grid
                                                     only if readable

  Mobile                                 375--767 px Mobile navigation,
                                                     stacked promotional
                                                     panels

  Tablet                                768--1023 px Reduced navigation /
                                                     menu, 3-column
                                                     product grid

  Desktop                              1024--1279 px Full navigation, 4--5
                                                     product columns

  Large desktop                    1280 px and above Full composition,
                                                     centered max-width
                                                     container
  ------------------------------------------------------------------------

Use content-driven breakpoints where possible; these are starting
points.

## 12.2 Desktop

-   Full announcement bar.
-   Full category navigation.
-   Search and utility icons visible.
-   Hero text and image side by side.
-   Benefits in one row.
-   Category and product grids with multiple columns.
-   Promotional banners side by side.
-   Multi-column footer.

## 12.3 Tablet

-   Reduce navigation density.
-   Use a menu button if all links no longer fit.
-   Hero may use a narrower text block and image.
-   Category grid: 3 columns.
-   Product grid: 3 columns.
-   Promotional panels may remain side by side only when each has enough
    width; otherwise stack.

## 12.4 Mobile

-   Compact announcement strip.
-   Header with menu, logo and cart.
-   Search on a separate row or dedicated search view.
-   Hero text and image should stack or use a carefully composed compact
    overlay.
-   Hero heading should not overlap important product details.
-   Benefits can become a 2 × 2 grid.
-   Category tiles: 2 columns or horizontal scrolling.
-   Product cards: 2 columns with readable names and prices.
-   Promotional panels: stacked.
-   Brand strip: horizontally scrollable or grid-based.
-   Newsletter: stacked input and button.
-   Footer: accordion groups or vertical lists.

## 12.5 Responsive quality rules

-   No horizontal overflow.
-   No clipped product names or prices.
-   No tiny tap targets.
-   Keep image focal points visible.
-   Ensure hero CTA remains visible without excessive scrolling.
-   Test portrait and landscape mobile sizes.
-   Ensure mobile filters and sort controls are easy to reach.

------------------------------------------------------------------------

# 13. Image and asset guidelines

## 13.1 Product photography

-   Prefer high-resolution, well-lit product images.
-   Use consistent background and scale across catalog items.
-   Isolated product shots should generally use `contain`.
-   Lifestyle campaign imagery may use `cover`.
-   Provide multiple views on product detail pages.
-   Avoid using screenshot crops as final production product assets.

## 13.2 Hero imagery

-   Use one high-impact sneaker image or campaign composition.
-   Place the main product away from the text block.
-   Preserve negative space for headline and CTA.
-   Use a dark background or overlay consistent with the brand.
-   Ensure the image remains visually balanced at mobile sizes.

## 13.3 Asset formats and performance

Recommended: - AVIF or WebP for photographic images where supported. -
SVG for original logos and simple icons. - PNG only when transparency or
compatibility requires it. - Use responsive image sizes and modern
lazy-loading for below-the-fold assets. - Provide width and height /
aspect ratio to reduce layout shift. - Use descriptive alt text for
informative images; decorative images should not create redundant
screen-reader output.

## 13.4 Brand assets

Create original: - Wordmark. - Favicon. - Brand icon. - Campaign
graphics. - Social preview image. - Product photography or properly
licensed supplier images.

------------------------------------------------------------------------

# 14. Component design specifications

The following component inventory defines the visual and behavioral
system. It is a design specification, not code.

  Component          Required variants / states
  ------------------ -------------------------------------------------
  Announcement bar   Desktop, mobile, optional rotating message
  Main header        Desktop, compact, mobile
  Navigation item    Default, active, hover, focus
  Mega menu          Closed, open, keyboard-focused
  Search             Empty, typing, suggestions, loading, no results
  Hero banner        Desktop, tablet, mobile
  CTA button         Primary, secondary, text, disabled, loading
  Benefits item      Icon, title, supporting text
  Category tile      Default, hover, focus
  Product card       Default, hover, sale, new, unavailable
  Rating             Rated, unrated, review count
  Price block        Regular, discounted, unavailable
  Wishlist control   Unselected, selected, loading
  Cart control       Empty, count, updated
  Quick-add          Closed, size selection, loading, success, error
  Product gallery    Main image, thumbnails, zoom
  Filter panel       Closed, open, selected filters
  Sort control       Default, selected
  Promo banner       Dark, light, mobile-stacked
  Brand strip        Desktop, scrollable mobile
  Newsletter form    Empty, invalid, submitting, success, error
  Footer             Desktop columns, mobile accordions
  Toast / feedback   Success, warning, error
  Drawer / modal     Open, closed, focus-trapped

## 14.1 Product detail page recommendation

Although not shown in the supplied homepage screenshot, a complete store
needs a consistent product detail experience:

-   Breadcrumbs.
-   Large image gallery with alternate angles.
-   Product name and brand.
-   Price and genuine discount information.
-   Rating and review count.
-   Size selection with size guide.
-   Stock / availability information.
-   Delivery estimate where available.
-   Add-to-cart action.
-   Wishlist action.
-   Product details, materials and care.
-   Returns information.
-   Related products.

For footwear, size selection and stock availability must be clear before
the user adds an item to the cart.

## 14.2 Listing / collection page recommendation

-   Breadcrumbs and collection title.
-   Product count.
-   Filter and sort controls.
-   Filters relevant to sneakers: size, brand, price, color, activity,
    gender / audience and availability.
-   Active filter chips and clear-all action.
-   Responsive filter drawer on mobile.
-   Empty state when no products match.

------------------------------------------------------------------------

# 15. Accessibility and usability guidelines

Target WCAG 2.2 AA where applicable.

## 15.1 Visual accessibility

-   Maintain sufficient text and interface contrast.
-   Do not communicate sale, error or selection by color alone.
-   Support text zoom and browser zoom.
-   Use readable body text; avoid relying on tiny metadata.
-   Ensure focus indicators are visible against both light and dark
    surfaces.

## 15.2 Keyboard accessibility

-   All links, buttons, menus, filters and forms must be keyboard
    operable.
-   Provide logical focus order.
-   Support Escape to close menus, drawers and dialogs.
-   Keep focus inside modal dialogs while open and return focus to the
    trigger when closed.
-   Do not use hover as the only way to reveal controls.

## 15.3 Screen-reader support

-   Use meaningful page headings in a logical hierarchy.
-   Provide accessible names for icon-only controls.
-   Label form fields.
-   Announce cart updates and form results appropriately.
-   Use useful alt text for product images, including product identity
    where known.
-   Hide purely decorative icons from assistive technology.

## 15.4 Shopping usability

-   Keep product name, price, size and availability clear.
-   Make selected size visually and programmatically clear.
-   Explain why a product cannot be added to cart.
-   Show clear cart and checkout feedback.
-   Avoid surprise cart additions or misleading promotional timers.
-   Display shipping, taxes, delivery and return information
    transparently.
-   Preserve cart contents when users navigate between pages.

------------------------------------------------------------------------

# 16. Frontend implementation recommendations

This section records design-system requirements for the future frontend
team or AI coding agent. It intentionally does not prescribe or generate
application code.

## 16.1 Design-system architecture

Organize the future interface around: - Global design tokens. -
Typography styles. - Layout primitives and containers. - Reusable
buttons and form controls. - Navigation components. - Product and
category components. - Promotion and content sections. - Feedback,
drawer and dialog patterns. - Responsive variants.

## 16.2 Source-of-truth rules

-   Keep color, spacing, typography, radius and motion values
    centralized as design tokens.
-   Avoid one-off values when an existing token fits.
-   Keep the same component visually consistent across pages.
-   Document exceptions when a campaign section intentionally differs.
-   Do not duplicate the same component with slightly different styling
    without a design reason.

## 16.3 Commerce state requirements

The visual system must support real states for: - Product
availability. - Product variants and sizes. - Wishlist state. - Cart
quantity. - Search state. - Filter and sort selections. - Loading and
failed requests. - Empty collections. - Newsletter submission. -
Authentication-dependent actions.

Do not make non-functional controls look interactive.

## 16.4 Performance and quality

-   Optimize product and campaign images.
-   Avoid large animation libraries or heavy effects unless justified.
-   Prevent layout shift by reserving image dimensions.
-   Lazy-load below-the-fold imagery.
-   Keep interaction responsive on lower-powered mobile devices.
-   Test with keyboard, touch, mouse and screen readers.
-   Check real content lengths, not just placeholder text.

------------------------------------------------------------------------

# 17. Design quality checklist

Use this checklist before considering the design ready for
implementation.

## Brand and visual identity

-   [ ] The store has an original brand name and logo.
-   [ ] The visual style feels athletic, modern and premium.
-   [ ] The red accent is used consistently and sparingly.
-   [ ] Typography is limited to a coherent font system.
-   [ ] Product photography is consistent and high quality.
-   [ ] Third-party logos and assets are appropriately licensed.

## Layout and hierarchy

-   [ ] Announcement, header and hero have clear hierarchy.
-   [ ] Hero headline and CTA are immediately understandable.
-   [ ] Service benefits are easy to scan.
-   [ ] Category cards have consistent dimensions.
-   [ ] Product grids align and use consistent image ratios.
-   [ ] Promotional banners do not overpower product discovery.
-   [ ] Footer links are organized and readable.

## Components and interactions

-   [ ] Buttons have default, hover, focus, active and disabled states.
-   [ ] Product cards have sale, new and unavailable states.
-   [ ] Search supports empty, loading and no-result states.
-   [ ] Cart and wishlist states are visible.
-   [ ] Size selection is clear on footwear product pages.
-   [ ] Menus and drawers work with keyboard and touch.
-   [ ] Forms show validation and submission feedback.

## Responsive and accessible behavior

-   [ ] Mobile navigation is usable.
-   [ ] Product cards remain readable on mobile.
-   [ ] No horizontal overflow occurs.
-   [ ] Touch targets are sufficiently large.
-   [ ] Contrast is adequate.
-   [ ] Keyboard focus is visible.
-   [ ] Reduced-motion preferences are respected.
-   [ ] Product imagery has appropriate alternative text.

## Performance

-   [ ] Images use suitable modern formats and sizes.
-   [ ] Image dimensions prevent layout shift.
-   [ ] Below-the-fold images are lazy-loaded.
-   [ ] Animations do not block shopping.
-   [ ] The page remains usable on slower mobile connections.

------------------------------------------------------------------------

# 18. Implementation priorities

Prioritize design decisions in this order.

  -----------------------------------------------------------------------
  Priority                Workstream              Why it comes first
  ----------------------- ----------------------- -----------------------
  P0                      Brand identity, tokens  Establishes the visual
                          and typography          foundation

  P0                      Header, navigation and  Defines the first
                          hero                    impression and main
                                                  routes

  P0                      Product cards and       Core shopping discovery
                          product listing         experience

  P0                      Product detail and size Essential for footwear
                          selection               conversion

  P0                      Cart and checkout       Essential shopping
                          visual states           journey

  P1                      Category tiles and      Improves product
                          filters                 discovery

  P1                      Benefits strip and      Reduces uncertainty
                          trust content           

  P1                      Responsive layouts      Makes the experience
                                                  work across devices

  P1                      Accessibility and       Makes the system usable
                          interaction states      and inclusive

  P2                      Promotional campaigns   Supports merchandising
                          and brand strip         

  P2                      Newsletter and advanced Supports retention and
                          footer details          support

  P2                      Decorative motion and   Polish after core
                          advanced effects        usability is complete
  -----------------------------------------------------------------------

Do not spend time perfecting decorative animation before the product
discovery, size selection, cart and checkout experience is clear.

------------------------------------------------------------------------

# 19. Final design direction summary

## Recommended direction

**High-contrast urban sneaker retail --- bold editorial hero + clean
commerce grid.**

The new website should combine: - A dark, dramatic hero with strong
sneaker imagery. - A clean white header and compact navigation. -
Restrained red CTAs and sale accents. - Light neutral category and
product surfaces. - Strong, condensed display typography. - Product
cards that prioritize footwear imagery, price and size / shopping
actions. - Dark campaign and newsletter panels. - A structured footer. -
Responsive layouts that preserve clarity on mobile.

## Reference adaptation principles

1.  Preserve the reference's overall information architecture, not its
    exact artwork.
2.  Create a distinct brand identity and original copy.
3.  Use the reference's dark / light contrast as a starting point, not
    an unchangeable rule.
4.  Improve mobile navigation, product filtering and size selection.
5.  Keep the shopping experience more important than decorative effects.
6.  Treat all numerical design values in this document as recommended
    starting estimates until validated in a real design prototype.

## Open decisions to confirm before visual design is considered final

-   Final brand name and logo.
-   Exact product range: sneakers only, or sneakers plus apparel /
    accessories.
-   Target customer and price positioning.
-   Actual shipping, returns and authenticity policies.
-   Supported brands and legal permission to display their marks.
-   Final color palette and font licensing.
-   Required payment methods and checkout requirements.
-   Product image source and photography standards.

**End of design specification.**
