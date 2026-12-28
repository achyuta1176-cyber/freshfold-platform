export type Role = 'customer' | 'shop_owner' | 'delivery' | 'admin'
export type Screen = 'welcome' | 'wardrobe' | 'auth' | 'dashboard' | 'pending'
export type Language = 'en' | 'hi'

export const roleLabels: Record<Role, string> = {
  customer: 'Customer',
  shop_owner: 'Laundry shop owner',
  delivery: 'Delivery partner',
  admin: 'Administrator'
}

export const roleDescriptions: Record<Role, string> = {
  customer: 'Find trusted laundry services, book a pickup and follow every order.',
  shop_owner: 'Manage your shop, services, team, orders and business performance.',
  delivery: 'Manage assigned pickups and deliveries with clear task details.',
  admin: 'Review applications and oversee platform operations securely.'
}
