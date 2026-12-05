export const mockEvents = [
  {
    id: 'evt-1',
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'Lekki Hall',
    startsAt: '2026-12-05T17:00:00Z',
    status: 'published',
    tiers: [
      { id: 'tier-1', name: 'General', price: 250000, capacity: 100, sold: 30 },
      { id: 'tier-2', name: 'VIP', price: 500000, capacity: 25, sold: 25 },
      { id: 'tier-3', name: 'Backstage', price: 1200000, capacity: 10, sold: 10 },
    ],
  },
  {
    id: 'evt-2',
    title: 'Abuja Design Week',
    city: 'Abuja',
    venue: 'Central Arena',
    startsAt: '2026-12-12T10:00:00Z',
    status: 'published',
    tiers: [
      { id: 'tier-4', name: 'Early Bird', price: 180000, capacity: 50, sold: 12 },
      { id: 'tier-5', name: 'Standard', price: 300000, capacity: 80, sold: 80 },
    ],
  },
  {
    id: 'evt-3',
    title: 'Port Harcourt Startup Night',
    city: 'Port Harcourt',
    venue: 'Harbor Centre',
    startsAt: '2026-12-20T19:30:00Z',
    status: 'published',
    tiers: [
      { id: 'tier-6', name: 'General', price: 220000, capacity: 60, sold: 14 },
      { id: 'tier-7', name: 'Premium', price: 430000, capacity: 20, sold: 7 },
    ],
  },
];

export function getEventById(id) {
  return mockEvents.find((event) => event.id === id) ?? null;
}

export function listPublishedEvents(criteria = {}) {
  const query = (criteria.q || '').trim().toLowerCase();
  const city = (criteria.city || '').trim().toLowerCase();
  const maxPriceCents = criteria.maxPriceCents;
  const sortBy = criteria.sortBy || 'date';

  const filtered = mockEvents.filter((event) => {
    if (event.status !== 'published') return false;

    const matchesQuery = !query || `${event.title} ${event.venue}`.toLowerCase().includes(query);
    const matchesCity = !city || event.city.toLowerCase() === city;
    const minimumPrice = Math.min(...event.tiers.map((tier) => tier.price));
    const matchesPrice = maxPriceCents === undefined || minimumPrice <= maxPriceCents;

    return matchesQuery && matchesCity && matchesPrice;
  });

  return [...filtered].sort((left, right) => {
    if (sortBy === 'price') {
      return Math.min(...left.tiers.map((tier) => tier.price)) - Math.min(...right.tiers.map((tier) => tier.price));
    }

    if (sortBy === 'availability') {
      const leftSeats = left.tiers.reduce((sum, tier) => sum + (tier.capacity - tier.sold), 0);
      const rightSeats = right.tiers.reduce((sum, tier) => sum + (tier.capacity - tier.sold), 0);
      return rightSeats - leftSeats;
    }

    return new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime();
  });
}
