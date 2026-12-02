export interface VenueTypeDef {
  id: string;
  name: string;
  desc: string;
  /** Concurrent bookings the venue can host. */
  rooms: number;
  /** One-off cost to lease and fit out (× city rent multiplier). */
  setupCost: number;
  /** Daily rent (× city rent multiplier). */
  rentPerDay: number;
  /** 0 = basic, 1 = mid, 2 = luxury. High-roller clients expect class. */
  class: 0 | 1 | 2;
  /** How noticeable the venue is: scales heat gained per booking. */
  visibility: number;
  /** Extra inquiries per day from people walking in off the street. */
  walkInsPerDay: number;
  companionSlots: number;
  staffSlots: number;
  /** Neon sign colour in the 3D view. */
  neon: number;
  names: string[];
}

export const VENUE_TYPES: Record<string, VenueTypeDef> = {
  apartment: {
    id: 'apartment',
    name: 'Discreet Apartment',
    desc: 'A quiet unit above a laundromat. Low profile, one room.',
    rooms: 1,
    setupCost: 2500,
    rentPerDay: 90,
    class: 0,
    visibility: 0.6,
    walkInsPerDay: 0,
    companionSlots: 3,
    staffSlots: 2,
    neon: 0xff3d7f,
    names: ['Unit 4B', 'The Hideaway', 'Room Twelve', 'The Loft', 'Second Floor', 'Apartment 7'],
  },
  parlor: {
    id: 'parlor',
    name: 'Massage Parlor',
    desc: 'A legit-looking storefront with steady walk-in traffic.',
    rooms: 3,
    setupCost: 7000,
    rentPerDay: 260,
    class: 1,
    visibility: 0.9,
    walkInsPerDay: 2.5,
    companionSlots: 6,
    staffSlots: 4,
    neon: 0xff4fd8,
    names: ['Lotus Spa', 'Jade Garden', 'Silk Touch', 'Golden Hands', 'Moonlight Spa', 'Orchid Wellness'],
  },
  lounge: {
    id: 'lounge',
    name: 'Velvet Lounge',
    desc: 'Bar and music downstairs, private rooms upstairs. Busy, loud — and noticed.',
    rooms: 5,
    setupCost: 22000,
    rentPerDay: 650,
    class: 1,
    visibility: 1.4,
    walkInsPerDay: 6,
    companionSlots: 10,
    staffSlots: 6,
    neon: 0x8a5cff,
    names: ['The Velvet Room', 'Club Scarlet', 'Neon Kiss', 'The Red Door', 'Midnight Lounge', 'Club Mirage'],
  },
  villa: {
    id: 'villa',
    name: 'Private Villa',
    desc: 'Gated, discreet and luxurious. Wealthy clients feel at home here.',
    rooms: 3,
    setupCost: 50000,
    rentPerDay: 1400,
    class: 2,
    visibility: 0.5,
    walkInsPerDay: 0,
    companionSlots: 6,
    staffSlots: 5,
    neon: 0xffc94a,
    names: ['Villa Rosa', 'Casa Bella', 'The Orchard House', 'Maison Noir', 'Villa Serena', 'The Glasshouse'],
  },
};

export const VENUE_ORDER = ['apartment', 'parlor', 'lounge', 'villa'];
