// ULTRA+ Support Representative Identity Name Pool

export const SUPPORT_AGENT_NAME_POOL = [
  'James', 'Zephyr', 'Chloe', 'Maya', 'Leo', 'Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan',
  'Kai', 'Harper', 'Avery', 'Riley', 'Casey', 'Dakota', 'Quinn', 'Rowan', 'Reese', 'River',
  'Skyler', 'Sage', 'Phoenix', 'Emerson', 'Hayden', 'Peyton', 'Finley', 'Oakley', 'Rory', 'Tatum',
  'Milan', 'Kendall', 'Amari', 'Remy', 'Shiloh', 'Briar', 'Eden', 'Linden', 'Frankie', 'Charlie',
  'Ellis', 'Jamie', 'Robin', 'Jesse', 'Sidney', 'Corey', 'Dallas', 'Texas', 'Memphis'
];

/**
 * Generates or retrieves a deterministic, stable representative name for a given ticket ID.
 */
export function getAgentNameForTicket(ticketId: string): string {
  let hash = 0;
  for (let i = 0; i < ticketId.length; i++) {
    hash = (hash << 5) - hash + ticketId.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % SUPPORT_AGENT_NAME_POOL.length;
  return SUPPORT_AGENT_NAME_POOL[index];
}
