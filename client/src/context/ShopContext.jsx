import { createContext, useContext } from 'react';

// Holds: the current shop, my role, and a can() function
export const ShopContext = createContext(null);

// Use in any shop page: const { workspace, role, can } = useShop();
export function useShop() {
  return useContext(ShopContext);
}