/**
 * Photographs from the brands the shop stocks. Each one shows a product that can
 * be ordered here: `product` is its id, and name and price are read live.
 * These are not Katta's own jobs, and the page never says they are.
 */
export interface Idea {
  photo: string;
  title: string;
  product?: string;
  /** For a photo that shows a whole range rather than one product. */
  range?: { label: string; to: string };
}

export const IDEAS: { room: string; text: string; ideas: [Idea, Idea, Idea] }[] = [
  {
    room: 'At the door',
    text: 'Open with a fingerprint, a code or a card. Check your door’s thickness before you order.',
    ideas: [
      { photo: 'dark-door', title: 'A push-pull lock on dark walnut', product: 'c6fb1394-3f49-46ff-b77c-abd0e02154fc' },
      { photo: 'front-door', title: 'A slim lock on a solid wood door', product: '75edf372-af21-4364-b513-0402e31cf307' },
      { photo: 'glass-door', title: 'A lever lock on a glazed door', product: '03b364ca-0eeb-44ab-a64e-ad400ff5c5ff' },
    ],
  },
  {
    room: 'In the living room',
    text: 'Switches that match the wall, one good fan, and one wall with some texture.',
    ideas: [
      { photo: 'green-room', title: 'Dark plates on a dark wall', range: { label: 'Havells Magnus switches and plates', to: '/shop?category=switches-and-accessories&search=magnus' } },
      { photo: 'ceiling-fan', title: 'Four wood-look blades', product: '12efc4e9-a44a-4643-a8c3-075022005473' },
      { photo: 'terracotta-louver', title: 'Terracotta grooves', product: 'f1183dab-efb5-466d-8705-8ad7e31f4e99' },
    ],
  },
  {
    room: 'In the kitchen',
    text: 'The fittings you use every day are the ones worth choosing carefully.',
    ideas: [
      { photo: 'appliance-shutter', title: 'A shutter that hides the counter', product: '472f5761-6048-4a61-870c-965a226d40e9' },
      { photo: 'soft-close-drawer', title: 'Drawers that close softly', product: '67dd435e-6764-4fee-9dc5-b92ec1630105' },
      { photo: 'cabinet-hinge', title: 'Hinges you can adjust three ways', product: '42d549b1-6d74-4671-bb19-11b4d2535f24' },
    ],
  },
  {
    room: 'Walls and light',
    text: 'Grooved panels change through the day as the light moves across them.',
    ideas: [
      { photo: 'fluted-wall', title: 'Grey louvers across a whole wall', product: '055ef0db-ce3b-4799-b8da-d14392ccc0d0' },
      { photo: 'blue-louver', title: 'Deep blue-grey grooves', product: 'ea8e8543-4092-4033-89cb-b8938262607c' },
      { photo: 'night-lantern', title: 'A lamp you can carry with you', product: '11ee9625-8027-4ad6-8ad8-65da5c0e9e23' },
    ],
  },
];
