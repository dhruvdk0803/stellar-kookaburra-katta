/**
 * The pictures that stand for each department: a photograph for its page and a
 * cutout for its tile. A category added in Admin simply uses its own photo.
 */
export interface Department {
  /** A real installation or product photograph, for banners. */
  photo?: string;
  /** Product cut out of its photo, for tiles. */
  art?: string;
  /** The cover photo that `art` stands in for. A different photo chosen in Admin wins. */
  replaces?: string;
  /** What is inside, in a few words, for the home page. */
  note?: string;
}

const photo = (name: string) => `/images/home/photo/${name}.webp`;
const cut = (name: string) => `/images/home/cut/${name}.webp`;

const DEPARTMENTS: Record<string, Department> = {
  'switches-and-accessories': { photo: photo('living'), art: cut('switch'), replaces: '/media/products/switches-and-accessories/accessories/havells-16-a-3-pin-plugtop-987d/01-85c6fcee.webp', note: 'Switches, sockets, plates and MCBs' },
  sunmica: { photo: photo('laminates'), art: cut('laminates'), replaces: '/media/products/sunmica/0-8mm-rockstar/rockstar-0-8mm-1659-sf-mochoa-3ab0/01-94897cca.webp', note: 'Wood, stone and plain, plus door skins' },
  lighting: { photo: photo('lighting'), art: cut('lamp-lantern'), replaces: '/media/products/lighting/glamtubes/havells-aurora-plus-glamtube-20-w-2953/01-685b76b5.webp', note: 'Panels, strips, bulbs and outdoor lights' },
  fans: { photo: photo('fans'), art: cut('fan-ceiling'), replaces: '/media/products/fans/ceiling-fans/havells-airwynn-cabin-ceiling-fan-cd5e/01-e66b2876.webp', note: 'Ceiling, wall, exhaust and table' },
  'louvers-panels': { photo: photo('louvers-room'), art: cut('louvers'), replaces: '/media/products/louvers-panels/charcoal-louvers/gloirio-iris-signature-gl-2101-407a/01-a1619f51.webp', note: 'Charcoal, pastel and flexible' },
  'furniture-fitting': { photo: photo('hinge-oak'), art: cut('hinge'), replaces: '/media/categories/furniture-fitting-a146bf47.webp', note: 'Hinges, drawer slides and lift-ups' },
  'apollo-cpvc-fittings-pipes': { photo: photo('pipes'), art: cut('valve'), replaces: '/media/products/apollo/apollo-cpvc-fittings-pipes/apollo-upvc-sch-40-ball-valve-lh-7e85/01-86bdeb4f.webp', note: 'Pipes, elbows, valves and couplers' },
  'digital-lock': { photo: photo('lock-oak'), art: cut('lock'), replaces: '/media/products/digital-lock/digital-door-lock/dorset-pro-tech-dg-102-mortise-digital-door-lock-e7e7/01-f5d79c7a.webp', note: 'For main doors and glass doors' },
  'digital-push-pull-lock': { photo: photo('lock'), art: cut('lock-pull'), replaces: '/media/products/digital-push-pull-lock/dorset-vogue-dg-400-push-pull-digital-door-lock-2ccd/01-aaee0e54.webp', note: 'Push to go in, pull to come out' },
  'jivanjor-adhesives': { art: cut('buckets'), replaces: '/media/products/jivanjor/jivanjor-adhesives/jivanjor-allrounder-c3ef/01-b1f2b714.webp', note: 'For wood, laminate and PVC' },
  tiling: { art: cut('bag'), replaces: '/media/products/tiling/tile-adhesive/myk-laticrete-313-20kg-a43d/01-ae2371f8.webp', note: 'Tile adhesive and white cement' },
  'kitchen-hardware': { photo: photo('kitchen-drawers'), art: cut('carousel'), replaces: '/media/products/kitchen-hardware/dorset-corner-carousel-fb7d/01-e3d3b103.webp', note: 'Pantry, corner and waste units' },
  'door-locks': { photo: photo('lock-oak'), art: cut('aldrop'), replaces: '/media/products/door-locks/link-sparta-main-door-lock-6-turn-eafd/01-74691f4e.webp', note: 'For the main door' },
  apollo: { photo: photo('pipes') },
  ebco: { photo: photo('lock') },
};

export interface CategoryRef { id?: string; slug: string; parent_id?: string | null }

/** Pictures of a category, or of its nearest parent that has them. */
export function departmentFor(slug: string | null | undefined, categories: readonly CategoryRef[] = []): Department {
  let row = categories.find((item) => item.slug === slug);
  let key = slug ?? '';
  for (let depth = 0; depth < 10; depth += 1) {
    if (DEPARTMENTS[key]) return DEPARTMENTS[key];
    const parent = row?.parent_id ? categories.find((item) => item.id === row!.parent_id) : undefined;
    if (!parent) break;
    row = parent;
    key = parent.slug;
  }
  return {};
}

/** The cutout for a department, unless someone has picked another cover photo in Admin. */
export const departmentArt = (department: Department, cover: string | null | undefined): string | null =>
  department.art && (!cover || cover === department.replaces) ? department.art : null;
